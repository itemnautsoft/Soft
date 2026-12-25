// ROOSTER offline cache: the app opens with no connection. Bump V when this file changes.
const V='rooster-v1';
const CORE=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('rooster-')&&k!==V)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 // App files: the network first, so updates arrive; the saved copy when there's no connection.
 if(u.origin===location.origin)e.respondWith((async()=>{const c=await caches.open(V);try{const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n}catch(err){return(await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'?await c.match('index.html'):null)||Response.error()}})());
 // The Firebase library never changes at a given address: saved copy first.
 else if(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/'))e.respondWith((async()=>{const c=await caches.open(V);const h=await c.match(r.url);if(h)return h;const n=await fetch(r);if(n.ok)c.put(r.url,n.clone());return n})());
});
