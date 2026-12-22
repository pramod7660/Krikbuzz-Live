import WebSocket from 'ws'
const base=process.env.TEST_URL||'https://krikbuzz-live-roan.vercel.app'
export async function probe(){
 const begin=Date.now()
 const start=(await (await fetch(base+'/api/matches')).json()).matches[0].latest.seq
 const readyAt=Date.now()
 const samples=[]
 const clients=[]
 let connected=0,gate=Infinity
 function watch(since,replay=false){
  return new Promise((resolve,reject)=>{
   const ws=new WebSocket(base.replace('https','wss')+'/ws?matchId=demo&since='+since)
   clients.push(ws)
   let seq=since,n=0
   const timer=setTimeout(()=>reject(Error('timeout '+connected+' '+seq)),23000)
   ws.on('error',reject)
   ws.on('open',()=>{if(++connected===50)gate=Date.now()+300})
   ws.on('message',raw=>{
    const b=JSON.parse(raw)
    if(b.type!=='ball'||n>=5)return
    if(b.seq!==++seq)return reject(Error('sequence gap'))
    if(replay||b.ts>=gate){
     if(!replay)samples.push(Date.now()-b.ts)
     if(++n===5){clearTimeout(timer);ws.close();resolve(seq)}
    }
   })
  })
 }
 try{
  const ends=await Promise.all(Array.from({length:50},()=>watch(start)))
  const replay=await watch(start,true)
  samples.sort((a,b)=>a-b)
  return {bootstrapMs:readyAt-begin,openMs:gate-300-readyAt,clients:50,deliveries:samples.length,start,end:ends[0],sameEnd:new Set(ends).size===1,replayThrough:replay,min:samples[0],p95:samples[237],max:samples.at(-1),late:samples.filter(x=>x>=1000).length}
 }finally{for(const ws of clients)ws.terminate()}
}
if(process.argv[1]?.endsWith('/load.mjs')){
 const result=await probe()
 console.log(result)
 if(result.late||!result.sameEnd||result.deliveries!==250)process.exitCode=1
}
