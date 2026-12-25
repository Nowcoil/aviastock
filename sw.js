const prefix='avia-'+self.registration.scope+'-',cache=prefix+'ffd68a4469ddbd69',files=["app.js", "core.js", "export.js", "fflate.js", "helpers.js", "icon180.png", "icon192.png", "icon512.png", "index.html", "jsQR.js", "jspdf.umd.min.js", "manifest.webmanifest", "mono.js", "platform.js", "qrcode.js", "recovery.js", "sheet.js", "xlsx.full.min.js"]
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'})))))
self.onmessage=e=>{if(e.data==='activate')self.skipWaiting()}
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{const u=new URL(e.request.url);if(!u.href.startsWith(self.registration.scope))return
e.respondWith(caches.open(cache).then(c=>c.match(e.request.mode==='navigate'?'index.html':e.request,{ignoreSearch:true})).then(x=>x||fetch(e.request)))}
