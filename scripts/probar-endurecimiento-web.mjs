// Pruebas del endurecimiento de la web (auditoría de seguridad del 18-dic-2026):
// cuerpos con tope, límites por bloque IPv6, cupo común de la IA de los lectores y
// turnos de lectura al gestor. Sin red: todo en memoria.
// Uso: node --test scripts/probar-endurecimiento-web.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

/** Carga un módulo TypeScript del proyecto, recién compilado (cada prueba con su estado). */
async function cargar(exportes, desde, nombre) {
  const salida = new URL(`../node_modules/.cache/probar-endurecimiento/${nombre}.mjs`, import.meta.url);
  await build({
    stdin: { contents: `export { ${exportes} } from '${desde}';`, resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
    outfile: salida.pathname,
    bundle: true,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}-${Math.random()}`);
}

const peticion = (cuerpo, cabeceras = {}) => new Request('https://www.actualidadalmanzora.es/api/x', { method: 'POST', body: cuerpo, headers: cabeceras });

/** Un cuerpo que llega a trozos y sin Content-Length, como el de quien no lo declara. */
function aTrozos(trozos) {
  const flujo = new ReadableStream({
    start(c) {
      for (const t of trozos) c.enqueue(new TextEncoder().encode(t));
      c.close();
    },
  });
  return new Request('https://www.actualidadalmanzora.es/api/x', { method: 'POST', body: flujo, duplex: 'half' });
}

test('un cuerpo dentro del tope se lee entero, con sus tildes', async () => {
  const { leerCuerpo, leerJSON } = await cargar('leerCuerpo, leerJSON', './src/lib/cuerpo', 'cuerpo1');
  assert.equal(await leerCuerpo(peticion('{"a":"Albox, Huércal-Overa"}'), 100), '{"a":"Albox, Huércal-Overa"}');
  assert.deepEqual(await leerJSON(peticion('{"n":1}'), 100), { n: 1 });
  assert.equal(await leerCuerpo(new Request('https://x.invalid/', { method: 'POST' }), 100), '');
});

test('lo que declara pasarse del tope se rechaza sin leerlo', async () => {
  const { leerCuerpo, CuerpoDemasiadoGrande } = await cargar('leerCuerpo, CuerpoDemasiadoGrande', './src/lib/cuerpo', 'cuerpo2');
  await assert.rejects(leerCuerpo(peticion('x'.repeat(10), { 'content-length': '5000' }), 100), CuerpoDemasiadoGrande);
});

test('lo que llega sin declarar su tamaño se corta en cuanto se pasa', async () => {
  const { leerCuerpo, CuerpoDemasiadoGrande } = await cargar('leerCuerpo, CuerpoDemasiadoGrande', './src/lib/cuerpo', 'cuerpo3');
  await assert.rejects(leerCuerpo(aTrozos(['a'.repeat(60), 'b'.repeat(60)]), 100), CuerpoDemasiadoGrande);
  assert.equal(await leerCuerpo(aTrozos(['a'.repeat(50), 'b'.repeat(50)]), 100), 'a'.repeat(50) + 'b'.repeat(50));
});

test('la respuesta a un cuerpo demasiado grande es un 413 sin caché', async () => {
  const { respuestaDemasiadoGrande } = await cargar('respuestaDemasiadoGrande', './src/lib/cuerpo', 'cuerpo4');
  const r = respuestaDemasiadoGrande();
  assert.equal(r.status, 413);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('IPv6 se cuenta por su bloque /64; IPv4 y lo desconocido, tal cual', async () => {
  const { grupoDeOrigen } = await cargar('grupoDeOrigen', './src/lib/limitador', 'limitador1');
  assert.equal(grupoDeOrigen('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2::/64');
  assert.equal(grupoDeOrigen('2001:db8:1:2::9'), '2001:db8:1:2::/64');
  assert.equal(grupoDeOrigen('2001:0db8:0001:0000::1'), '2001:db8:1:0::/64');
  assert.equal(grupoDeOrigen('2a02:9130:8001:1234:abcd::1%eth0'), '2a02:9130:8001:1234::/64');
  assert.equal(grupoDeOrigen('::ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(grupoDeOrigen('1.2.3.4'), '1.2.3.4');
  assert.equal(grupoDeOrigen('desconocido'), 'desconocido');
});

test('cambiar de dirección dentro del mismo /64 no da cupo nuevo', async () => {
  const { consumir } = await cargar('consumir', './src/lib/limitador', 'limitador2');
  const limite = { maximo: 2, ventanaS: 60 };
  assert.equal(consumir('x:2001:db8:1:2::1', limite).permitido, true);
  assert.equal(consumir('x:2001:db8:1:2::2', limite).permitido, true);
  assert.equal(consumir('x:2001:db8:1:2::3', limite).permitido, false);
  assert.equal(consumir('x:2001:db8:1:3::3', limite).permitido, true, 'otro bloque es otro lector');
});

test('una avalancha de orígenes no borra los límites de los que ya estaban', async () => {
  const { consumir } = await cargar('consumir', './src/lib/limitador', 'limitador3');
  const limite = { maximo: 1, ventanaS: 600 };
  assert.equal(consumir('x:198.51.100.7', limite).permitido, true);
  for (let i = 0; i < 9_000; i++) consumir(`y:10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`, limite);
  assert.equal(consumir('x:198.51.100.7', limite).permitido, false, 'el abusón sigue frenado tras 9.000 orígenes');
});

test('el cupo de lectores corta por minuto y por día, y el minuto se renueva', async () => {
  const { reservarCupoDeLectores } = await cargar('reservarCupoDeLectores', './src/lib/asistente/openrouter', 'cupo1');
  const cupo = { porMinuto: 2, porDia: 3 };
  const t = Date.UTC(2026, 11, 18, 12, 0, 0);
  assert.equal(reservarCupoDeLectores(t, cupo), true);
  assert.equal(reservarCupoDeLectores(t + 1, cupo), true);
  assert.equal(reservarCupoDeLectores(t + 2, cupo), false, 'tope del minuto');
  assert.equal(reservarCupoDeLectores(t + 61_000, cupo), true, 'minuto nuevo');
  assert.equal(reservarCupoDeLectores(t + 122_000, cupo), false, 'tope del día');
  assert.equal(reservarCupoDeLectores(t + 24 * 3600_000, cupo), true, 'día nuevo en Madrid');
});

test('sin cupo no se llama al modelo', async () => {
  const { preguntarParaLector, CupoAgotadoError, CUPO_LECTORES } = await cargar(
    'preguntarParaLector, CupoAgotadoError, CUPO_LECTORES',
    './src/lib/asistente/openrouter',
    'cupo2'
  );
  const antes = process.env.OPENROUTER_API_KEY;
  const llamadas = [];
  const fetchAntes = globalThis.fetch;
  globalThis.fetch = async (...a) => {
    llamadas.push(a);
    throw new Error('no debería llamar');
  };
  delete process.env.OPENROUTER_API_KEY;
  try {
    // Gastar el minuto: sin clave cada llamada falla, pero ya ha reservado su turno.
    for (let i = 0; i < CUPO_LECTORES.porMinuto; i++) {
      await preguntarParaLector({ sistema: 's', usuario: 'u' }).catch(() => {});
    }
    await assert.rejects(preguntarParaLector({ sistema: 's', usuario: 'u' }), CupoAgotadoError);
    assert.equal(llamadas.length, 0);
  } finally {
    globalThis.fetch = fetchAntes;
    if (antes !== undefined) process.env.OPENROUTER_API_KEY = antes;
  }
});

test('al gestor no van más de 16 lecturas a la vez; las demás esperan y la cola tiene tope', async () => {
  const { turnoDeLectura, GestorSaturado, LECTURAS_A_LA_VEZ, LECTURAS_EN_ESPERA } = await cargar(
    'turnoDeLectura, GestorSaturado, LECTURAS_A_LA_VEZ, LECTURAS_EN_ESPERA',
    './src/lib/wordpress/cliente',
    'turnos1'
  );
  const dentro = [];
  for (let i = 0; i < LECTURAS_A_LA_VEZ; i++) dentro.push(await turnoDeLectura());
  let entro = false;
  const esperando = turnoDeLectura().then((soltar) => {
    entro = true;
    return soltar;
  });
  const cola = Array.from({ length: LECTURAS_EN_ESPERA - 1 }, () => turnoDeLectura());
  await assert.rejects(turnoDeLectura(), GestorSaturado);
  await new Promise((r) => setImmediate(r));
  assert.equal(entro, false, 'con los 16 ocupados, espera');
  dentro[0]();
  dentro[0](); // soltar dos veces no regala sitio
  const soltar = await esperando;
  assert.equal(entro, true);
  // Vaciar: cada uno que entra suelta enseguida.
  soltar();
  for (const s of dentro.slice(1)) s();
  for (const p of cola) (await p)();
  // Todo libre otra vez: caben 16 sin esperar.
  const otra = [];
  for (let i = 0; i < LECTURAS_A_LA_VEZ; i++) otra.push(await turnoDeLectura());
  otra.forEach((s) => s());
});
