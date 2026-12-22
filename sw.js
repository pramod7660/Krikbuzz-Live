const cacheName="krik-3"
self.oninstall=e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(['/','/app.js','/app.webmanifest','/icon.svg'])))
self.onfetch=e=>{
  if(e.request.method==='GET'&&!new URL(e.request.url).pathname.startsWith('/api/'))
    e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))
}
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',e=>{
 const event=e.data?.json()
 if(!event?.seq)return
 e.waitUntil(self.registration.showNotification(event.title,{body:event.body,tag:'wicket-'+event.seq,icon:'/icon.svg'}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil(self.clients.matchAll({type:'window'}).then(windows=>windows[0]?.focus()||self.clients.openWindow('/')))
})
