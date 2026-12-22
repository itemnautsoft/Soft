// Sprout Everywhere, kept on the device so he opens with no signal.
// The page itself: network first (so updates arrive), the saved copy when there's no answer in 4 s.
// three.js and the fonts never change at their address: saved copy first. GitHub's API is never touched.
const V = 'sprout-v1';
const CORE = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const EXT = ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'];
const FONTS = 'https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;800&display=swap';
const HOSTS = /^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
const put = async (c, url) => { try { const r = await fetch(url, { mode: 'cors' }); if (r.ok) { await c.put(url, r.clone()); return r; } } catch { } return null; };
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(V); await c.addAll(CORE);
  if (!await put(c, EXT[0])) throw new Error('no three.js yet');      // without it he can't open, so try again next visit
  await put(c, FONTS);                                                // the letters themselves are saved as the page uses them
  await self.skipWaiting();
})()));
// other Itemnaut apps share this site, so only ever clear our own old copies
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('sprout-') && k !== V) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (!u.pathname.startsWith(new URL('./', location).pathname)) return;
    e.respondWith((async () => {
      const c = await caches.open(V), hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' ? await c.match('./') : null);
      const net = fetch(r).then(n => { if (n.ok && !u.search) c.put(r.mode === 'navigate' ? './' : r, n.clone()); return n; });
      if (!hit) return net;
      net.catch(() => { });
      return Promise.race([net.catch(() => hit), new Promise(res => setTimeout(() => res(hit), 4000))]);
    })());
  } else if (HOSTS.test(u.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(V), hit = await c.match(r.url); if (hit) return hit;
      const n = await fetch(r); if (n.ok) c.put(r.url, n.clone()); return n;
    })());
  }
});
