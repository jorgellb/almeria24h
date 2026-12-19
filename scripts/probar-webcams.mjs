// Las cámaras de Vera a través de la web (src/lib/webcams.ts): una imagen
// de cada cámara cada pocos segundos, la pidan cuantos la pidan, reducida y
// en WebP. Con un servidor de cámaras de mentira: nada sale de la máquina.
// Uso: node --test scripts/probar-webcams.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import sharp from 'sharp';

const salida = new URL('../node_modules/.cache/probar-webcams/webcams.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/webcams.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  logLevel: 'silent',
});
const { crearCamaras, urlDeCamara } = await import(salida.href);

const BASE = 'https://camaras.prueba/zm/cgi-bin/nph-zms?user=quien&pass=secreta';
const JPEG = await sharp({ create: { width: 640, height: 360, channels: 3, background: '#3f86ba' } }).jpeg().toBuffer();

/** Un servidor de cámaras de mentira: cuenta lo que se le pide y contesta lo que se le diga. */
function servidorFalso(respuesta = () => new Response(JPEG, { headers: { 'Content-Type': 'image/jpeg' } })) {
  const pedidos = [];
  const traer = async (url, opciones) => {
    pedidos.push(url);
    return respuesta(url, opciones);
  };
  return { traer, pedidos };
}

function reloj(inicio = Date.UTC(2026, 11, 19, 20, 0, 0)) {
  let t = inicio;
  return { ahora: () => t, pasar: (ms) => (t += ms) };
}

const silencio = () => {};

test('la dirección de cada cámara conserva el usuario y pide una sola imagen de ese monitor', () => {
  const url = new URL(urlDeCamara(`${BASE}&monitor=99&mode=jpeg`, 7));
  assert.equal(url.origin + url.pathname, 'https://camaras.prueba/zm/cgi-bin/nph-zms');
  assert.equal(url.searchParams.get('user'), 'quien');
  assert.equal(url.searchParams.get('pass'), 'secreta');
  assert.equal(url.searchParams.get('monitor'), '7');
  assert.equal(url.searchParams.get('mode'), 'single', 'una imagen, no el vídeo sin fin');
  assert.equal(url.searchParams.get('scale'), '50');
});

test('una cámara que no existe o un ancho fuera de la lista no llegan al Ayuntamiento', async () => {
  const falso = servidorFalso();
  const camaras = crearCamaras({ base: BASE, traer: falso.traer, avisar: silencio });
  assert.equal((await camaras.servir('no-existe', null)).status, 404);
  assert.equal((await camaras.servir('constructor', null)).status, 404);
  for (const ancho of ['123', 'abc', '4800', '']) assert.equal((await camaras.servir('cala-marques', ancho)).status, 400, `ancho «${ancho}»`);
  assert.equal(falso.pedidos.length, 0);
});

test('sin la dirección del servidor de cámaras contesta «sin señal» y lo dice una sola vez en el registro', async () => {
  const avisos = [];
  const camaras = crearCamaras({ base: '', avisar: (m) => avisos.push(m) });
  assert.equal((await camaras.servir('cala-marques', null)).status, 503);
  assert.equal((await camaras.servir('el-playazo', null)).status, 503);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /VERA_WEBCAMS_URL/);
});

test('sirve la imagen en WebP a 480 px (o a 960 si se pide), con la hora en que se tomó', async () => {
  const t = reloj();
  const falso = servidorFalso();
  const camaras = crearCamaras({ base: BASE, traer: falso.traer, ahora: t.ahora, avisar: silencio });
  const r = await camaras.servir('cala-marques', null);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/webp');
  assert.equal(r.headers.get('last-modified'), new Date(t.ahora()).toUTCString());
  assert.match(r.headers.get('cache-control'), /^public, max-age=\d+$/);
  assert.equal(r.headers.get('x-robots-tag'), 'noindex');
  const meta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 480, 270]);
  const grande = await sharp(Buffer.from(await (await camaras.servir('cala-marques', '960')).arrayBuffer())).metadata();
  assert.equal(grande.width, 640, 'nunca más grande que la original');
  assert.equal(new URL(falso.pedidos[0]).searchParams.get('monitor'), '7');
});

