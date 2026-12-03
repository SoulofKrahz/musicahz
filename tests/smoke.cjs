// Prueba de humo de Musicahz: arranca la app en un navegador real (móvil y PC) con MusicBrainz simulado
// y comprueba que lo principal funciona. Si algo falla, el flujo de GitHub no publica.
// Uso: node tests/smoke.cjs   (PW_EXE=/ruta/chromium opcional; SHOTS=carpeta para guardar capturas)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site'), BASE = 'http://app.test/';
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', txt: 'text/plain' };
const VER = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8').match(/const VER = '([^']+)'/)[1];
const RG = '11111111-1111-1111-1111-111111111111', RG2 = '33333333-3333-3333-3333-333333333333', REL = '22222222-2222-2222-2222-222222222222';
const AC = [{ name: 'Kase.O', joinphrase: '', artist: { id: 'a1', name: 'Kase.O' } }];
const rg = (id, t, y, ty = 'Album') => ({ id, title: t, 'primary-type': ty, 'secondary-types': [], 'first-release-date': y, 'artist-credit': AC });
const MBR = [
  ['release-group?query', { count: 30, 'release-groups': [rg(RG, 'El círculo', '2016-02-12'), rg(RG2, 'Mazas y catapultas', '2013'), rg('44444444-4444-4444-4444-444444444444', 'Repartiendo arte', '2001', 'EP'), rg('55555555-5555-5555-5555-555555555555', 'Triple XXX', '2006', 'Single')] }],
  ['release-group?artist', { 'release-group-count': 2, 'release-groups': [rg(RG, 'El círculo', '2016-02-12'), rg(RG2, 'Mazas y catapultas', '2013')] }],
  ['release-group/', { genres: [{ name: 'hip hop', count: 3 }, { name: 'spanish hip hop', count: 2 }], relations: [{ url: { resource: 'https://www.discogs.com/master/777-Kase-O-Mazas' } }] }],
  ['release?release-group', { releases: [{ id: REL, title: 'El círculo', date: '2016-02-12', country: 'ES', barcode: '8435008881234', media: [{ format: '12" Vinyl' }], 'label-info': [{ label: { name: 'Boa' }, 'catalog-number': 'BOA-1' }] }] }],
  ['release?query', { releases: [{ id: REL, title: 'El círculo', date: '2016-02-12', country: 'ES', barcode: '8435008881234', media: [{ format: 'CD' }], 'release-group': { id: RG, 'primary-type': 'Album', 'first-release-date': '2016' }, 'artist-credit': AC }] }],
  ['release/', { media: [{ format: 'CD', position: 1, tracks: [{ number: '1', title: 'Intro', length: 95000 }, { number: '2', title: 'Esto no para', length: 240000 }] }] }],
  ['artist/', { relations: [{ type: 'official homepage', url: { resource: 'https://kaseo.example/' } }, { type: 'social network', url: { resource: 'https://x.example/kaseo' } }] }],
  ['artist?', { artists: [{ id: 'a1', name: 'Kase.O', country: 'ES', type: 'Person' }] }],
];
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); console.log((cond ? '  ✓ ' : '  ✗ ') + msg); };
let remoteVer = VER; const DG = [];

