const $=id=>document.getElementById(id), base='/api/matches/demo/'
let session=JSON.parse(sessionStorage.session||'null'), historyBalls=JSON.parse(localStorage.balls||'[]')
let current=()=>historyBalls.at(-1), messages=new Map(), picks={}
function node(tag,text,cls=''){
  const el=document.createElement(tag)
  el.textContent=text
  el.className=cls
  return el
}
async function api(url,data){
  const res=await fetch(url,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:session?'Bearer '+session.token:''},body:JSON.stringify(data)})
  if(res.status===401 && session){sessionStorage.clear();session=null;account();$('modal').showModal()}
  if(!res.ok) throw Error((await res.text()).slice(0,120))
  return res.json()
}
function account(){$('account').textContent=session?session.user.name+' · Sign out':'Sign in'}
account()
$('account').onclick=()=>{if(session){sessionStorage.clear();location.reload()}else $('modal').showModal()}
$('close').onclick=()=>$('modal').close()
let signup=false
$('switch').onclick=()=>{
  signup=!signup
  $('login').elements.name.hidden=!signup
  $('login').elements.name.required=signup
  $('title').textContent=$('submit').textContent=signup?'Create account':'Sign in'
  $('switch').textContent=signup?'Use existing account':'Create account'
}
$('login').onsubmit=async e=>{
  e.preventDefault()
  try{
    session=await api('/api/auth/'+(signup?'signup':'login'),Object.fromEntries(new FormData(e.target)))
    sessionStorage.session=JSON.stringify(session)
    account();$('modal').close();e.target.reset();$('authErr').textContent=''
  }catch(err){$('authErr').textContent=err.message}
}
function chip(b){return node('i',b.result,b.extra?'extra':b.wicket?'out':b.runs>=4?'big':'')}
function list(id,items,empty){
  $(id).replaceChildren(...(items.length?items:[node('p',empty)]))
}
function row(...children){
  const item=node('div','','row')
  item.append(...children)
  return item
}
let displayed=0
function trends(b){
 const played=historyBalls.filter(x=>x.innings===b.innings)
 const totals=new Map(played.map(x=>[x.over,x.overRuns]))
 const max=Math.max(1,...totals.values())
 $('extras').textContent=(b.extras||0)+' extras · '+played.filter(x=>x.wicket).length+' wickets'
 $('trends').replaceChildren(...Array.from({length:5},(_,j)=>{
  const n=totals.get(j+1)
  const bar=node('b','')
  bar.style.height=(n===undefined?2:Math.max(4,n/max*46))+'px'
  if(n===undefined)bar.style.background='#dee8e2'
  const col=node('div','',b.over===j+1&&!b.complete?'active':'')
  col.append(node('span',n??'–'),bar,node('small','Ov '+(j+1)))
  return col
 }))
 const need=b.target-b.total
 $('context').textContent=b.target?
  (b.ended?(need===1?'Match tied':need<=0?'Mumbai Tide win':'Hyderabad Hawks win by '+(need-1)+(need===2?' run':' runs')):
  'Target '+b.target+' · '+(need>0?need+' to win':'Mumbai lead · playing out five overs')):
  'Setting the target · '+b.overRuns+' this over'
}
function render(){
  const b=current()
  if(!b)return
  try{localStorage.balls=JSON.stringify(historyBalls)}catch{fail(Error('Offline storage unavailable'))}
  if(displayed!==b.seq){
    document.body.classList.remove('fresh')
    requestAnimationFrame(()=>document.body.classList.add('fresh'))
    displayed=b.seq
  }
  if($('progress')){
    $('progress').style.width=(100*b.legalBalls/30)+'%'
    $('remaining').textContent=b.ended?'Innings complete':(30-b.legalBalls)+' balls left in this innings'
  }
  for(const button of $('options').children){
    button.disabled=!!picks[b.nextPick]
    button.setAttribute('aria-pressed',String(button.textContent===picks[b.nextPick]))
  }
  trends(b)
  $('team').textContent=b.team+' · Innings '+b.innings
  $('score').textContent=b.total+'/'+b.wickets
  $('overs').textContent=b.overs+' ov · RR '+b.runRate.toFixed(2)
  $('chips').replaceChildren(...historyBalls.filter(x=>x.innings===b.innings&&x.over===b.over).map(chip))
  $('target').textContent='Innings '+b.nextPick[0]+' · Over '+b.nextPick[1]+' · Runs'
  $('pick').textContent=picks[b.nextPick]?'Saved · '+picks[b.nextPick]:'10 pts for exact · 3 for adjacent'
  list('balls',historyBalls.slice(-10).reverse().map(x=>row(node('small',x.ball),chip(x),node('span',x.commentary),node('b',x.total+'/'+x.wickets))))
  list('bat',Object.entries(b.batting).map(([k,v])=>row(node('span',k),node('b',v))))
}
function board(data){list('ranks',data.map((x,i)=>row(node('small',i+1),node('span',x.name),node('b',x.points+' pts'))),'Make the first prediction to join the board.')}
function chat(data){
  for(const x of data)messages.set(x.id,x)
  const items=[...messages.values()].sort((a,b)=>a.id-b.id).slice(-50)
  messages=new Map(items.map(x=>[x.id,x]))
  list('chat',items.map(x=>node('p',x.name+' · '+x.text)),'Start the conversation.')
  $('chat').scrollTop=$('chat').scrollHeight
}
function recap(event){
  if(!event.highlights||event.innings<Number($('recap').dataset.innings||0))return
  $('recap').dataset.innings=event.innings
  $('recap').hidden=false
  $('recap').replaceChildren(node('small','AI highlights · Innings '+event.innings),node('h2',event.title),...event.highlights.map(t=>node('p',t)))
}
if('Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator){
 const button=$('alerts')
 button.hidden=false
 const label=on=>{$('pushTest').hidden=!on;button.textContent=on?'Turn off wicket alerts':'Enable wicket alerts'}
 navigator.serviceWorker.ready.then(reg=>reg.pushManager.getSubscription()).then(sub=>label(!!sub)).catch(fail)
 $('pushTest').onclick=async()=>{
  if(!session)return $('modal').showModal()
  try{
   const reg=await navigator.serviceWorker.ready
   const sub=await reg.pushManager.getSubscription()
   if(!sub)throw Error('Enable alerts on this device first.')
   await api(base+'push-test',{subscription:sub.toJSON()})
   $('pushResult').textContent='Close this tab now. A test alert is scheduled in 12 seconds.'
  }catch(e){$('pushResult').textContent=e.message}
 }
 button.onclick=async()=>{
  if(!session)return $('modal').showModal()
  button.disabled=true
  try{
   const permission=await Notification.requestPermission()
   if(permission!=='granted')throw Error('Allow notifications in your browser settings.')
   const {pushManager}=await navigator.serviceWorker.ready
   let sub=await pushManager.getSubscription()
   if(sub){
    await api(base+'push',{subscription:sub.toJSON(),remove:true})
    await sub.unsubscribe()
    label(false)
   }else{
    const {key}=await api(base+'push-key')
    const applicationServerKey=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0))
    sub=await pushManager.subscribe({userVisibleOnly:true,applicationServerKey})
    try{await api(base+'push',{subscription:sub.toJSON()})}
    catch(error){await sub.unsubscribe();throw error}
    label(true)
   }
  }catch(error){fail(error)}finally{button.disabled=false}
 }
}
function fail(err){$('error').textContent=err.message}
for(const button of document.querySelectorAll('nav button'))button.onclick=()=>{
  for(const elem of document.querySelectorAll('nav button')){
    $(elem.dataset.id).hidden=elem!==button
    elem.setAttribute('aria-pressed',elem===button)
  }
  if(button.dataset.id==='table')api(base+'leaderboard').then(r=>board(r.leaderboard)).catch(fail)
}
async function action(path,data){
  $('error').textContent=''
  if(!session){$('modal').showModal();return}
  try{return await api(base+path,data)}catch(err){fail(err)}
}
for(const btn of $('options').children)btn.onclick=async()=>{
  if(!current())return
  const [innings,over]=current().nextPick,bucket=btn.textContent
  if(await action('predictions',{innings,over,bucket})){
    picks[[innings,over]]=bucket;render()
  }
}
$('say').onsubmit=async e=>{
  e.preventDefault()
  if(await action('chat',{text:e.target.elements[0].value}))e.target.reset()
}
$('ask').onsubmit=async e=>{
  e.preventDefault()
  $('answer').textContent='Checking…'
  const r=await action('ask',{question:e.target.elements[0].value})
  $('answer').textContent=r?.answer||''
}
for(const btn of $('quick').children)btn.onclick=()=>{$('ask').elements[0].value=btn.textContent;$('ask').requestSubmit()}
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
if(Speech){
  $('mic').hidden=false
  $('mic').onclick=()=>{
    if(!session)return $('modal').showModal()
    const mic=$('mic')
    const s=new Speech()
    const reset=()=>{mic.disabled=false;mic.textContent='Speak';mic.setAttribute('aria-pressed','false')}
    mic.disabled=true;mic.textContent='Listening…';mic.setAttribute('aria-pressed','true')
    s.onend=reset
    s.lang='en-IN'
    s.onresult=e=>{$('ask').elements[0].value=e.results[0][0].transcript;$('ask').requestSubmit()}
    s.onerror=()=>fail(Error('Voice unavailable. Type your question.'))
    try{s.start()}catch{reset();fail(Error('Voice unavailable. Type your question.'))}
  }
}
render()
let attempt=0,reconnectTimer,liveSocket,connecting=false
$('ops').ontoggle=async()=>{
 if(!$('ops').open)return
 $('diagnostics').textContent='Checking…'
 try{
  const d=await api(base+'status')
  $('diagnostics').textContent='Server ball '+d.seq+' · Redis read '+d.redisMs+' ms · Last wicket check '+(d.sweepLagBalls===null?'pending':Math.max(0,d.sweepLagBalls)+' deliveries ago')
 }catch{$('diagnostics').textContent='Unavailable offline.'}
}
async function connect(){
  if(connecting||liveSocket?.readyState<2)return
  connecting=true
  try{
    const data=await api('/api/matches')
    $('mode').textContent=data.aiConfigured?'AI + fallback':'Local mode'
    const latest=data.matches[0].latest
    if(!current()||current().seq>latest.seq){
      historyBalls=(await api(base+'balls?since='+Math.max(0,latest.seq-40))).balls
      render()
    }
    const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws?matchId=demo&since='+current().seq)
    liveSocket=socket
    const behind=Math.max(0,latest.seq-current().seq)
    socket.onopen=()=>{
      $('replay').textContent=behind?'Catching up on '+behind+' deliveries…':''
      $('status').textContent='● Live'
      $('error').textContent=''
      async function highlights(tries=0){
        if(socket.readyState!==1)return
        const event=await api(base+'summary').catch(()=>null)
        if(event?.highlights)recap(event)
        else if(tries<2)setTimeout(()=>highlights(tries+1),10000)
      }
      highlights()
      api(base+'chat').then(r=>chat(r.chat)).catch(fail)
      api(base+'leaderboard').then(r=>board(r.leaderboard)).catch(fail)
    }
    socket.onmessage=e=>{
      const x=JSON.parse(e.data)
      if(x.type==='ball'){
        if(x.seq!==current().seq+1)return socket.close()
        attempt=0
        historyBalls=[...historyBalls.slice(-39),x]
        if(x.seq<latest.seq){if(x.seq%100===0)render();return}
        if(behind&&x.seq===latest.seq)$('replay').textContent='Caught up · '+behind+' deliveries restored'
        if(x.seq>latest.seq+3)$('replay').textContent=''
        if(x.ai)$('mode').textContent='AI commentary'
        render()
        if(x.ended)setTimeout(()=>{if(socket.readyState===1)api(base+'summary').then(recap).catch(()=>{})},8000)
      }
      if(x.type==='commentary'){
        const ball=historyBalls.find(b=>b.seq===x.seq)
        if(ball){$('mode').textContent='AI commentary';ball.commentary=x.commentary;render()}
      }
      if(x.type==='summary')recap(x)
      if(x.type==='chat')chat([x])
      if(x.type==='leaderboard')board(x.leaderboard)
    }
    socket.onclose=retry
  }catch{retry()}finally{connecting=false}
}
function retry(){
  $('status').textContent=current()?'Saved score · retrying':'Offline · retrying'
  clearTimeout(reconnectTimer)
  reconnectTimer=setTimeout(connect,Math.min(15000,700*2**Math.min(attempt++,5))+Math.random()*600)
}
window.addEventListener('online',()=>{
 if(!liveSocket||liveSocket.readyState===3){clearTimeout(reconnectTimer);reconnectTimer=setTimeout(connect,Math.random()*500)}
})
connect()
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js')