test('la pidan cuantos la pidan, al Ayuntamiento se le pide una imagen por cámara cada pocos segundos', async () => {
  const t = reloj();
  const falso = servidorFalso();
  const camaras = crearCamaras({ base: BASE, traer: falso.traer, ahora: t.ahora, vigenciaMs: 10_000, avisar: silencio });
  const respuestas = await Promise.all([camaras.servir('puerto-rey', null), camaras.servir('puerto-rey', '960'), camaras.servir('puerto-rey', null)]);
  assert.deepEqual(respuestas.map((r) => r.status), [200, 200, 200]);
  assert.equal(falso.pedidos.length, 1, 'tres a la vez: un pedido');
  t.pasar(9_000);
  await camaras.servir('puerto-rey', null);
  assert.equal(falso.pedidos.length, 1, 'dentro de los 10 s vale la misma');
  t.pasar(2_000);
  await camaras.servir('puerto-rey', null);
  assert.equal(falso.pedidos.length, 2, 'pasados los 10 s se pide otra');
  await camaras.servir('las-marinas', null);
  assert.equal(falso.pedidos.length, 3, 'cada cámara la suya');
});

test('si la cámara falla se sigue viendo la última imagen un rato, con su hora; luego «sin señal»', async () => {
  const t = reloj();
  let cae = false;
  const falso = servidorFalso(() => (cae ? new Response('caído', { status: 502 }) : new Response(JPEG, { headers: { 'Content-Type': 'image/jpeg' } })));
  const avisos = [];
  const camaras = crearCamaras({
    base: BASE, traer: falso.traer, ahora: t.ahora, vigenciaMs: 10_000, caducidadMs: 600_000, pausaTrasFalloMs: 30_000, avisar: (m) => avisos.push(m),
  });
  const buena = await camaras.servir('paseo-maritimo', null);
  const hora = buena.headers.get('last-modified');
  cae = true;
  t.pasar(20_000);
  const vieja = await camaras.servir('paseo-maritimo', null);
  assert.equal(vieja.status, 200);
  assert.equal(vieja.headers.get('last-modified'), hora, 'la de antes, con su hora de verdad');
  assert.equal(falso.pedidos.length, 2);
  t.pasar(10_000);
  await camaras.servir('paseo-maritimo', null);
  assert.equal(falso.pedidos.length, 2, 'tras un fallo no se insiste hasta pasada la pausa');
  t.pasar(25_000);
  await camaras.servir('paseo-maritimo', null);
  assert.equal(falso.pedidos.length, 3, 'pasada la pausa, se vuelve a probar');
  t.pasar(600_000);
  const sinSenal = await camaras.servir('paseo-maritimo', null);
  assert.equal(sinSenal.status, 503);
  assert.equal(sinSenal.headers.get('cache-control'), 'no-store');
  assert.equal(avisos.length, 1, 'el fallo se apunta una vez, no en cada intento');
  for (const aviso of avisos) assert.doesNotMatch(aviso, /secreta|quien|camaras\.prueba/, 'el registro no lleva la dirección ni la clave');
  cae = false;
  t.pasar(31_000);
  assert.equal((await camaras.servir('paseo-maritimo', null)).status, 200, 'y vuelve sola');
});

test('lo que no es una imagen, o es demasiado grande, no se sirve', async () => {
  const html = servidorFalso(() => new Response('<html>login</html>', { headers: { 'Content-Type': 'text/html' } }));
  assert.equal((await crearCamaras({ base: BASE, traer: html.traer, avisar: silencio }).servir('cala-marques', null)).status, 503);
  const enorme = new Uint8Array(4 * 1024 * 1024);
  enorme.set([0xff, 0xd8, 0xff]);
  const grande = servidorFalso(() => new Response(enorme, { headers: { 'Content-Type': 'image/jpeg' } }));
  assert.equal((await crearCamaras({ base: BASE, traer: grande.traer, avisar: silencio }).servir('cala-marques', null)).status, 503);
});

test('al Ayuntamiento se le pide con tiempo límite y sin seguir redirecciones', async () => {
  const falso = servidorFalso((url, opciones) => {
    assert.ok(opciones?.signal instanceof AbortSignal, 'con tiempo límite');
    assert.equal(opciones?.redirect, 'error');
    return new Response(JPEG, { headers: { 'Content-Type': 'image/jpeg' } });
  });
  assert.equal((await crearCamaras({ base: BASE, traer: falso.traer, avisar: silencio }).servir('calle-mayor', null)).status, 200);
});
