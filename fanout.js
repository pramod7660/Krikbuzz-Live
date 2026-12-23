import Redis from 'ioredis'
import webpush from 'web-push'
import {randomUUID,createHash} from 'node:crypto'
const endpoint=process.env.REDIS_URL||process.env.KV_URL
const topic='krikbuzz:demo:v5:'+(process.env.VERCEL_DEPLOYMENT_ID||'local')
const origin='https://krikbuzz-live-roan.vercel.app'
const group='krikbuzz:subscriptions'
export const instance=randomUUID()
let publisher,listener,starting
function connect(){
 if(!endpoint)throw Error('Redis is not connected')
 const client=new Redis(endpoint,{tls:{},maxRetriesPerRequest:1,connectTimeout:4000,retryStrategy:n=>n>4?null:Math.min(1000,n*200)})
 client.on('error',()=>console.warn('Redis connection error'))
 return client
}
export function db(){
 if(!publisher||publisher.status==='end')publisher=connect()
 return publisher
}
export function listen(receive){
 if(starting&&listener.status!=='end')return starting
 listener=connect()
 listener.on('message',(_,raw)=>{
  try{
   const {source,event}=JSON.parse(raw)
   if(source!==instance)receive(event,source)
  }catch{console.warn('Invalid bus event')}
 })
 starting=listener.subscribe(topic).catch(e=>{listener.disconnect();starting=null;throw e})
 return starting
}
export async function publish(event){
 return db().publish(topic,JSON.stringify({source:instance,event}))
}
export async function schedule(){
 if(process.env.VERCEL_ENV!=='production')return
 const key='krikbuzz:schedule:v3'
 if(!await db().set(key,'starting','EX',90,'NX'))return
 const url=process.env.QSTASH_URL||'https://qstash.upstash.io'
 const r=await fetch(url+'/v2/schedules/'+origin+'/api/matches/demo/wickets',{
  method:'POST',headers:{Authorization:'Bearer '+process.env.QSTASH_TOKEN,
  'Upstash-Cron':'*/2 * * * *','Upstash-Schedule-Id':'krikbuzz-wickets-v3',
  'Upstash-Retries':'0','Upstash-Forward-Authorization':'Bearer '+process.env.WICKET_CRON_SECRET,
  'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(6000)})
 if(!r.ok){console.warn('Scheduler HTTP',r.status);throw Error('Schedule rejected')}
 await db().set(key,'ready','EX',86400)
 console.info('Wicket schedule ready')
}
function valid(sub){
 try{
  const url=new URL(sub.endpoint)
  return url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&
   /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/.test(url.hostname)&&
   Buffer.from(sub.keys.auth,'base64url').length===16&&Buffer.from(sub.keys.p256dh,'base64url').length===65
 }catch{return false}
}
export async function subscribe(uid,d,seq){
 if(!valid(d.subscription))return false
 const id=createHash('sha256').update(uid+d.subscription.endpoint).digest('hex')
 if(d.remove){await db().hdel(group,id);return true}
 await schedule()
 await db().hset(group,id,JSON.stringify({sub:d.subscription,after:seq}))
 return true
}
const pushOptions=TTL=>({TTL,urgency:'high',timeout:5000,vapidDetails:{
 subject:origin,publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY
}})
// A short-lived, single-use receipt lets a signed-out worker confirm the browser result.
// No subscription, account, or push token is sent back to the application.
async function withReceipt(data,seq){
 const receipt=randomUUID()
 try{
  await db().set('krikbuzz:receipt:'+receipt,String(seq),'EX',360)
  return JSON.stringify({...JSON.parse(data),receipt})
 }catch{return data}
}
export async function recordReceipt(d){
 if(typeof d?.receipt!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(d.receipt)
    ||typeof d.shown!=='boolean'||typeof d.noWindows!=='boolean')return false
 const seq=await db().eval("local v=redis.call('get',KEYS[1]) if v then redis.call('del',KEYS[1]) end return v",1,'krikbuzz:receipt:'+d.receipt)
 if(!seq)return false
 console.info('Wicket browser receipt',seq,JSON.stringify({shown:d.shown,noWindows:d.noWindows}))
 return true
}
async function deliver(redis,id,sub,seq,data){
 // Competing live hubs and scheduled checks share a short in-flight lease per device.
 const device=createHash('sha256').update(sub.endpoint).digest('hex')
 const key='krikbuzz:push:'+seq+':'+device
 const owner=randomUUID()
 if(!await redis.set(key,owner,'EX',30,'NX'))return 'duplicate'
 let result='accepted'
 try{
  await webpush.sendNotification(sub,await withReceipt(data,seq),pushOptions(150))
 }catch(e){
  const code=e.statusCode
  if(code===404||code===410){
   await redis.hdel(group,id)
   result='expired'
  }else{
   result=(!code||code===408||code===429||code>=500)?'retry':'rejected'
   console.warn('Wicket push',result,code||'network')
  }
 }
 // Let transient failures expire for the next sweep. Never modify a newer lease.
 if(result!=='retry')await redis.eval(
  "if redis.call('get',KEYS[1]) == ARGV[1] then return redis.call('expire',KEYS[1],600) end return 0",
  1,key,owner)
 return result
}
export async function notify(ball,subscriptions){
 if(!ball.wicket)return
 const redis=db()
 const subscribers=subscriptions||await redis.hgetall(group)
 const data=JSON.stringify({title:'Wicket! '+ball.team,body:ball.batter+' out · '+ball.total+'/'+ball.wickets+' after '+ball.overs+' overs',seq:ball.seq})
 const counts={accepted:0,expired:0,retry:0,rejected:0,duplicate:0}
 const jobs=[]
 for(const [id,value] of Object.entries(subscribers)){
  let entry
  try{entry=JSON.parse(value)}catch{continue}
  if(!entry||entry.after>=ball.seq||!valid(entry.sub))continue
  jobs.push([id,entry.sub])
 }
 for(let i=0;i<jobs.length;i+=8){
  await Promise.all(jobs.slice(i,i+8).map(async ([id,sub])=>{
   const result=await deliver(redis,id,sub,ball.seq,data)
   counts[result]++
   if(result==='expired')delete subscribers[id]
  }))
 }
 if(jobs.length)console.info('Wicket push results',ball.seq,JSON.stringify(counts))
 return counts
}
export async function scheduledCheck(seq,ball,qstash=false,localClients=0){
 const redis=db()
 const subscribers=await redis.hgetall(group)
 const devices=Object.keys(subscribers).length
 const recent=()=>redis.get('krikbuzz:ws:recent').then(Boolean).catch(()=>null)
 const before=await recent()
 let wickets=0,accepted=0,duplicates=0
 // Two overlapping 48-ball intervals allow retry even after the cursor advances.
 for(let i=Math.max(1,seq-95);i<=seq;i++){
  const b=ball(i)
  if(!b.wicket)continue
  wickets++
  if(devices){
   const result=await notify(b,subscribers)
   accepted+=result.accepted
   duplicates+=result.duplicate
  }
 }
 await redis.eval("if tonumber(redis.call('get',KEYS[1]) or '0') < tonumber(ARGV[1]) then return redis.call('set',KEYS[1],ARGV[1]) end return 0",1,'krikbuzz:checked',seq)
 const after=await recent()
 const wsRecent=before===null||after===null?null:before||after
 console.info('Wicket sweep complete',seq,JSON.stringify({qstash,devices,wickets,accepted,duplicates,localClients,wsRecent,vapid:!!(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY)}))
 return {checked:seq}
}

// Only deliver a test to a subscription already registered by this signed-in fan.
export async function testAlert(uid,sub){
 if(!sub||!valid(sub))return false
 const id=createHash('sha256').update(uid+sub.endpoint).digest('hex')
 const raw=await db().hget(group,id)
 if(!raw)return false
 if(!await db().set('krikbuzz:test:'+uid,1,'EX',60,'NX'))return false
 const registered=JSON.parse(raw).sub
 return {send:async()=>{
  await new Promise(resolve=>setTimeout(resolve,12000))
  if(await db().hget(group,id)!==raw)return
  try{
   await webpush.sendNotification(registered,await withReceipt(JSON.stringify({title:'Krikbuzz Live · Test alert',body:'Wicket alerts are enabled on this device.',seq:'test'}),'test'),pushOptions(120))
   console.info('Test alert accepted by push provider')
  }catch(e){
   console.warn('Test alert rejected',e.statusCode||'network')
   if([404,410].includes(e.statusCode))await db().hdel(group,id)
  }
 }}
}
