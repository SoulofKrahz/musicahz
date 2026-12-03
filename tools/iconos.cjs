// Genera los iconos de la app (como Noticiahz): los de siempre (Índigo) en site/ y uno por color en site/ic/,
// con su manifest-<color>.webmanifest. El color sale del mismo cálculo que usa la app (mzAcc), así coincide con la cabecera.
// Si añades o cambias un color en PRE (index.html), vuelve a ejecutarlo y actualiza mzIco (index.html) y COLORS (_worker.js).
// Uso: node tools/iconos.cjs   (con playwright disponible; PW_EXE=/ruta/chromium opcional)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site');
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const DISC = '<circle cx="32" cy="32" r="21" fill="#0b1020"/><circle cx="32" cy="32" r="15.5" fill="none" stroke="#ffffff2e" stroke-width="1.6"/><circle cx="32" cy="32" r="10" fill="none" stroke="#ffffff22" stroke-width="1.6"/><circle cx="32" cy="32" r="6" fill="#fff"/><circle cx="32" cy="32" r="1.8" fill="#0b1020"/>';
const svg = (c, kind) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` + ({
  round: `<rect width="64" height="64" rx="15" fill="${c}"/>${DISC}`,
  mask: `<rect width="64" height="64" fill="${c}"/><g transform="translate(32 32) scale(.78) translate(-32 -32)">${DISC}</g>`,
  square: `<rect width="64" height="64" fill="${c}"/>${DISC}`,
})[kind] + `</svg>`;
(async () => {
  const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
  const pre = eval(html.match(/const PRE = (\[\[.*?\]\]);/)[1]);
  const acc = html.match(/(window\.mzAcc=function[\s\S]*?\}\};)/)[1];
  const b = await chromium.launch({ executablePath: process.env.PW_EXE || undefined }), p = await b.newPage();
  const shot = async (s, n, file) => { await p.setViewportSize({ width: n, height: n }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${s}`); await p.screenshot({ path: file, omitBackground: true }); };
  await p.setContent('<script>' + acc + '</script>');
  const cols = await p.evaluate(pre => Object.fromEntries(pre.filter(x => x[1] != null).map(([n, h, s]) => [n, mzAcc(h, s).fav])), pre);
  const base = JSON.parse(fs.readFileSync(path.join(SITE, 'manifest.webmanifest'), 'utf8'));
  // Índigo (el color de partida): iconos de siempre en la raíz
  const IND = '#4f46e5';
  fs.writeFileSync(path.join(SITE, 'icon.svg'), svg(IND, 'round'));
  await shot(svg(IND, 'round'), 192, path.join(SITE, 'icon-192.png'));
  await shot(svg(IND, 'round'), 512, path.join(SITE, 'icon-512.png'));
  await shot(svg(IND, 'mask'), 512, path.join(SITE, 'icon-maskable-512.png'));
  await shot(svg(IND, 'square'), 180, path.join(SITE, 'apple-touch-icon.png'));
  fs.mkdirSync(path.join(SITE, 'ic'), { recursive: true });
  for (const [name, h] of pre) {
    if (h == null) continue;
    const k = slug(name), c = cols[name];
    for (const n of [192, 512]) await shot(svg(c, 'round'), n, path.join(SITE, 'ic', `${k}-${n}.png`));
    await shot(svg(c, 'mask'), 512, path.join(SITE, 'ic', `${k}-mask.png`));
    await shot(svg(c, 'square'), 180, path.join(SITE, 'ic', `${k}-apple.png`));
    const m = JSON.parse(JSON.stringify(base));
    m.icons = [{ src: `ic/${k}-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: `ic/${k}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: `ic/${k}-mask.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }];
    m.theme_color = c;
    (m.shortcuts || []).forEach(x => x.icons = [{ src: `ic/${k}-192.png`, sizes: '192x192', type: 'image/png' }]);
    fs.writeFileSync(path.join(SITE, `manifest-${k}.webmanifest`), JSON.stringify(m, null, 2) + '\n');
  }
  console.log('Iconos:', cols);
  await b.close();
})();
