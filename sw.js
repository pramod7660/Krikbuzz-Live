const cacheName="krik-8"
self.oninstall=e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(['/','/app.js','/app.webmanifest','/icon.svg'])))
self.onfetch=e=>{
  if(e.request.method==='GET'&&!new URL(e.request.url).pathname.startsWith('/api/'))
    e.respondWith(fetch(e.request).catch(async()=>{
      const cache=await caches.open(cacheName)
      return await cache.match(e.request.mode==='navigate'?'/':e.request)||Response.error()
    }))
}
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('krik-')&&key!==cacheName)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('push',e=>{
 const event=e.data?.json()
 if(!event?.seq)return
 e.waitUntil((async()=>{
  const options={body:event.body,tag:'wicket-'+event.seq}
  let shown=false
  try{
   await self.registration.showNotification(event.title,{...options,icon:'/icon.svg'})
   shown=true
  }catch{
   try{await self.registration.showNotification(event.title,options);shown=true}catch{}
  }
  if(!event.receipt)return
  try{
   const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
   await fetch('/api/matches/demo/push-receipt',{method:'POST',credentials:'omit',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(5000),
    body:JSON.stringify({receipt:event.receipt,shown,noWindows:windows.length===0})})
  }catch{/* Reporting is optional and must never repeat a notification. */}
 })())
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil(self.clients.matchAll({type:'window'}).then(windows=>windows[0]?.focus()||self.clients.openWindow('/')))
})
