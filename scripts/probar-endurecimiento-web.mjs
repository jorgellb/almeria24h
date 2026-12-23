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
  const { preguntarAlRedactor } = await cargar('preguntarAlRedactor', './src/lib/asistente/redactor', 'cupo2');
  const { CUPO_LECTORES } = await cargar('CUPO_LECTORES', './src/lib/asistente/openrouter', 'cupo3');
  const antes = process.env.OPENROUTER_API_KEY;
  const antesHaiku = process.env.ANTHROPIC_API_KEY;
  const llamadas = [];
  const fetchAntes = globalThis.fetch;
  globalThis.fetch = async (...a) => {
    llamadas.push(a);
    throw new Error('no debería llamar');
  };
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    // Gastar el minuto: sin clave cada llamada falla, pero ya ha reservado su turno.
    for (let i = 0; i < CUPO_LECTORES.porMinuto; i++) {
      await assert.rejects(preguntarAlRedactor({ sistema: 's', usuario: 'u' }, `203.0.113.${i}`), { name: 'SinClaveError' });
    }
    await assert.rejects(preguntarAlRedactor({ sistema: 's', usuario: 'u' }, '198.51.100.9'), { name: 'CupoAgotadoError' });
    assert.equal(llamadas.length, 0);
  } finally {
    globalThis.fetch = fetchAntes;
    if (antes !== undefined) process.env.OPENROUTER_API_KEY = antes;
    if (antesHaiku !== undefined) process.env.ANTHROPIC_API_KEY = antesHaiku;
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

test('la memoria de respuestas guarda lo más usado: una clave que se sigue pidiendo no sale al llenarse', async () => {
  const { recordar } = await cargar('recordar', './src/lib/wordpress/cliente', 'recordar-lru');
  let cargas = 0;
  const portada = () => recordar('portada', 60, async () => ++cargas);
  assert.equal(await portada(), 1);
  // Un rastreador abre 300 noticias distintas; entre una y otra, alguien vuelve a la portada.
  for (let i = 0; i < 300; i++) {
    await recordar('noticia-' + i, 60, async () => i);
    if (i % 50 === 0) await portada();
  }
  assert.equal(await portada(), 1, 'la portada sigue en memoria: no se vuelve a pedir al gestor');
  assert.equal(cargas, 1);
});

test('mientras se recarga una lista caducada, todos los lectores reciben la copia anterior, no solo el primero', { timeout: 3000 }, async () => {
  const { recordar } = await cargar('recordar', './src/lib/wordpress/cliente', 'recordar-respaldo');
  assert.equal(await recordar('lista', 30, async () => 'buena', 3600), 'buena');
  const real = Date.now;
  Date.now = () => real() + 31_000;
  try {
    let fallar;
    const recarga = () => new Promise((_, f) => { fallar = f; });
    assert.equal(await recordar('lista', 30, recarga, 3600), 'buena', 'el primero, la anterior');
    assert.equal(await recordar('lista', 30, recarga, 3600), 'buena', 'el segundo también, sin esperar a la recarga');
    fallar(new Error('gestor caído'));
    await new Promise((r) => setImmediate(r));
    assert.equal(await recordar('lista', 30, recarga, 3600), 'buena', 'y tras el fallo, la anterior sigue');
  } finally {
    Date.now = real;
  }
});

/** Un WordPress de mentira para `coleccion`: `estado.modo` decide si contesta, falla o ha retirado la noticia. */
async function conGestorDeMentira(etiqueta, prueba) {
  const antes = { url: process.env.WORDPRESS_URL, fetch: globalThis.fetch, ahora: Date.now, aviso: console.warn };
  const estado = { modo: 'bien', titulo: 'Primera', lecturas: 0, adelanto: 0 };
  process.env.WORDPRESS_URL = 'http://127.0.0.1:9';
  console.warn = () => {};
  Date.now = () => antes.ahora() + estado.adelanto * 1000;
  globalThis.fetch = async () => {
    estado.lecturas++;
    if (estado.modo === 'caido') throw new TypeError('fetch failed');
    if (estado.modo === '502') return new Response('', { status: 502 });
    return Response.json(estado.modo === 'retirada' ? [] : [{ titulo: estado.titulo }]);
  };
  try {
    const { coleccion } = await cargar('coleccion', './src/lib/wordpress/cliente', etiqueta);
    const leer = (params) => coleccion('posts', params, 1, (f) => f.titulo);
    await prueba(estado, leer);
  } finally {
    Date.now = antes.ahora;
    globalThis.fetch = antes.fetch;
    console.warn = antes.aviso;
    if (antes.url === undefined) delete process.env.WORDPRESS_URL;
    else process.env.WORDPRESS_URL = antes.url;
  }
}

test('si el gestor se cae, una noticia ya leída se sigue sirviendo una hora, y ni un minuto más', async () => {
  await conGestorDeMentira('copia-caida', async (estado, leer) => {
    const noticia = () => leer({ slug: 'ensayo' });
    assert.deepEqual(await noticia(), ['Primera']);
    estado.modo = 'caido';
    estado.adelanto = 600;
    assert.deepEqual(await Promise.all([noticia(), noticia()]), [['Primera'], ['Primera']], 'los dos lectores, la copia');
    const lecturas = estado.lecturas;
    assert.deepEqual(await noticia(), ['Primera']);
    assert.equal(estado.lecturas, lecturas, 'recién fallado no se insiste en cada visita');
    estado.modo = '502';
    estado.adelanto = 3500;
    assert.deepEqual(await noticia(), ['Primera'], 'un 502 cuenta como caída');
    await new Promise((r) => setTimeout(r, 5));
    estado.adelanto = 3700;
    await assert.rejects(noticia(), /HTTP 502/, 'los fallos no alargan la hora de la copia');
  });
});

test('con el gestor en marcha la copia no se usa: la corrección y la retirada se ven al caducar los 30 s', async () => {
  await conGestorDeMentira('copia-al-dia', async (estado, leer) => {
    const noticia = () => leer({ slug: 'ensayo' });
    assert.deepEqual(await noticia(), ['Primera']);
    estado.titulo = 'Corregida';
    estado.adelanto = 31;
    assert.deepEqual(await noticia(), ['Corregida'], 'la primera visita ya trae la corrección');
    estado.modo = 'retirada';
    estado.adelanto = 62;
    assert.deepEqual(await noticia(), []);
    estado.modo = 'caido';
    estado.adelanto = 93;
    await assert.rejects(noticia(), /fetch failed/, 'una noticia retirada no resucita con la caída');
  });
});

test('sin copia, una caída del gestor sale como GestorCaido (503); un 4xx suyo, no', async () => {
  const antes = { url: process.env.WORDPRESS_URL, fetch: globalThis.fetch };
  process.env.WORDPRESS_URL = 'http://127.0.0.1:9';
  try {
    const { leerWP, GestorCaido } = await cargar('leerWP, GestorCaido', './src/lib/wordpress/cliente', 'gestor-caido');
    const con = (respuesta) => { globalThis.fetch = respuesta; return leerWP('wp/v2/posts'); };
    await assert.rejects(con(async () => { throw new TypeError('fetch failed'); }), GestorCaido);
    await assert.rejects(con(async () => { throw new DOMException('tarde', 'TimeoutError'); }), GestorCaido);
    await assert.rejects(con(async () => new Response('', { status: 502 })), GestorCaido);
    await assert.rejects(con(async () => new Response('<html>mantenimiento')), GestorCaido);
    await assert.rejects(con(async () => new Response('', { status: 400 })), (e) => !(e instanceof GestorCaido));
  } finally {
    globalThis.fetch = antes.fetch;
    if (antes.url === undefined) delete process.env.WORDPRESS_URL;
    else process.env.WORDPRESS_URL = antes.url;
  }
});

test('al volver el gestor, la copia deja paso a lo nuevo; las búsquedas no guardan copia', async () => {
  await conGestorDeMentira('copia-vuelta', async (estado, leer) => {
    const noticia = () => leer({ slug: 'ensayo' });
    await noticia();
    await leer({ search: 'mojacar' });
    estado.modo = 'caido';
    estado.adelanto = 60;
    assert.deepEqual(await noticia(), ['Primera']);
    await assert.rejects(leer({ search: 'mojacar' }), /fetch failed/);
    estado.modo = 'bien';
    estado.titulo = 'Tras la caída';
    estado.adelanto = 80;
    await noticia(); // Sale la copia y la nueva se pide por detrás.
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(await noticia(), ['Tras la caída']);
  });
});

test('quien espera turno para leer del gestor se rinde a tiempo (503) y deja la cola como estaba', { timeout: 3000 }, async () => {
  const { turnoDeLectura, GestorSaturado, LECTURAS_A_LA_VEZ } = await cargar(
    'turnoDeLectura, GestorSaturado, LECTURAS_A_LA_VEZ',
    './src/lib/wordpress/cliente',
    'turnos-espera'
  );
  const dentro = [];
  for (let i = 0; i < LECTURAS_A_LA_VEZ; i++) dentro.push(await turnoDeLectura());
  const antes = Date.now();
  await assert.rejects(turnoDeLectura(40), GestorSaturado);
  assert.ok(Date.now() - antes < 1000, 'no se queda esperando más de la cuenta');
  // El que se rindió ya no está en la cola: al soltar uno, entra otro sin esperar.
  dentro[0]();
  const otro = await Promise.race([turnoDeLectura(40), new Promise((r) => setTimeout(() => r(null), 20))]);
  assert.ok(otro, 'el sitio liberado no se le dio a quien ya se había ido');
  otro();
  for (const s of dentro.slice(1)) s();
});

test('una página pintada sin datos del gestor no se guarda en Cloudflare; con datos, un minuto', async () => {
  const { cacheDePagina } = await cargar('cacheDePagina', './src/lib/cachePaginas', 'cache-paginas');
  assert.equal(cacheDePagina(false), 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  assert.equal(cacheDePagina(true), 'no-store');
});

/** Una respuesta que apunta si su cuerpo se leyó entero o se canceló (si no, Node retiene la conexión). */
function respuestaVigilada(status) {
  const vigia = { soltada: false };
  const cuerpo = new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode('{"error":"x"}')); },
    pull(c) { c.close(); vigia.soltada = true; },
    cancel() { vigia.soltada = true; },
  });
  return { vigia, respuesta: new Response(cuerpo, { status, headers: { 'content-type': 'application/json' } }) };
}

