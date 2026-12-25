// Panelsmith offline cache: the app, its fonts and (after first use) the photo-pose models, so it opens with no connection.
const V='panelsmith-v1';
const CORE=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{const c=await caches.open(V);await c.addAll(CORE);await self.skipWaiting()})())});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('panelsmith-')&&k!==V)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin===location.origin){
  // App files: network first so updates arrive, cache when offline.
  e.respondWith((async()=>{const c=await caches.open(V);try{const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n}catch(err){return (await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'?await c.match('index.html'):Response.error())}})());
  return;
 }
 if(/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|storage\.googleapis\.com)$/.test(u.hostname)){
  // Fonts and models never change at a given URL: cache first.
  e.respondWith((async()=>{const c=await caches.open(V);const hit=await c.match(r.url);if(hit)return hit;try{const n=await fetch(r.url,{mode:'cors',credentials:'omit'});if(n.ok)c.put(r.url,n.clone());return n}catch(err){return Response.error()}})());
 }
});
