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
  const falso = servidorFalso((_url, opciones) => {
    assert.ok(opciones?.signal instanceof AbortSignal, 'con tiempo límite');
    assert.equal(opciones?.redirect, 'error');
    return new Response(JPEG, { headers: { 'Content-Type': 'image/jpeg' } });
  });
  assert.equal((await crearCamaras({ base: BASE, traer: falso.traer, avisar: silencio }).servir('calle-mayor', null)).status, 200);
});

test('en la vista grande (vivo) la imagen se renueva cada segundo; para las tarjetas sigue valiendo diez', async () => {
  const falso = servidorFalso();
  const r = reloj();
  const camaras = crearCamaras({ base: BASE, traer: falso.traer, ahora: r.ahora, avisar: silencio });
  const vivo = await camaras.servir('cala-marques', '960', true);
  assert.equal(vivo.status, 200);
  assert.equal(vivo.headers.get('cache-control'), 'public, max-age=1', 'el navegador no se la guarda más de un segundo');
  assert.equal(falso.pedidos.length, 1);
  r.pasar(600);
  await camaras.servir('cala-marques', '960', true);
  assert.equal(falso.pedidos.length, 1, 'dentro del segundo, la misma imagen');
  r.pasar(500);
  await camaras.servir('cala-marques', '960', true);
  assert.equal(falso.pedidos.length, 2, 'pasado el segundo, una nueva');
  r.pasar(5_000);
  const tarjeta = await camaras.servir('cala-marques', '480');
  assert.equal(falso.pedidos.length, 2, 'a la tarjeta le vale la de hace cinco segundos');
  assert.equal(tarjeta.headers.get('cache-control'), 'public, max-age=5');
  await camaras.servir('el-playazo', '480', false);
  r.pasar(2_000);
  await camaras.servir('el-playazo', '480', false);
  assert.equal(falso.pedidos.length, 3, 'sin vivo, otra cámara sigue en diez segundos');
});

test('quien mira en vivo y pide cada segundo recibe una imagen nueva cada vez, aunque el Ayuntamiento tarde en darla', async () => {
  const r = reloj();
  // Su servidor tarda 300 ms en contestar.
  const falso = servidorFalso(() => {
    r.pasar(300);
    return new Response(JPEG, { headers: { 'Content-Type': 'image/jpeg' } });
  });
  const camaras = crearCamaras({ base: BASE, traer: falso.traer, ahora: r.ahora, avisar: silencio });
  const inicio = r.ahora();
  for (let i = 0; i < 4; i++) {
    r.pasar(inicio + i * 1_000 - r.ahora());
    await camaras.servir('cala-marques', '960', true);
  }
  assert.equal(falso.pedidos.length, 4, 'una por segundo, ni la mitad ni el doble');
  // Y aunque lo pidan muchos a la vez y a destiempo, no más de una cada 900 ms.
  const otro = servidorFalso();
  const r2 = reloj();
  const muchos = crearCamaras({ base: BASE, traer: otro.traer, ahora: r2.ahora, avisar: silencio });
  for (let t = 0; t < 9_000; t += 100) {
    await muchos.servir('el-playazo', '960', true);
    r2.pasar(100);
  }
  assert.ok(otro.pedidos.length <= 10, `${otro.pedidos.length} en 9 s`);
});

test('aunque pidan las ocho cámaras en vivo a la vez, al Ayuntamiento no le llegan más de dos por segundo', async () => {
  const falso = servidorFalso();
  const r = reloj();
  const camaras = crearCamaras({ base: BASE, traer: falso.traer, ahora: r.ahora, avisar: silencio });
  const ids = ['plaza-mayor', 'calle-mayor', 'cala-marques', 'el-playazo', 'puerto-rey', 'las-marinas', 'laguna-puerto-rey', 'paseo-maritimo'];
  // La primera imagen de cada una no espera: no hay otra que dar.
  for (const id of ids) assert.equal((await camaras.servir(id, '960', true)).status, 200);
  assert.equal(falso.pedidos.length, 8);
  for (let t = 0; t < 5_000; t += 100) {
    r.pasar(100);
    for (const id of ids) assert.equal((await camaras.servir(id, '960', true)).status, 200, 'por encima del tope, la última imagen');
  }
  const enVivo = falso.pedidos.length - 8;
  assert.ok(enVivo <= 10, `${enVivo} peticiones en vivo en 5 s`);
  assert.ok(enVivo >= 8, `el tope se usa entero (${enVivo})`);
});
