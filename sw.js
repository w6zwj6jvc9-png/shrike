const prefix='Shrike-'+self.registration.scope+'-'
const key=prefix+'16'
const assets=['./','index.html','style.css?v=16','app.js?v=16','bird.svg','180.png','192.png','512.png','manifest.webmanifest','shrike-wood.webp','shrike-paper.webp','lake.jpg','coffee.jpg']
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
