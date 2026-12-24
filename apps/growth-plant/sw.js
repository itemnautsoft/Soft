// Growth Plant offline cache: the page, its icons and the font, so the plant opens with no connection.
const V='growth-plant-v1';
const CORE=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const FONTS='https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;800&display=swap';
async function put(c,url){try{const r=await fetch(url,{mode:'cors'});if(r.ok){await c.put(url,r.clone());return r}}catch(e){}return null}
self.addEventListener('install',e=>{e.waitUntil((async()=>{
 const c=await caches.open(V);await c.addAll(CORE);
 const css=await put(c,FONTS);
 if(css){const t=await css.text();await Promise.all([...t.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m=>put(c,m[1])))}
 await self.skipWaiting();
})())});
// Other Itemnaut apps share this origin, so only clear this app's own old caches.
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('growth-plant-')&&k!==V)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin===location.origin){
  // Network first so updates arrive; the cache when there is no connection.
  e.respondWith((async()=>{const c=await caches.open(V);try{const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n}catch(err){return (await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'?await c.match('index.html'):null)||Response.error()}})());
 }else if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
  e.respondWith((async()=>{const c=await caches.open(V);const hit=await c.match(r.url);if(hit)return hit;try{const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r.url,n.clone());return n}catch(err){return Response.error()}})());
 }
});