// _worker.js: sirve el manifest del color guardado en la cookie mz_ic (como Noticiahz)
async function workerTest() {
  console.log('\n== worker');
  const w = (await import(require('url').pathToFileURL(path.join(SITE, '_worker.js')).href)).default;
  const env = { ASSETS: { fetch: async q => new Response(fs.readFileSync(path.join(SITE, new URL(q.url).pathname))) } };
  const get = async c => JSON.parse(await (await w.fetch(new Request('https://app.test/manifest.webmanifest', { headers: c ? { Cookie: c } : {} }), env)).text()).icons[0].src;
  const r = [await get('mz_ic=violeta; mz_icl=1'), await get(''), await get('mz_ic=x../')];
  ok(r[0] === 'ic/violeta-192.png' && r[1] === 'icon-192.png' && r[2] === 'icon-192.png', `el manifest lleva el icono del color guardado (${r.join(', ')})`);
  ok(JSON.parse(fs.readFileSync(path.join(SITE, '_routes.json'), 'utf8')).include.includes('/manifest.webmanifest'), '_routes.json pasa el manifest por el worker');
  const miss = fs.readdirSync(SITE).filter(f => /^manifest.*\.webmanifest$/.test(f)).flatMap(f => JSON.parse(fs.readFileSync(path.join(SITE, f), 'utf8')).icons.map(i => i.src)).filter(s => !fs.existsSync(path.join(SITE, s)));
  ok(!miss.length, 'todos los iconos de los manifests existen' + (miss.length ? ': ' + miss.join(', ') : ''));
}

