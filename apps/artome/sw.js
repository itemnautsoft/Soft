/* Artome offline copy. Bump V whenever index.html changes. */
const V='artome-2026-12-23',FILES=['./','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const LIB=/^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)\//;
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('artome-')&&n!==V&&n!=='artome-lib').map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;
  /* fonts and the 3D engine never change at the same address: keep the first copy */
  if(LIB.test(r.url)){e.respondWith(caches.open('artome-lib').then(async c=>{const h=await c.match(r.url);if(h)return h;const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r.url,n.clone());return n}));return}
  if(!r.url.startsWith(self.registration.scope))return;
  /* the app itself: newest version when online, saved copy when not or when the signal is poor */
  e.respondWith((async()=>{const c=await caches.open(V),key=r.mode==='navigate'?'./':r.url;try{const n=await Promise.race([fetch(r),new Promise((_,j)=>setTimeout(()=>j(Error('slow')),4000))]);if(n.ok)c.put(key,n.clone());return n}catch(err){return(await c.match(key))||fetch(r)}})())});
