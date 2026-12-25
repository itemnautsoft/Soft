// Keeps Cook-along working without a connection. The page is refreshed from the network when there is one.
const C='cook-along-2';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','pdf.js','pdf.worker.js','manifest.webmanifest','icon-192.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('cook-along-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  const font=/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);if(u.origin!==location.origin&&!font)return;
  const key=e.request.mode==='navigate'?'./':e.request,save=r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(key,c))}return r};
  if(e.request.mode==='navigate')e.respondWith(fetch(u.href,{cache:'no-cache'}).then(save).catch(()=>caches.match('./')));
  else e.respondWith(caches.match(key).then(h=>h||fetch(e.request).then(save)));
});
