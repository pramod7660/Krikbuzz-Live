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
export async function notify(ball){
 if(!ball.wicket)return
 const redis=db()
 if(!await redis.set('krikbuzz:sent:'+ball.seq,'1','EX',600,'NX'))return
 const subscribers=await redis.hgetall(group)
 const data=JSON.stringify({title:'Wicket! '+ball.team,body:ball.batter+' out · '+ball.total+'/'+ball.wickets+' after '+ball.overs+' overs',seq:ball.seq})
 for(const [id,value] of Object.entries(subscribers)){
  const {sub,after}=JSON.parse(value)
  if(after>=ball.seq||!valid(sub))continue
  try{
   await webpush.sendNotification(sub,data,{TTL:150,urgency:'high',timeout:5000,vapidDetails:{subject:origin,publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY}})
  }catch(e){
   if([404,410].includes(e.statusCode))await redis.hdel(group,id)
   else console.warn('Push delivery error',e.statusCode)
  }
 }
}
export async function scheduledCheck(seq,ball){
 const redis=db()
 const last=Number(await redis.get('krikbuzz:checked'))||seq-48
 if(await redis.hlen(group)){
  for(let i=Math.max(last+1,seq-95);i<=seq;i++){
   const b=ball(i)
   if(b.wicket)await notify(b)
  }
 }
 await redis.set('krikbuzz:checked',seq)
 console.info('Wicket sweep complete',seq)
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
  if(!await db().hexists(group,id))return
  await webpush.sendNotification(registered,JSON.stringify({title:'Krikbuzz Live · Test alert',body:'Wicket alerts are enabled on this device.',seq:'test'}),{TTL:120,urgency:'high',timeout:5000,vapidDetails:{subject:origin,publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY}})
 }}
}
