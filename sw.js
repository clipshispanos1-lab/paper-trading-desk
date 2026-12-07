/* Paper Trading Desk offline support.
   On first visit it saves the app and the downloaded price history (data/*.js) on the device,
   so the installed app opens and replays with no internet. Updates download quietly in the background. */
const CACHE = 'ptd-v12';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './data/manifest.js'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL);
    try {
      const list = await (await fetch('./data/files.json', { cache: 'no-store' })).json();
      for (const f of list) { try { await c.add('./data/' + f); } catch (err) { /* keep going: one missing file shouldn't stop the rest */ } }
    } catch (err) { /* no data list: the app still works, Replay offline just has less history */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* Same-site files: answer from the device straight away, refresh the saved copy in the background.
   Other sites (live prices) and the stock relay always go to the network. */
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  /* the app page itself: newest version from the network when online (so friends in a room match), saved copy offline */
  if (e.request.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const r = await Promise.race([fetch(e.request, { cache: 'no-store' }), new Promise((_, no) => setTimeout(() => no(Error('slow')), 6000))]);
        if (r && r.ok) { c.put('./index.html', r.clone()); return r; }
      } catch (err) { /* offline or slow: use the saved copy */ }
      return (await c.match('./index.html')) || (await c.match(e.request, { ignoreSearch: true })) || new Response('Offline, and the app was not saved on this device yet.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || new Response('Offline, and this file was not saved on the device yet.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  })());
});




