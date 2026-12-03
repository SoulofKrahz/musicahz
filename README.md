# Musicahz

Webapp personal creada por Krahz para llevar una colección física de discos (CD, vinilo, casete): ver, consultar,
marcar y clasificar, con lista de deseados y enlaces de búsqueda en tiendas. Datos y portadas de MusicBrainz y
Cover Art Archive (gratis, sin clave). Sin servidor: los discos viven en el navegador (IndexedDB).

La web está en `site/` y se publica sola en Cloudflare Pages al subir cambios a la rama `main`
(ver `.github/workflows/deploy.yml`): primero se prueba en un navegador real y solo se publica si todo pasa.

- Versión visible en la app: Ajustes → Avanzado. Si hay una más nueva publicada, la app avisa.
- En cada cambio: subir `VER` en `site/index.html`, `V` en `site/sw.js` y añadir la entrada en `CHANGES` (Novedades).
- Formato de `VER`: `AAAA-MM-DD-N` (N = 0, 1, 2… dentro del día) y `AAAA-MM-DD-N.M` para cambios menores.
  En `sw.js`: `mz-` + la misma versión.
- `version.txt` lo genera la publicación a partir de `VER`.

## Pruebas
- `node tests/smoke.cjs` — la prueba que ejecuta GitHub antes de publicar (móvil y PC, Playwright, MusicBrainz simulado).
  Con `SHOTS=/carpeta` guarda capturas de cada paso.

## Iconos
`node tools/iconos.cjs` regenera los PNG desde `site/icon.svg` y `tools/*.svg`.

## Servicios externos
- MusicBrainz (`musicbrainz.org/ws/2/`): máximo 1 petición por segundo; la app lleva una cola que lo respeta.
- Cover Art Archive: portadas; el service worker guarda las ~600 últimas vistas para verlas sin conexión.
- Tiendas (Discogs, Todocoleccion, Wallapop, eBay, Amazon, Bandcamp): solo enlaces a su buscador, sin API.

## Pendiente
Probar contra la API real de MusicBrainz y medir la cobertura de discos españoles; si se queda corta, valorar Discogs
como segunda fuente (requiere registrar la app y un token).
