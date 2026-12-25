// Vending Machine offline cache: the app, its stock and the fonts, so it opens with no connection.
const V='vending-v2';
const CORE=['./','index.html','stock.json','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const FONTS='https://fonts.googleapis.com/css2?family=Bungee&family=DM+Sans:opsz,wght@9..40,400;9..40,600;9..40,700&family=VT323&display=swap';
async function put(c,url){try{const r=await fetch(url,{mode:'cors'});if(r.ok){await c.put(url,r.clone());return r}}catch(e){}return null}
self.addEventListener('install',e=>{e.waitUntil((async()=>{
 const c=await caches.open(V);await c.addAll(CORE);
 const css=await put(c,FONTS);
 if(css){const t=await css.text();const urls=[...t.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m=>m[1]);await Promise.all(urls.map(u=>put(c,u)))}
 await self.skipWaiting();
})())});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==V)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin===location.origin){
  // App files and stock: network first so new stock shows up, cache when offline.
  e.respondWith((async()=>{const c=await caches.open(V);try{const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n}catch(err){return (await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'?await c.match('index.html'):Response.error())}})());
  return;
 }
 if(/^(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname)){
  e.respondWith((async()=>{const c=await caches.open(V);const hit=await c.match(r.url);if(hit)return hit;try{const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r.url,n.clone());return n}catch(err){return Response.error()}})());
 }
});
