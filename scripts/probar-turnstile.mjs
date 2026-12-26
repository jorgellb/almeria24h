// Pruebas de la comprobación anti-robots de los formularios (src/lib/turnstile.ts):
// cuándo se deja pasar una petición y cuándo no, sin salir a Cloudflare.
// Uso: node --test scripts/probar-turnstile.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comprobarFicha, leerDominios, SITEVERIFY } from '../src/lib/turnstile.ts';

const FICHA = 'ficha-de-prueba';

/** Un siteverify falso que contesta lo que se le diga y apunta lo que recibe. */
function cloudflare(respuesta, { estado = 200, texto } = {}) {
  const pedidas = [];
  const pedir = async (url, opciones) => {
    pedidas.push({ url, opciones, datos: new URLSearchParams(opciones.body) });
    return new Response(texto ?? JSON.stringify(respuesta), { status: estado });
  };
  return { pedir, pedidas };
}

const ajustes = (pedir, cambios = {}) => ({
  secreto: 'secreto-de-prueba',
  dominios: new Set(['www.actualidadalmanzora.es']),
  pedir,
  ...cambios,
});

const buena = { success: true, action: 'contacto', hostname: 'www.actualidadalmanzora.es' };

test('una ficha buena, de su formulario y de la web, pasa', async () => {
  const { pedir, pedidas } = cloudflare(buena);
  assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(pedir)), true);
  assert.equal(pedidas.length, 1);
  const [{ url, opciones, datos }] = pedidas;
  assert.equal(url, SITEVERIFY);
  assert.equal(opciones.method, 'POST');
  assert.ok(opciones.signal, 'sin tiempo máximo, un Cloudflare colgado colgaría el formulario');
  assert.deepEqual(Object.fromEntries(datos), { secret: 'secreto-de-prueba', response: FICHA, remoteip: '203.0.113.9' });
});

test('la IP solo se manda cuando se sabe', async () => {
  const { pedir, pedidas } = cloudflare(buena);
  assert.equal(await comprobarFicha(FICHA, 'contacto', 'desconocido', ajustes(pedir)), true);
  assert.equal(pedidas[0].datos.has('remoteip'), false);
});

test('sin ficha, o con algo que no lo es, no se pregunta a Cloudflare y no pasa', async () => {
  for (const ficha of [undefined, null, '', 42, { a: 1 }, 'x'.repeat(2049)]) {
    const { pedir, pedidas } = cloudflare(buena);
    assert.equal(await comprobarFicha(ficha, 'contacto', '203.0.113.9', ajustes(pedir)), false, String(ficha).slice(0, 20));
    assert.equal(pedidas.length, 0);
  }
});

test('lo que Cloudflare no da por bueno no pasa', async () => {
  const casos = [
    { ...buena, success: false, 'error-codes': ['timeout-or-duplicate'] },
    { ...buena, action: 'asistente' }, // una ficha sacada en otro formulario
    { ...buena, hostname: 'otra-web.example' }, // una ficha sacada en otra web
    { ...buena, hostname: 'localhost' },
    {},
  ];
  for (const respuesta of casos) {
    const { pedir } = cloudflare(respuesta);
    assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(pedir)), false, JSON.stringify(respuesta));
  }
});

test('si no se puede preguntar a Cloudflare, no pasa', async () => {
  const caida = async () => {
    throw new TypeError('fetch failed');
  };
  assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(caida)), false);
  assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(cloudflare(buena, { estado: 500 }).pedir)), false);
  assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(cloudflare(null, { texto: '<html>' }).pedir)), false);
});

test('con la clave puesta pero sin decir qué web es la nuestra, no pasa nada', async () => {
  const { pedir, pedidas } = cloudflare(buena);
  assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(pedir, { dominios: new Set() })), false);
  assert.equal(pedidas.length, 0);
});

test('sin clave de Turnstile (en local) no se comprueba nada', async () => {
  const { pedir, pedidas } = cloudflare(buena);
  assert.equal(await comprobarFicha(undefined, 'contacto', '203.0.113.9', ajustes(pedir, { secreto: undefined })), true);
  assert.equal(await comprobarFicha(undefined, 'contacto', '203.0.113.9', ajustes(pedir, { secreto: '' })), true);
  // En producción, sin secreto no pasa nada: una variable que se cae no abre los formularios.
  assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(pedir, { secreto: undefined, produccion: true })), false);
  assert.equal(await comprobarFicha(undefined, 'contacto', '203.0.113.9', ajustes(pedir, { secreto: '', produccion: true })), false);
  assert.equal(pedidas.length, 0);
});

test('la lista de webs admitidas se lee con espacios y comas de sobra', () => {
  assert.deepEqual([...leerDominios(' www.actualidadalmanzora.es, ,otra.example ,')], ['www.actualidadalmanzora.es', 'otra.example']);
  assert.deepEqual([...leerDominios(undefined)], []);
});

/* Sin dejar rastro, un control que frenara a lectores de verdad no se vería en ningún sitio (26-dic). */
test('cada rechazo queda en el registro con su motivo y sin datos del lector', async (t) => {
  const avisos = t.mock.method(console, 'warn', () => {});
  const IP = '203.0.113.9';
  const casos = [
    [undefined, buena, 'sin ficha'],
    ['x'.repeat(2049), buena, 'ficha demasiado larga'],
    [FICHA, { success: false, 'error-codes': ['timeout-or-duplicate'] }, 'Cloudflare no la da por buena (timeout-or-duplicate)'],
    [FICHA, { success: false, 'error-codes': ['invalid-input-response', 'mal\ncódigo'] }, 'Cloudflare no la da por buena (invalid-input-response)'],
    [FICHA, {}, 'Cloudflare no la da por buena'],
    [FICHA, { ...buena, action: 'asistente' }, 'ficha de otro formulario'],
    [FICHA, { ...buena, hostname: 'otra-web.example' }, 'ficha sacada en otra web'],
  ];
  for (const [ficha, respuesta, motivo] of casos) {
    avisos.mock.resetCalls();
    assert.equal(await comprobarFicha(ficha, 'contacto', IP, ajustes(cloudflare(respuesta).pedir)), false);
    assert.deepEqual(avisos.mock.calls.map((c) => c.arguments), [[`[turnstile] rechazo en contacto: ${motivo}`]]);
  }
});

test('lo que pasa no se apunta', async (t) => {
  const avisos = t.mock.method(console, 'warn', () => {});
  assert.equal(await comprobarFicha(FICHA, 'contacto', '203.0.113.9', ajustes(cloudflare(buena).pedir)), true);
  assert.equal(avisos.mock.callCount(), 0);
});
