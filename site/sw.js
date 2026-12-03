// Musicahz — service worker (como Noticiahz). Si cambias iconos o manifest, sube el número de V.
// La app abre al instante con la copia guardada y funciona sin conexión; buscar discos y las portadas necesitan red.
const V = 'mz-2026-12-03-10', FONTS = 'mz-fonts', COVERS = 'mz-covers';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![V, FONTS, COVERS].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// La página: se abre con la copia guardada y, a la vez, se descarga la nueva para la próxima vez.
// La app compara su versión con version.txt y ofrece «Actualizar ahora».
function page(req, ev) {
  const net = caches.open(V).then(async c => { const r = await fetch(req, { cache: 'no-store' }); if (r.ok) await c.put('index.html', r.clone()); return r; });
  ev.waitUntil(net.catch(() => {}));
  return caches.open(V).then(async c => (await c.match('index.html')) || net.catch(async () => (await c.match('./')) || Response.error()));
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (u.pathname.endsWith('/version.txt')) return; // siempre a la red
    if (r.mode === 'navigate') return e.respondWith(page(r, e));
    // El manifest depende del color con el que se instaló (lo decide _worker.js por la cookie): de la red y, sin conexión, la copia
    if (u.pathname.endsWith('/manifest.webmanifest')) return e.respondWith(fetch(r).then(x => { if (x.ok) { const y = x.clone(); caches.open(V).then(c => c.put('manifest.webmanifest', y)); } return x; }).catch(() => caches.match('manifest.webmanifest')));
    return e.respondWith(caches.match(r, { ignoreSearch: true }).then(h => h || fetch(r)));
  }
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    return e.respondWith(caches.open(FONTS).then(async c => { const h = await c.match(r); const n = fetch(r).then(x => { if (x.ok || x.type === 'opaque') c.put(r, x.clone()); return x; }).catch(() => h); return h || n; }));
  }
  // Portadas: se guardan al verlas, así la colección se ve con portadas también sin conexión (máx. ~600)
  if (u.hostname === 'coverartarchive.org' || /(^|\.)archive\.org$/.test(u.hostname)) {
    return e.respondWith(caches.open(COVERS).then(async c => {
      const h = await c.match(r); if (h) return h;
      const x = await fetch(r);
      if (x.ok || x.type === 'opaque') { c.put(r, x.clone()); c.keys().then(k => { if (k.length > 600) k.slice(0, k.length - 600).forEach(q => c.delete(q)); }); }
      return x;
    }));
  }
  // MusicBrainz: directo a la red (la app avisa si no hay conexión)
});