test('si el gestor responde con error, su respuesta se suelta (no queda la conexión retenida)', async () => {
  const antes = { url: process.env.WORDPRESS_URL, fetch: globalThis.fetch };
  process.env.WORDPRESS_URL = 'http://127.0.0.1:9';
  const { vigia, respuesta } = respuestaVigilada(502);
  globalThis.fetch = async () => respuesta;
  try {
    const { leerWP } = await cargar('leerWP', './src/lib/wordpress/cliente', 'leer-wp-error');
    await assert.rejects(leerWP('wp/v2/posts'), /HTTP 502/);
    assert.equal(vigia.soltada, true);
  } finally {
    globalThis.fetch = antes.fetch;
    if (antes.url === undefined) delete process.env.WORDPRESS_URL; else process.env.WORDPRESS_URL = antes.url;
  }
});

test('la respuesta del gestor a un lote de estadísticas se suelta, vaya bien o mal', async () => {
  const antes = { url: process.env.WORDPRESS_URL, portal: process.env.WORDPRESS_PORTAL, clave: process.env.ALMANZORA_CLAVE, fetch: globalThis.fetch };
  process.env.WORDPRESS_URL = 'http://127.0.0.1:9';
  const vigias = [];
  globalThis.fetch = async () => {
    const { vigia, respuesta } = respuestaVigilada(vigias.length === 0 ? 200 : 503);
    vigias.push(vigia);
    return respuesta;
  };
  const avisos = console.warn;
  console.warn = () => {};
  try {
    const { encolarSuceso, LOTE_MAXIMO } = await cargar('encolarSuceso, LOTE_MAXIMO', './src/lib/wordpress/estadisticas', 'estadisticas-soltar');
    for (let i = 0; i < LOTE_MAXIMO; i++) encolarSuceso({ tipo: 'vista', ruta: '/' + i });
    const hasta = Date.now() + 2000;
    while (vigias.length < 1 && Date.now() < hasta) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(vigias.length, 1, 'salió un lote');
    assert.equal(vigias[0].soltada, true, 'la respuesta buena también se suelta');
  } finally {
    console.warn = avisos;
    globalThis.fetch = antes.fetch;
    for (const [k, v] of [['WORDPRESS_URL', antes.url], ['WORDPRESS_PORTAL', antes.portal], ['ALMANZORA_CLAVE', antes.clave]]) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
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

test('la clave del gestor: solo la suya (sin ella no abre nada, tampoco la de la web) y nunca una corta', async () => {
  const { claveDeAstroValida } = await cargar('claveDeAstroValida', './src/lib/wordpress/gestor', 'gestor1');
  const antes = { c: process.env.ALMANZORA_CLAVE, g: process.env.ALMANZORA_CLAVE_GESTOR };
  const vieja = 'v'.repeat(64);
  const nueva = 'n'.repeat(64);
  try {
    process.env.ALMANZORA_CLAVE = vieja;
    delete process.env.ALMANZORA_CLAVE_GESTOR;
    // Desde el 20-dic ya no hay respaldo: la propia está puesta en producción.
    assert.equal(claveDeAstroValida(vieja), false, 'sin la suya, la de la web hacia el gestor no abre');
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
