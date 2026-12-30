const prefix='Shrike-'+self.registration.scope+'-'
const key=prefix+'43'
const assets=['./','index.html','style.css?v=43','app.js?v=43','archive-mesh.js?v=43','cloud-sync.js?v=43','card-sharing.js?v=43','shrike-mark-180.png','shrike-mark-192.png','shrike-mark-512.png','manifest.webmanifest?v=20','shrike-archive-board.webp','shrike-paper.webp','lake.jpg','coffee.jpg']
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(assets.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith(caches.open(key).then(async c=>{
  if(e.request.mode==='navigate'){
   try{
    const response=await fetch(e.request,{cache:'no-cache'})
    if(response.ok)await c.put(e.request,response.clone())
    return response
   }catch{return await c.match(e.request)||await c.match('./')||Response.error()}
  }
  return await c.match(e.request)||fetch(e.request)
 }))
}
