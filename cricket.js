// A format change starts on a whole innings. Sequences never reset.
export function format(legacy){
 const cut=legacy*30
 const first=i=>i<=legacy?(i-1)*30+1:cut+(i-legacy-1)*32+1
 const inning=s=>s<=cut?Math.ceil(s/30):legacy+Math.ceil((s-cut)/32)
 const index=s=>s-first(inning(s))
 return {first,inning,index}
}
const names=['Rao','Sen','Das','Dev','Gill','Shah','Roy','Raj','Khan','Jain','Patel']
export const cues={
 0:['Dot ball.','No run added.','A scoreless delivery.'],
 1:['A single.','One run, the strike changes.','One more for the total.'],
 2:['Two runs.','A pair of runs.','Two more on the board.'],
 4:['Four! To the boundary.','Four runs in one stroke.','A boundary adds four.'],
 6:['Six! Over the ropes.','Six runs in one hit.','A maximum for the batting side.'],
 W:['Out! A wicket falls.','Wicket! The batter departs.','Out! A breakthrough for the bowling side.'],
 Wd:['Wide. One extra, bowl again.','Wide ball adds one.','One wide, no legal ball used.'],
 Nb:['No-ball. One extra and a free hit.','No-ball! Free hit coming up.','One extra, next ball is a free hit.']
}
export function call(b,choice=0){
 const detail=b.ended?' Innings closed at '+b.total+'/'+b.wickets+'.':
 b.complete?' Over '+b.over+' ends on '+b.overRuns+(b.overRuns===1?' run.':' runs.'):
 b.freeHit?' Free hit.':''
 return b.batter+' · '+cues[b.result][choice]+detail
}
export function score(innings,start,epoch,codes){
 const modern=codes.length===32
 const wide=modern?1+parseInt(codes[0],16)%12:-1
 const noBall=modern?16+parseInt(codes[14],16)%12:-1
 let a=0,b=1,total=0,wickets=0,batting={},overRuns=0,legalBalls=0,extras=0,freeHit=false
 const team=innings%2?'Hyderabad Hawks':'Mumbai Tide'
 const list=[]
 for(let i=0;i<codes.length;i++){
  const seq=start+i,over=Math.floor(legalBalls/6)+1
  const firstInOver=list.at(-1)?.over!==over
  const extra=i===wide?'Wd':i===noBall?'Nb':null
  const legal=!extra
  const n=parseInt(codes[i],16)
  const wicket=legal&&!freeHit&&n===15&&wickets<9
  const batRuns=legal?[0,0,1,1,2,4,6,1,0,2,0,1,4,1,0,0][n]:0
  const runs=legal?batRuns:1
  const batter=names[a],result=extra||(wicket?'W':String(runs))
  const ball=Math.floor(legalBalls/6)+'.'+(legalBalls%6+1)
  if(legal)legalBalls++
  else extras++
  total+=runs
  overRuns=(firstInOver?0:overRuns)+runs
  batting[batter]=(batting[batter]||0)+batRuns
  if(wicket)a=++wickets+1
  if(batRuns%2)[a,b]=[b,a]
  const complete=legal&&legalBalls%6===0
  if(complete)[a,b]=[b,a]
  const event={type:'ball',matchId:'demo',seq,ts:epoch+seq*2500,innings,over,team,batter,batting:{...batting},wicket,runs,batRuns,result,total,wickets,overRuns,legal,legalBalls,extras,extra,freeHit,firstInOver,ball,overs:Math.floor(legalBalls/6)+'.'+legalBalls%6,runRate:+(total*6/Math.max(1,legalBalls)).toFixed(2),nextPick:over===5?[innings+1,1]:[innings,over+1],ended:legalBalls===30,complete}
  event.commentary=call(event)
  list.push(event)
  freeHit=extra==='Nb'
 }
 return list
}
export const buckets=['0-5','6-10','11+']
export const points=(bucket,runs)=>[10,3,0][Math.abs(buckets.indexOf(bucket)-(runs<6?0:runs<=10?1:2))]
// Redis executes the version check, clock check and replacement without interleaving.
export const compareAndSet=`
 if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
 if tonumber(ARGV[3])>0 then
  local t=redis.call('TIME')
  if tonumber(t[1])*1000+math.floor(tonumber(t[2])/1000)>=tonumber(ARGV[3]) then return -1 end
 end
 redis.call('SET',KEYS[1],ARGV[2])
 return 1`
