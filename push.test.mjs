import {registerHooks} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
const keys=new Map(),subs={},sent=[]
let now=0
const redis={
 get:async()=>null,on(){},hgetall:async()=>({...subs}),hdel:async(_,id)=>delete subs[id],
 hget:async(_,id)=>subs[id],
 set:async(key,value,ex,seconds)=>{
  if(keys.get(key)?.until>now)return null
  keys.set(key,{value,until:now+seconds})
  return 'OK'
 },
 eval:async(_,n,key,value)=>{
  if(key.startsWith('krikbuzz:receipt:')){
   const item=keys.get(key)
   keys.delete(key)
   return item?.until>now?item.value:null
  }
  if(key==='krikbuzz:checked')return redis.cursor=Math.max(redis.cursor||0,value)
  if(keys.get(key)?.value===value)keys.get(key).until=now+600
 }
}
globalThis.pushFixture={redis,sendNotification:async(sub,data,options)=>{
 const device=sub.endpoint.split('/').pop()
 sent.push([device,JSON.parse(data),options.TTL])
 if(device==='gone')throw {statusCode:410}
 if(device==='busy'&&!now)throw {statusCode:503}
}}
process.env.REDIS_URL='fixture'
const sources={
 'ioredis':'export default class {constructor(){return pushFixture.redis}}',
 'web-push':'export default pushFixture'
}
registerHooks({resolve(s,ctx,next){return Object.hasOwn(sources,s)?{shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(sources[s])}:next(s,ctx)}})
const {notify,scheduledCheck,testAlert,recordReceipt}=await import('./fanout.js')
const ball=seq=>({seq,wicket:seq===100,team:'Blue',batter:'Dev',total:24,wickets:1,overs:'3.1'})
function add(id,device,after=90){
 const sub={endpoint:'https://fcm.googleapis.com/'+device,keys:{auth:Buffer.alloc(16).toString('base64url'),p256dh:Buffer.alloc(65).toString('base64url')}}
 subs[id]=JSON.stringify({sub,after})
 return sub
}
test('overlapping hubs, provider failure, expiry and scheduled recovery',async()=>{
 add('a','ok');add('b','busy');add('c','gone');add('d','late',101);add('e','ok')
 subs.bad='invalid'
 await Promise.all([notify(ball(100)),scheduledCheck(110,ball)])
 assert.deepEqual(sent.map(s=>s[0]).sort(),['busy','gone','ok'])
 assert.equal(sent[0][1].title,'Wicket! Blue')
 assert.equal(sent[0][2],150)
 assert.ok(!subs.c)
 now=120
 await scheduledCheck(158,ball)
 assert.deepEqual(sent.slice(3).map(s=>s[0]),['busy'])
 await scheduledCheck(150,ball)
 assert.equal(redis.cursor,158)
 assert.equal(sent.length,4)
})
test('test alert requires ownership, throttles and respects unsubscribe',async t=>{
 const {createHash}=await import('node:crypto')
 const uid='owner',id=createHash('sha256').update(uid+'https://fcm.googleapis.com/test').digest('hex')
 const sub=add(id,'test')
 assert.equal(await testAlert('other',sub),false)
 const job=await testAlert(uid,sub)
 assert.equal(await testAlert(uid,sub),false)
 t.mock.timers.enable({apis:['setTimeout']})
 const send=job.send()
 const before=sent.length
 delete subs[id]
 t.mock.timers.tick(12000)
 await send
 assert.equal(sent.length,before)
 now+=61
 add(id,'test')
 const pending=(await testAlert(uid,sub)).send()
 t.mock.timers.tick(12000)
 await pending
 assert.equal(sent.at(-1)[1].title,'Krikbuzz Live · Test alert')
})
test('QStash alone dispatches a fresh wicket and suppresses replay',async t=>{
 const logs=[]
 t.mock.method(console,'info',(...args)=>{if(args[0]==='Wicket sweep complete')logs.push(JSON.parse(args[2]))})
 const getBall=seq=>({...ball(seq),wicket:seq===302})
 for(const k of Object.keys(subs))delete subs[k]
 add('background','sleeping',300)
 const start=sent.length
 await scheduledCheck(320,getBall,true,0)
 await scheduledCheck(368,getBall,true,0)
 assert.equal(sent.length,start+1)
 assert.equal(sent[start][1].seq,302)
 assert.deepEqual(logs.map(x=>[x.qstash,x.localClients,x.wsRecent,x.accepted,x.duplicates]),
  [[true,0,false,1,0],[true,0,false,0,1]])
 redis.get=async()=> '1'
 await scheduledCheck(400,getBall,true,0)
 assert.equal(logs[2].wsRecent,true)
})
test('closed worker reports a notification once, including icon fallback',async()=>{
 const {runInNewContext}=await import('node:vm')
 const {readFileSync}=await import('node:fs')
 const handlers={},calls=[]
 let work,body
 const self={addEventListener:(name,fn)=>handlers[name]=fn,clients:{matchAll:async()=>[]},
  registration:{showNotification:async(title,opts)=>{calls.push(opts);if(opts.icon)throw Error('icon')}}}
 runInNewContext(readFileSync(new URL('./sw.js',import.meta.url),'utf8'),{self,AbortSignal,fetch:async(url,opt)=>{
  body=JSON.parse(opt.body)
 }})
 const payload=sent.at(-1)[1]
 handlers.push({data:{json:()=>payload},waitUntil:p=>{work=p}})
 await work
 assert.equal(calls.length,2)
 assert.equal(body.noWindows,true)
 assert.equal(body.shown,true)
 assert.equal(await recordReceipt({...body,receipt:'invalid'}),false)
 assert.equal(await recordReceipt(body),true)
 assert.equal(await recordReceipt(body),false)
})
