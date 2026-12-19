// Pruebas del servidor propio (servidor.mjs) con el build de dist/: lo que
// pone delante de Astro. Uso: npm run build && node --test scripts/probar-servidor.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVIDOR = fileURLToPath(new URL('../servidor.mjs', import.meta.url));
const SIN_RED = fileURLToPath(new URL('./lib/sin-red.mjs', import.meta.url));
const ASTRO = fileURLToPath(new URL('../dist/client/_astro/', import.meta.url));
let proceso;
let base;

before(async () => {
  const libre = createServer();
  await new Promise((listo) => libre.listen(0, '127.0.0.1', listo));
  const puerto = libre.address().port;
  await new Promise((listo) => libre.close(listo));
  proceso = spawn(process.execPath, ['--import', SIN_RED, SERVIDOR], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(puerto), WORDPRESS_URL: '', MEDIOS_DIR: mkdtempSync(join(tmpdir(), 'medios-')) },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  base = `http://127.0.0.1:${puerto}`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/favicon.ico`)).ok) return;
    } catch {
      /* aún arrancando */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('servidor.mjs no arrancó en 20 s');
});
after(() => proceso?.kill());

const cache = async (ruta) => {
  const r = await fetch(base + ruta);
  await r.arrayBuffer();
  return { estado: r.status, cache: r.headers.get('cache-control') };
};

/*
  Los ficheros fijos sin huella en el nombre (logo, iconos, mapas) salían con
  `max-age=0`: el navegador volvía a preguntar por cada uno en cada página. Una
  hora sin preguntar y un día sirviendo el guardado mientras se comprueba: si
  se cambia uno con el mismo nombre (el mapa de la maqueta se regenera así),
  se ve el nuevo en la siguiente visita.
*/
test('los ficheros fijos sin huella se guardan una hora en el navegador', async () => {
  for (const ruta of ['/img/logo/actualidad-almanzora-960.webp', '/icono-192.png', '/apple-touch-icon.png', '/favicon.ico', '/mapas/levante-relieve.webp']) {
    assert.deepEqual(await cache(ruta), { estado: 200, cache: 'public, max-age=3600, stale-while-revalidate=86400' }, ruta);
  }
});

test('los de /_astro/ siguen siendo inmutables, y lo que no existe no se guarda como si fuera un fichero', async () => {
  const fichero = readdirSync(ASTRO).find((f) => f.endsWith('.css'));
  assert.deepEqual(await cache(`/_astro/${fichero}`), { estado: 200, cache: 'public, max-age=31536000, immutable' });
  const falta = await cache('/img/logo/no-existe.webp');
  assert.equal(falta.estado, 404);
  assert.notEqual(falta.cache, 'public, max-age=3600, stale-while-revalidate=86400');
  // Ni se sale de la carpeta pública con una ruta con trampa.
  const trampa = await cache('/img/../../package.json');
  assert.notEqual(trampa.cache, 'public, max-age=3600, stale-while-revalidate=86400');
});
