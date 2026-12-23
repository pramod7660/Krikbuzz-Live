// Run with Node 24, playwright-core, axe-core and a Chromium executable.
// CHROME_PATH=/path/to/chromium node accessibility.mjs
import {chromium} from 'playwright-core'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
export async function audit(options,preview=false){
 const result={errors:[],checks:[],violations:{}}
 const browser=await chromium.launch(options)
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:780},hasTouch:true,reducedMotion:'reduce',serviceWorkers:preview?'block':'allow'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(6500)
  p.on('pageerror',e=>result.errors.push(e.message.slice(0,100)))
  const origin='https://krikbuzz-live-roan.vercel.app'
  if(preview){
   for(const file of ['index.html','app.js']){
    const body=readFileSync(new URL('./'+file,import.meta.url),'utf8')
    await p.route(origin+(file==='app.js'?'/app.js':'/'),r=>r.fulfill({contentType:file==='app.js'?'application/javascript':'text/html',body}))
   }
  }
  await p.goto(origin)
  await p.waitForFunction(()=>document.querySelector('#score').textContent.includes('/')&&document.querySelector('#status').textContent.includes('Live'))
  await p.addScriptTag({content:readFileSync(require.resolve('axe-core/axe.min.js'),'utf8')})
  async function axe(view){
   result.violations[view]=await p.evaluate(async()=>{
    const r=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
    return r.violations.map(v=>[v.id,v.nodes.slice(0,4).map(n=>n.target)])
   })
  }
  await p.keyboard.press('Tab')
  assert.equal(await p.evaluate(()=>document.activeElement.className),'skip')
  await p.keyboard.press('Enter')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'main')
  result.checks.push('skip')
  await p.click('#announce')
  await p.waitForSelector('#spoken:has-text("wickets")',{state:'attached'})
  await p.tap('#pause')
  const before=await p.innerText('#score')
  const seq=await p.evaluate(()=>JSON.parse(localStorage.balls).at(-1).seq)
  assert.ok(await p.isDisabled('#options button:first-child'))
  await p.waitForFunction(s=>JSON.parse(localStorage.balls).at(-1).seq>s,seq)
  assert.equal(await p.innerText('#score'),before)
  await p.tap('#pause')
  assert.ok(await p.isEnabled('#options button:first-child'))
  result.checks.push('pause, background delivery, resume, spoken score')
  for(const width of [320,360,390,430,701,768,1024,1280]){
   await p.setViewportSize({width,height:width===701?360:800})
   const issues=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...Array.from(document.querySelectorAll('button,summary')).filter(x=>x.offsetWidth&&(x.offsetWidth<44||x.offsetHeight<44)).map(x=>x.id||x.textContent)])
   assert.deepEqual(issues,[0],'width '+width+' issues '+JSON.stringify(issues))
  }
  result.checks.push('8 widths and 44px buttons')
  await p.setViewportSize({width:320,height:640})
  await axe('score')
  await p.focus('#tab-feed')
  for(const [key,id] of [['ArrowLeft','table'],['Home','feed'],['End','table'],['ArrowRight','feed'],['ArrowRight','fans']]){
   await p.keyboard.press(key)
   assert.equal(await p.evaluate(()=>document.activeElement.id),'tab-'+id)
   assert.ok(await p.isVisible('#'+id))
  }
  result.checks.push('keyboard tabs')
  await axe('chat')
  // Synthetic messages exercise scrolling only in this browser. No public posts.
  const held=await p.evaluate(()=>{
    const entries=Array.from({length:50},(_,i)=>({id:100000+i,name:'Test',text:'Message '+i+' '+('x'.repeat(80))}))
    chat(entries)
    const box=document.querySelector('#chat')
    box.scrollTop=box.scrollHeight/2
    const item=box.children[25]
    const y=item.getBoundingClientRect().top
    chat([{...entries[0],id:100050}])
    return !document.querySelector('#newChat').hidden&&Math.abs(box.children[24].getBoundingClientRect().top-y)<2
  })
  assert.ok(held,'chat scroll position changed')
  await p.tap('#newChat')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'chat')
  result.checks.push('chat reading position and jump')
  await p.evaluate(()=>document.documentElement.style.fontSize='200%')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.evaluate(()=>document.documentElement.style.fontSize='')
  assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#score')).animationName),'none')
  result.checks.push('reduced motion')
  await p.tap('#tab-table')
  await axe('standings')
  await p.tap('#account')
  await p.waitForSelector('#modal')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'email')
  await p.tap('#switch')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'displayName')
  await axe('signup')
  await p.keyboard.press('Escape')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'account')
  result.checks.push('dialog and focus return')
  if(!preview){
   await p.waitForFunction(()=>navigator.serviceWorker.controller)
   await ctx.setOffline(true)
   await p.goto(origin+'/?offline=1')
   await p.waitForSelector('#status:has-text("Saved score")')
   await ctx.setOffline(false)
   await p.waitForSelector('#status:has-text("Live")',{timeout:14000})
   result.checks.push('offline reload and recovery')
  }
 }catch(e){result.error=e.message.slice(0,300);result.trace=e.stack.split('\n').filter(x=>x.includes('.mjs')).slice(0,2)}
 finally{await browser.close()}
 return result
}
if(process.argv[1]?.endsWith('/accessibility.mjs')){
 const r=await audit({executablePath:process.env.CHROME_PATH})
 console.log(JSON.stringify(r,null,2))
 if(r.error||r.errors.length||Object.values(r.violations).some(v=>v.length))process.exitCode=1
}
