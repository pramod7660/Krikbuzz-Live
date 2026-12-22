import {randomBytes} from 'node:crypto'
import WebSocket from 'ws'
const base='https://krikbuzz-live-roan.vercel.app'
async function test(){
 const results={}
 let token=''
 async function post(path,payload){
 const r=await fetch(base+'/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)})
 const raw=await r.text()
 try{return [r.status,JSON.parse(raw)]}catch{return [r.status,raw.slice(0,70)]}
 }
 try{
 const [signup,u]=await post('auth/signup',{email:randomBytes(14).toString('hex')+'@example.invalid',password:randomBytes(22).toString('hex'),name:'QA'})
 results.signup=signup;token=u.token
 const path='matches/demo/'
 const chat=text=>post(path+'chat',{text,dryRun:true})
 results.moderation=await Promise.all([chat('What a brilliant cover drive!'),chat('You are a worthless piece of garbage, nobody wants you here.')])
 results.pushInvalid=(await post(path+'push',{subscription:{}}))[0]
 const since=(await (await fetch(base+'/api/matches')).json()).matches[0].latest.seq
 const hubs=[],peers=[[],[]],balls=[[],[]]
 const sockets=['/ws','/api/relay'].map((path,i)=>{
 const ws=new WebSocket(base.replace('https','wss')+path+'?matchId=demo&proof=1&since='+since)
 ws.on('error',e=>{results.socketError=e.message})
 ws.on('message',raw=>{
 const e=JSON.parse(raw)
 if(e.type==='hub')hubs[i]=e.instance
 if(e.type==='peer')peers[i].push(e.source)
 if(e.type==='ball')balls[i].push(e.seq)
 })
 return ws
 })
 await new Promise(r=>setTimeout(r,9500))
 sockets.forEach(ws=>ws.close())
 results.hubs=hubs;results.peers=peers;results.balls=balls
 results.cross=hubs.length===2&&hubs[0]!==hubs[1]&&peers[0].includes(hubs[1])&&peers[1].includes(hubs[0])
 }catch(e){results.error=e.message.slice(0,80)}
 console.log(results)
 const [a,b]=results.balls||[[],[]]
 if(!results.cross||!a.length||!b.length||!a.some(seq=>b.includes(seq))||results.moderation[0][1].moderatedBy!=='model'||results.moderation[1][0]!==422||results.pushInvalid!==400)process.exitCode=1
}
await test()
