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

test('prefijos IPv6 de 48 y 56 bits', async () => {
  const { prefijoDeOrigen } = await cargar('prefijoDeOrigen', './src/lib/limitador', 'limitador4');
  assert.equal(prefijoDeOrigen('2a02:9130:8001:12ab:abcd::1', 56), '2a02:9130:8001:1200::/56');
  assert.equal(prefijoDeOrigen('2a02:9130:8001:12ab:abcd::1', 48), '2a02:9130:8001::/48');
  assert.equal(prefijoDeOrigen('2001:db8::1', 48), '2001:db8:0::/48');
  assert.equal(prefijoDeOrigen('203.0.113.4', 48), '203.0.113.4');
});

test('la radio: cupo por IPv4, por /56 y /48 en IPv6, y total', async () => {
  const { entraOyente } = await cargar('entraOyente', './src/lib/oyentes', 'oyentes1');
  const casa = Array.from({ length: 10 }, () => entraOyente('198.51.100.20'));
  assert.ok(casa.every(Boolean));
  assert.equal(entraOyente('198.51.100.20'), null, 'una IPv4, diez a la vez');
  casa[0]();
  casa[0](); // salir dos veces no regala sitio
  assert.ok(entraOyente('198.51.100.20'), 'al irse uno entra otro');
  assert.equal(entraOyente('198.51.100.20'), null);

  // Un /56 no pasa de 10 aunque cambie de /64 en cada conexión.
  const red = Array.from({ length: 10 }, (_, i) => entraOyente(`2001:db8:aa:${i}::1`));
  assert.ok(red.every(Boolean));
  assert.equal(entraOyente('2001:db8:aa:42::1'), null);
  // Un /48 no pasa de 30 aunque reparta entre muchos /56.
  let dentro = 10;
  for (let b = 1; b < 10; b++) for (let i = 0; i < 10; i++) if (entraOyente(`2001:db8:aa:${(b << 8) | i}::1`)) dentro++;
  assert.equal(dentro, 30);
});

test('la radio: el total se respeta y se libera al salir', async () => {
  const { entraOyente } = await cargar('entraOyente', './src/lib/oyentes', 'oyentes2');
  const salidas = [];
  for (let i = 0; i < 2000 && salidas.length < 600; i++) {
    const s = entraOyente(`10.${(i >> 8) & 255}.${i & 255}.1`);
    if (s) salidas.push(s);
  }
  assert.equal(salidas.length, 600);
  assert.equal(entraOyente('192.0.2.200'), null, 'llena');
  salidas.pop()();
  assert.ok(entraOyente('192.0.2.200'));
});

test('los sucesos de publicidad llevan la huella del lector y topes por suceso', async () => {
  const { prepararSuceso } = await cargar('prepararSuceso', './src/lib/stats/preparar', 'preparar1');
  const cabeceras = new Headers({ 'user-agent': 'Mozilla/5.0 prueba', 'cf-connecting-ip': '203.0.113.5' });
  const datos = { t: 'anuncios', s: 'sesion-prueba-1', r: '/', a: [{ slot: 'izq-1', pieza: 'pieza1prueba', impresiones: 20, clics: 20, vistasEmpresa: 5 }] };
  const suceso = prepararSuceso(datos, cabeceras, 'www.actualidadalmanzora.es');
  assert.ok(suceso, 'el suceso se acepta');
  assert.match(suceso.huella, /^[a-f0-9]{64}$/);
  assert.equal(suceso.a[0].impresiones, 1, 'una vista por imagen y página');
  assert.equal(suceso.a[0].clics, 3);
  const otro = prepararSuceso({ ...datos, huella: 'f'.repeat(64) }, cabeceras, 'www.actualidadalmanzora.es');
  assert.equal(otro.huella, suceso.huella, 'la huella la pone el servidor, no el navegador');
});

test('la clave del gestor: la propia si está, la de siempre si no, y nunca una corta', async () => {
  const { claveDeAstroValida } = await cargar('claveDeAstroValida', './src/lib/wordpress/gestor', 'gestor1');
  const antes = { c: process.env.ALMANZORA_CLAVE, g: process.env.ALMANZORA_CLAVE_GESTOR };
  const vieja = 'v'.repeat(64);
  const nueva = 'n'.repeat(64);
  try {
    process.env.ALMANZORA_CLAVE = vieja;
    delete process.env.ALMANZORA_CLAVE_GESTOR;
    assert.equal(claveDeAstroValida(vieja), true, 'sin la nueva, vale la de siempre');
    process.env.ALMANZORA_CLAVE_GESTOR = nueva;
    assert.equal(claveDeAstroValida(nueva), true);
    assert.equal(claveDeAstroValida(vieja), false, 'con la nueva puesta, la de la web hacia el gestor ya no abre');
    assert.equal(claveDeAstroValida(null), false);
    process.env.ALMANZORA_CLAVE_GESTOR = 'corta';
    assert.equal(claveDeAstroValida('corta'), false, 'una clave corta no se acepta');
  } finally {
    for (const [nombre, valor] of [['ALMANZORA_CLAVE', antes.c], ['ALMANZORA_CLAVE_GESTOR', antes.g]]) {
      if (valor === undefined) delete process.env[nombre];
      else process.env[nombre] = valor;
    }
  }
});

test('la descarga del podcast solo redirige al gestor (hallazgo 24)', async () => {
  const { destinoDeAudioPropio } = await cargar('destinoDeAudioPropio', './src/lib/podcast/destino.ts', 'destino');
  const gestor = 'https://cms.actualidadalmanzora.es';
  assert.equal(destinoDeAudioPropio('https://cms.actualidadalmanzora.es/podcast-download/8/x.mp3', gestor), true);
  // En las pruebas el gestor va por http y con puerto: vale su origen exacto.
  assert.equal(destinoDeAudioPropio('http://127.0.0.1:8891/podcast-download/8/x.mp3', 'http://127.0.0.1:8891'), true);
  assert.equal(destinoDeAudioPropio('http://127.0.0.1:9999/x.mp3', 'http://127.0.0.1:8891'), false, 'otro puerto');
  assert.equal(destinoDeAudioPropio('https://otro.example/x.mp3', gestor), false, 'otro sitio');
  assert.equal(destinoDeAudioPropio('http://cms.actualidadalmanzora.es/x.mp3', gestor), false, 'sin cifrar');
  assert.equal(destinoDeAudioPropio('javascript:alert(1)', gestor), false);
  assert.equal(destinoDeAudioPropio('no es una dirección', gestor), false);
  // Sin gestor configurado, solo el cms de siempre por https.
  assert.equal(destinoDeAudioPropio('https://cms.actualidadalmanzora.es/x.mp3', undefined), true);
  assert.equal(destinoDeAudioPropio('https://otro.example/x.mp3', undefined), false);
  // Un gestor mal configurado con origen opaco («null») no deja pasar otro origen opaco.
  assert.equal(destinoDeAudioPropio('file:///etc/passwd', 'file:///srv/wordpress'), false);
  assert.equal(destinoDeAudioPropio('data:text/plain,hola', 'data:text/plain,otro'), false);
});
