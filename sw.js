const key='Shrike-'+self.registration.scope+'-1'
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./','index.html','style.css','app.js','bird.svg','180.png','192.png','512.png','manifest.webmanifest','cork.jpg','lake.jpg','coffee.jpg'])))
self.onfetch=e=>e.respondWith(caches.open(key).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))