async function run(browser, label, viewport, mobile) {
  console.log(`\n== ${label}`);
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', locale: 'es-ES' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(BASE)) {
      let f = new URL(u).pathname.slice(1) || 'index.html';
      if (f === 'version.txt') return r.fulfill({ status: 200, contentType: 'text/plain', body: remoteVer });
      const fp = path.join(SITE, f);
      if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ status: 200, contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(fp) });
    }
    if (u.startsWith('https://api.discogs.com/')) { DG.push(u); const b = u.includes('/masters/777') ? { num_for_sale: 5, lowest_price: 9 } : u.includes('marketplace/stats/') ? { num_for_sale: 8, lowest_price: { value: 12.5, currency: 'EUR' } } : null; return r.fulfill(b ? { status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(b) } : { status: 404, body: '' }); }
    if (u.includes('musicbrainz.org/ws/2/')) { const k = u.split('/ws/2/')[1]; const m = MBR.find(([pfx]) => k.startsWith(pfx)); return r.fulfill(m ? { status: 200, contentType: 'application/json', body: JSON.stringify(m[1]) } : { status: 404, body: '' }); }
    return r.fulfill({ status: 404, body: '' }); // portadas, fuentes y demás: sin red
  });
  const shot = n => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, `${label}-${n}.png`) });
  await p.goto(BASE);
  await p.waitForSelector('text=Empieza por el primer disco');
  ok(true, 'abre con la colección vacía');
  await shot('0');

  // Añadir por nombre, con edición
  await p.click('a[href="#anadir"] >> visible=true');
  await p.fill('#fa', 'El circulo'); await p.press('#fa', 'Enter');
  await p.waitForSelector('[data-add]');
  ok(await p.locator('#rl .row').count() === 4, 'busca por nombre en MusicBrainz');
  await p.fill('#rf', 'mazas'); ok(await p.locator('#rl .row').count() === 1, 'filtra dentro de los resultados');
  await p.fill('#rf', ''); await p.click('[data-tf="EP"]'); ok(await p.locator('#rl .row').count() === 1, 'filtra por tipo (EP)');
  await p.click('[data-tf=""]'); ok(await p.locator('#more').count() === 1, 'ofrece ver más resultados');
  await p.fill('#fa', ''); await p.type('#fa', 'kase circ', { delay: 30 });
  await p.waitForSelector('#rl .row', { timeout: 8000 });
  ok(await p.locator('#rl .row').count() === 4, 'busca mientras escribes, sin pulsar Buscar');
  await shot('1');
  await p.locator('[data-add]').first().click();
  await p.waitForSelector('text=12" Vinyl');
  await p.click('[data-ed="0"]');
  await p.waitForSelector('.own');
  ok(true, 'elige la edición y añade el disco');
  // Deseado desde los resultados
  await p.locator('[data-want]').first().click();
  await p.waitForFunction(() => document.querySelectorAll('#out .own').length === 2);
  ok(true, 'añade a deseados con la ★');
  // Código de barras y artista
  await p.click('[data-mode=barras]'); await p.fill('#fa', '8435008881234'); await p.click('#fs button');
  await p.waitForSelector('#out .own');
  ok(true, 'reconoce por código de barras un disco que ya tienes');
  await p.click('[data-mode=artista]'); await p.fill('#fa', 'Kase.O'); await p.press('#fa', 'Enter');
  await p.click('[data-art]'); await p.waitForSelector('text=tienes o quieres 2');
  ok(true, 'muestra la discografía del artista marcando lo que tienes');

  // Colección
  await p.goto(BASE + '#coleccion'); await p.waitForSelector('[data-open]');
  await p.waitForTimeout(1300); // géneros de MusicBrainz (cola de 1/s)
  await p.goto(BASE + '#stats'); await p.goto(BASE + '#coleccion'); await p.waitForSelector('[data-open]');
  ok(await p.locator('#gen option').count() === 2, 'rellena el género desde MusicBrainz y aparece el filtro');
  await shot('2');
  await p.locator('[data-open]').first().click();
  await p.click('[data-mk=fav]'); await p.click('[data-rate="4"]');
  await p.click('#ldtrk'); await p.waitForSelector('text=Esto no para');
  ok(true, 'ficha: marcas, valoración y canciones');
  await shot('3');
  await p.keyboard.press('Escape');
  await p.click('[data-flag=fav]'); ok(await p.locator('#res [data-open]').count() === 1, 'filtra favoritos');
  await p.click('[data-flag=fav]');

  // Deseados con tiendas
  await p.goto(BASE + '#deseados'); await p.waitForSelector('.wl summary');
  await p.click('.wl summary'); await p.waitForSelector('.wl details[open] .sl');
  await p.waitForFunction(() => /a la venta/.test(document.querySelector('[data-dg] .sd')?.textContent || ''), null, { timeout: 8000 });
  ok((await p.locator('[data-dg] .sd').innerText()).includes('5 copias a la venta') && (await p.getAttribute('[data-dg]', 'href')).includes('master_id=777'), 'precio de Discogs: copias a la venta y enlace a sus ofertas');
  const hrefs = await p.locator('.wl details[open] .wg:nth-child(n+2) a.sl').evaluateAll(a => a.map(x => x.href));
  ok(await p.locator('.wl details[open] .wg h4').count() === 3, 'deseados: Oficial, Nuevo y Segunda mano');
  await p.waitForSelector('[data-off] a.sl'); ok((await p.locator('[data-off]').innerText()).includes('Web oficial') && !(await p.locator('[data-off]').innerText()).includes('x.example'), 'web oficial del artista desde MusicBrainz (sin redes sociales)');
  await p.click('[data-wadd]'); await p.fill('#aski', 'tienda.example/kaseo'); await p.click('#askok');
  await p.waitForSelector('[data-off] [data-wdel]'); ok((await p.getAttribute('[data-off] .slr a.sl', 'href')) === 'https://tienda.example/kaseo', 'añadir tu propia web de compra del artista');
  ok(hrefs.length === 7 && hrefs.some(h => h.includes('todocoleccion.net') && h.includes('Mazas')) && hrefs.some(h => h.includes('fnac.es')) && !hrefs.some(h => h.includes('casadellibro')), `enlaces de compra en deseados (${hrefs.length})`);
  await shot('4');
  await p.click('[data-got]'); await p.waitForSelector('.sheet');
  await p.keyboard.press('Escape');
  await p.goto(BASE + '#coleccion'); await p.waitForSelector('[data-open]');
  ok(await p.locator('#res [data-open]').count() === 2, '«Ya lo tengo» lo pasa a la colección');

  // Eliminar y deshacer
  await p.locator('#res [data-open]').first().click(); await p.click('#del');
  await p.waitForSelector('#undo:not([hidden])');
  ok(await p.locator('#res [data-open]').count() === 1, 'elimina un disco');
  await p.click('#undo button');
  ok(await p.locator('#res [data-open]').count() === 2, 'deshacer lo recupera');

  // Ajustes
  await p.click(mobile ? '#st2' : '#st'); await p.waitForSelector('#md.show');
  ok(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fs').trim()) === '0.9', 'tamaño de texto normal = 0.9');
  await p.click('[data-sw="4"]');
  ok(await p.evaluate(() => !!document.getElementById('acs')), 'cambia el color de la app');
  ok((await ctx.cookies()).some(c => c.name === 'mz_ic' && c.value === 'violeta'), 'el color elegido queda para el icono al instalar');
  await shot('5');
  await p.click('[data-tab=ti]'); await p.click('[data-shop=bandcamp] >> xpath=..');
  await p.click('[data-tab=co]'); ok(await p.locator('[data-tren]').count() === 2, 'gestiona etiquetas');
  await p.click('[data-tab=da]'); ok(await p.locator('#bx').count() === 1, 'pestaña Datos con copia de seguridad');
  await p.click('[data-tab=av]'); await p.waitForSelector('text=Diseñado y creado por');
  await p.click('#chg'); await p.waitForSelector('.chgl'); await p.click('#askok');
  ok(true, 'Avanzado: versión, novedades y registro');
  await shot('6');
  await p.keyboard.press('Escape');
  ok(!(await p.locator('#md.show').count()), 'Escape cierra Ajustes');
  await p.goto(BASE + '#deseados');
  // Ya no hay deseados (pasó a la colección): añadir uno a mano para ver Bandcamp
  await p.goto(BASE + '#anadir'); await p.click('#man'); await p.fill('#mt', 'Disco raro'); await p.fill('#ma', 'Grupo local'); await p.click('#mes [data-v=deseo]');
  await p.setInputFiles('#mcv', path.join(SITE, 'icon-512.png')); await p.click('#mf .btn.full');
  await p.waitForSelector('.dt .cv img'); ok((await p.getAttribute('.dt .cv img', 'src')).startsWith('data:image/jpeg'), 'carátula propia al añadir a mano');
  await p.setInputFiles('#cvf', path.join(SITE, 'apple-touch-icon.png')); await p.waitForSelector('#cvx'); ok(true, 'cambiar carátula desde la ficha');
  await p.click('#buy summary'); await p.waitForSelector('#buy[open] a.sl');
  ok(await p.locator('#buy .wg:nth-child(n+2) a.sl').count() === 8, 'añadir a mano como deseado, con Bandcamp activado');
  await p.keyboard.press('Escape');

  // Ajustes → Colección → Géneros: lista de discos sin género y abrir su ficha desde ahí
  await p.goto(BASE + '#coleccion'); await p.locator('#res [data-open]').first().click(); await p.selectOption('#gsel', ''); await p.keyboard.press('Escape');
  await p.click(mobile ? '#st2' : '#st'); await p.click('[data-tab=co]');
  const sinG = await p.locator('.gsl [data-open]').count();
  ok(sinG >= 1, `lista los discos sin género (${sinG})`);
  await p.locator('.gsl [data-open]').first().click(); await p.waitForSelector('#gsel');
  await p.selectOption('#gsel', 'Rock'); if (await p.locator('#askok').count()) await p.click('#askok');
  await p.click('.sheet [data-close]');
  ok(await p.locator('.gsl [data-open]').count() === sinG - 1 && await p.evaluate(() => document.querySelector('#md.show') !== null), 'al ponerle género desaparece de la lista y Ajustes sigue abierto');
  await p.keyboard.press('Escape');

  // Unir artistas (Ajustes → Colección) y separar con deshacer
  await p.click(mobile ? '#st2' : '#st'); await p.click('[data-tab=co]'); await p.click('#mrg');
  await p.waitForSelector('.mlist'); await p.locator('.mlist input').nth(0).check(); await p.locator('.mlist input').nth(1).check();
  await p.fill('#mn', 'Kase.O'); await p.click('#mok');
  await p.waitForSelector('[data-gsep="Kase.O"]');
  ok(await p.evaluate(() => document.querySelector('#md.show') !== null), 'unir artistas desde Ajustes sin cerrar Ajustes');
  ok(await p.locator('[data-gsep="Kase.O"]').count() === 1, 'artistas unidos aparecen en Ajustes → Colección');
  await p.click('[data-gsep="Kase.O"]'); await p.waitForSelector('[data-gsep]', { state: 'detached' }); ok(true, 'separar artistas');
  await p.click('#undo button'); await p.waitForSelector('[data-gsep="Kase.O"]'); ok(true, 'deshacer separar');
  await p.keyboard.press('Escape');
  await p.goto(BASE + '#deseados'); await p.click('.wl summary'); await p.click('.wl details[open] [data-open]');
  await p.waitForSelector('.ag .tag'); ok((await p.locator('.ag .tag').innerText()).includes('Kase.O'), 'la ficha indica el grupo del artista');
  await p.keyboard.press('Escape');
  // Género con desplegable (y aplicar a los demás discos del artista) y etiquetas con botones
  await p.goto(BASE + '#coleccion'); await p.locator('#res [data-open]').first().click();
  await p.selectOption('#gsel', 'Rap español');
  if (await p.locator('#askok').count()) await p.click('#askok');
  ok((await p.locator('#gsel').inputValue()) === 'Rap español', 'género con desplegable');
  await p.click('#tgd summary'); await p.fill('#tgn', 'firmado en concierto'); await p.click('#tgb');
  ok((await p.locator('#tgs').innerText()).includes('#firmado en concierto'), 'crear etiqueta desde el desplegable');
  await p.click('#tgc [data-tg="firmado en concierto"]'); ok(!(await p.locator('#tgs').innerText()).includes('firmado en concierto'), 'quitar etiqueta tocándola');
  await p.keyboard.press('Escape');

  // Aviso de versión nueva
  remoteVer = '2099-01-01-0';
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.reload(); await p.waitForSelector('#vnb:not([hidden])', { timeout: 6000 });
  ok(true, 'avisa cuando hay versión nueva');
  remoteVer = VER;

  // Tras actualizar se enseñan las novedades
  await p.evaluate(() => localStorage.setItem('mz_ver', '"2026-01-01-0"'));
  await p.goto(BASE + '#coleccion'); await p.reload(); await p.waitForSelector('text=Musicahz actualizada');
  ok(await p.locator('.askd .nvl li').count() > 0, 'después de actualizar enseña las novedades');
  await p.click('#askok');
  await p.click(mobile ? '#st2' : '#st'); await p.click('[data-tab=av]');
  ok(await p.locator('#mc .nvl li').count() > 0, 'Novedades a la vista en Ajustes → Avanzado');
  await p.keyboard.press('Escape');
  // Persistencia y modo oscuro
  await p.goto(BASE + '#coleccion'); await p.reload(); await p.waitForSelector('[data-open]');
  ok(await p.locator('#res [data-open]').count() === 2, 'los datos siguen tras recargar');
  await p.click('#th'); ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'modo oscuro');
  await shot('7');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nada se sale de la pantalla');
  ok(!errs.length, 'sin errores de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PW_EXE || undefined });
  try {
    await workerTest();
    await run(browser, 'movil', { width: 380, height: 800 }, true);
    await run(browser, 'pc', { width: 1280, height: 860 }, false);
  } catch (e) { fails.push('La prueba se interrumpió: ' + e.message); console.log(e); }
  await browser.close();
  console.log(fails.length ? `\nFALLA: ${fails.length}\n- ${fails.join('\n- ')}` : '\nTodo correcto');
  process.exit(fails.length ? 1 : 0);
})();
