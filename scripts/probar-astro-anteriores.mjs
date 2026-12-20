// Los ficheros de /_astro/ de compilaciones anteriores siguen sirviéndose unos días.
// Revisión del 20-dic: Cloudflare daba 404 a trozos de compilaciones viejas que pedían
// Googlebot (pinta días después con el HTML que guardó), las pestañas abiertas durante un
// despliegue (la parte interactiva que aún no había cargado se quedaba sin cargar) y el
// contenedor viejo durante el relevo (no tiene los del nuevo). Se guardan en el volumen que
// sobrevive a los despliegues y que comparten los dos contenedores del relevo.
// Uso: node --test scripts/probar-astro-anteriores.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, statSync, utimesSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { guardarAstroDeEstaVersion, servirAstroAnterior, DIAS_ARCHIVO } from '../servidor/astroAnteriores.mjs';

const raiz = mkdtempSync(join(tmpdir(), 'astro-anteriores-'));
after(() => rmSync(raiz, { recursive: true, force: true }));
const DIA = 86_400_000;

function version(nombre, ficheros) {
  const dir = join(raiz, nombre);
  mkdirSync(join(dir, 'fonts'), { recursive: true });
  for (const [ruta, texto] of Object.entries(ficheros)) writeFileSync(join(dir, ruta), texto);
  return dir;
}

// Todo lo de arriba antes de la primera prueba: un after() de la raíz corre al acabar las
// pruebas definidas hasta la primera espera, y borraba la carpeta antes de tiempo.
const actual = version('actual', { 'Portada.NUEVO.js': 'nuevo' });
const archivo = join(raiz, 'archivo-3');
mkdirSync(join(archivo, 'fonts'), { recursive: true });
writeFileSync(join(archivo, 'Portada.VIEJO.js'), 'export const viejo = 1;');
writeFileSync(join(archivo, 'Layout.VIEJO.css'), 'a{}');
writeFileSync(join(archivo, 'fonts', 'letra.VIEJA.woff2'), 'w');
writeFileSync(join(archivo, '.oculto'), 'no');
writeFileSync(join(raiz, 'fuera.js'), 'no');

const servidor = createServer((peticion, respuesta) => {
  const ruta = peticion.url.split('?')[0];
  if (servirAstroAnterior(peticion, respuesta, ruta, { actual, archivo })) return;
  respuesta.writeHead(299).end('astro');
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
after(() => servidor.close());
const base = 'http://127.0.0.1:' + servidor.address().port;

test('cada versión deja sus ficheros en el archivo y se podan los de hace más de dos semanas', () => {
  const deposito = join(raiz, 'archivo-1');
  const ahora = Date.now();
  const v1 = version('v1', { 'Portada.AAA.js': 'uno', 'Layout.AAA.css': 'a{}', 'fonts/letra.AAA.woff2': 'w' });
  assert.deepEqual(guardarAstroDeEstaVersion(v1, deposito, ahora), { copiados: 3, podados: 0 });
  // Un fichero de una versión muy vieja que ya no está en la actual.
  writeFileSync(join(deposito, 'Viejo.ZZZ.js'), 'viejo');
  const haceMucho = (ahora - (DIAS_ARCHIVO + 1) * DIA) / 1000;
  utimesSync(join(deposito, 'Viejo.ZZZ.js'), haceMucho, haceMucho);
  // Uno de la versión actual que lleva semanas sin cambiar no se poda: sigue en uso.
  utimesSync(join(deposito, 'Layout.AAA.css'), haceMucho, haceMucho);

  const v2 = version('v2', { 'Portada.BBB.js': 'dos', 'Layout.AAA.css': 'a{}', 'fonts/letra.AAA.woff2': 'w' });
  assert.deepEqual(guardarAstroDeEstaVersion(v2, deposito, ahora), { copiados: 1, podados: 1 });
  assert.ok(existsSync(join(deposito, 'Portada.AAA.js')), 'el de la versión anterior se queda');
  assert.ok(existsSync(join(deposito, 'Portada.BBB.js')));
  assert.ok(existsSync(join(deposito, 'fonts/letra.AAA.woff2')));
  assert.ok(!existsSync(join(deposito, 'Viejo.ZZZ.js')), 'el de hace más de dos semanas se poda');
  assert.ok(statSync(join(deposito, 'Layout.AAA.css')).mtimeMs > ahora - DIA, 'el que sigue en uso se renueva');
});

test('sin carpeta de la versión (desarrollo, compilación rota) no hace nada ni rompe', () => {
  assert.deepEqual(guardarAstroDeEstaVersion(join(raiz, 'no-existe'), join(raiz, 'archivo-2')), { copiados: 0, podados: 0 });
});

test('un fichero de una versión anterior se sirve del archivo, inmutable y con su tipo', async () => {
  const r = await fetch(base + '/_astro/Portada.VIEJO.js');
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'export const viejo = 1;');
  assert.match(r.headers.get('content-type'), /^text\/javascript/);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.match((await fetch(base + '/_astro/Layout.VIEJO.css')).headers.get('content-type'), /^text\/css/);
  assert.equal((await fetch(base + '/_astro/fonts/letra.VIEJA.woff2')).headers.get('content-type'), 'font/woff2');
});

test('lo de la versión actual, lo que no está y lo raro siguen su camino hacia Astro', async () => {
  for (const ruta of ['/_astro/Portada.NUEVO.js', '/_astro/No.Esta.js', '/_astro/.oculto', '/_astro/..%2Ffuera.js',
    '/_astro/../fuera.js', '/_astro/fonts/../../fuera.js', '/otra/Portada.VIEJO.js']) {
    const r = await fetch(base + ruta);
    assert.equal(r.status, 299, ruta);
  }
  const post = await fetch(base + '/_astro/Portada.VIEJO.js', { method: 'POST' });
  assert.equal(post.status, 299, 'solo GET y HEAD');
});
