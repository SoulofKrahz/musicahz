// Musicahz — Cloudflare Pages (modo avanzado: _worker.js), como Noticiahz.
// Solo se ejecuta en /manifest.webmanifest (ver _routes.json): el resto lo sirve Pages como archivos estáticos.
//
// Icono de la app instalada según el color con el que se instaló: la página guarda el color en la cookie mz_ic mientras
// la app NO está instalada y la congela al instalarla. Aquí se sirve, en la dirección de siempre, el manifest de ese color.
const COLORS = ['esmeralda', 'turquesa', 'azul', 'violeta', 'rosa', 'coral', 'naranja', 'ambar', 'grafito'];
async function manifest(req, url, env) {
  const m = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)mz_ic=([a-z]+)/);
  const k = m && COLORS.includes(m[1]) ? m[1] : '';
  const r = await env.ASSETS.fetch(new Request(new URL(k ? `/manifest-${k}.webmanifest` : '/manifest.webmanifest', url), req));
  const h = new Headers(r.headers);
  h.set('Content-Type', 'application/manifest+json');
  h.set('Cache-Control', 'no-cache');
  h.set('Vary', 'Cookie');
  return new Response(r.body, { status: r.status, headers: h });
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/manifest.webmanifest') return manifest(req, url, env);
    return env.ASSETS.fetch(req);
  },
};
