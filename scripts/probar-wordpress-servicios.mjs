/**
 * Servicios del gestor que Astro usa desde su servidor: el formulario de contacto, la caché
 * del asistente, el podcast del día, los medios y las páginas. Va aparte de
 * probar-wordpress.mjs porque el build se importa una sola vez por proceso, con sus variables.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// De 32 caracteres o más: una clave más corta no se acepta (LARGO_MINIMO_CLAVE, auditoría del 18-dic).
const CLAVE = 'clave-de-prueba-con-32-caracteres-o-mas';
// La del gestor hacia la web: cada sentido tiene la suya, sin respaldo (20-dic).
const CLAVE_GESTOR = 'clave-del-gestor-hacia-la-web-de-32-o-mas';
const carpetaRescate = mkdtempSync(join(tmpdir(), 'probar-contacto-'));
const rescate = () => readFileSync(join(carpetaRescate, 'contactos-sin-guardar.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

const servidores = [];
async function local(atender) {
  const servidor = createServer(atender);
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  servidores.push(servidor);
  return 'http://127.0.0.1:' + servidor.address().port;
}
after(() => {
  rmSync(carpetaRescate, { recursive: true, force: true });
  for (const servidor of servidores) {
    servidor.closeAllConnections?.();
    servidor.close();
  }
});

function leerCuerpo(req) {
  return new Promise((resolver) => {
    let cuerpo = '';
    req.setEncoding('utf8');
    req.on('data', (trozo) => { cuerpo += trozo; });
    req.on('end', () => resolver(cuerpo));
  });
}

/** Una noticia publicada tal como la sirve la API de WordPress. */
const noticia = (slug, texto, extra = {}) => ({
  id: 8, slug, status: 'publish', categories: [], date_gmt: '2025-01-05T12:00:00', modified_gmt: '2025-01-05T12:00:00',
  title: { rendered: 'Mar y sol en Mojácar' }, excerpt: { rendered: '<p>Entradilla de ensayo.</p>' },
  content: { rendered: `<p>${texto}</p>` }, authors: [{ display_name: 'Firma de prueba' }], ...extra,
});

/** Lo que el gestor falso recibe y cómo se comporta en cada prueba. */
const gestor = {
  contactos: [], contacto: 'bien',
  cache: new Map(), guardadas: [], clavesAsistente: [], cacheRota: false,
  textoEnsayo: 'Texto original de la redacción.',
};
/** Episodios del podcast. El 503 es de las 00:30 del 6 de enero en Madrid aunque en UTC sea el día 5. */
const episodio = (id, slug, titulo, fecha) => ({
  id, slug, status: 'publish', date_gmt: fecha, modified_gmt: fecha, title: { rendered: titulo },
  excerpt: { rendered: '' }, meta: { audio_file: `https://example.org/${slug}.mp3`, duration: '10:00' },
});
const episodios = [
  episodio(501, 'agenda-cultural', 'Agenda Cultural', '2025-01-05T08:00:00'),
  episodio(502, 'informativo-05-01-2025', 'Informativo 05/01/2025', '2025-01-05T07:00:00'),
  episodio(503, 'informativo-06-01-2025', 'Informativo 06/01/2025', '2025-01-05T23:30:00'),
];
/** Noticias por slug, además de «ensayo», que cambia con la prueba del asistente. */
const noticias = {
  madrugada: () => noticia('madrugada', 'Publicada de madrugada.', { id: 21, date_gmt: '2025-01-05T23:45:00' }),
  'sin-podcast': () => noticia('sin-podcast', 'Un día sin podcast.', { id: 22, date_gmt: '2025-03-01T10:00:00' }),
};
const parametrosPodcast = [];

/** El modelo falso: cuenta las llamadas y contesta siempre lo mismo. */
const modelo = { llamadas: 0, respuesta: 'Texto explicado.', cuerpos: [] };
const errores = [];
let origen;

before(async () => {
  const wp = await local(async (req, res) => {
    const { pathname, searchParams: q } = new URL(req.url, 'http://localhost');
    res.setHeader('content-type', 'application/json');
    const json = (valor, estado = 200) => { res.writeHead(estado); res.end(JSON.stringify(valor)); };
    if (pathname === '/wp-json/almanzora/v1/contacto' && req.method === 'POST') {
      const cuerpo = await leerCuerpo(req);
      gestor.contactos.push({ clave: req.headers['x-almanzora-clave'], cuerpo });
      if (gestor.contacto === 'roto') return json({ code: 'roto' }, 500);
      if (gestor.contacto === 'lento') return; // no contesta nunca
      return json({ id: 41 }, 201);
    }
    if (pathname === '/wp-json/almanzora/v1/asistente') {
      gestor.clavesAsistente.push(req.headers['x-almanzora-clave']);
      if (req.method === 'POST') {
        const { llave, texto } = JSON.parse(await leerCuerpo(req));
        gestor.cache.set(llave, texto);
        gestor.guardadas.push(llave);
        return json({ guardado: true });
      }
      if (gestor.cacheRota) return json({ code: 'roto' }, 500);
      const texto = gestor.cache.get(q.get('llave'));
      return texto ? json({ texto }) : json({ code: 'no' }, 404);
    }
    if (pathname === '/wp-json/wp/v2/categories') return json([]);
    if (pathname === '/wp-json/wp/v2/posts') {
      if (q.get('slug') === 'ensayo') return json([noticia('ensayo', gestor.textoEnsayo)]);
      if (noticias[q.get('slug')]) return json([noticias[q.get('slug')]()]);
      return json([]);
    }
    if (pathname === '/wp-json/wp/v2/podcast') {
      parametrosPodcast.push(q);
      return json(episodios);
    }
    if (pathname === '/wp-json/almanzora/v1/paginas') {
      return json([{ id: 21873, slug: 'feria-de-vera-2026', modificada: '2026-09-23T10:00:00' },
        { id: 2083, slug: 'aviso-legal', modificada: '2026-01-10T10:00:00' }]);
    }
    if (pathname === '/wp-json/almanzora/v1/cuadernillos') {
      return json([{ id: 7, titulo: 'Feria de Vera', url: 'https://www.actualidadalmanzora.es/feria-de-vera-2026/', tipo: 'Programa',
        cta: '', nuevaPestana: false, portada: 'https://example.org/portada-vera.jpg', colecciones: ['2026'], orden: 0 }]);
    }
    if (pathname === '/wp-json/wp/v2/pages') {
      if (q.get('slug') !== 'feria-de-vera-2026') return json([]);
      return json([{ id: 21873, slug: 'feria-de-vera-2026', status: 'publish', date_gmt: '2026-09-01T10:00:00',
        modified_gmt: '2026-09-23T10:00:00', title: { rendered: 'Feria de Vera 2026' }, excerpt: { rendered: '' },
        content: { rendered: `<p>Programa.</p>
<div class="wp-block-file">
  <a href="https://cms.example/u/Feria-vera2026.pdf">Feria de Vera 2026</a>
  <a href="https://cms.example/u/Feria-vera2026.pdf" class="wp-block-file__button">Abrir el PDF</a>
</div>
<script>alert(1)</script>
<p class="peligro" onclick="x()">Texto</p>` } }]);
    }
    if (pathname === '/wp-json/almanzora/v1/portal') {
      return json({ ajustes: { contactoEmail: 'redaccion@example.org' }, videos: [], anuncios: {} });
    }
    res.writeHead(404).end();
  });

  const openrouter = await local(async (req, res) => {
    modelo.cuerpos.push(await leerCuerpo(req));
    modelo.llamadas += 1;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: modelo.respuesta } }] }));
  });

  process.env.WORDPRESS_URL = wp;
  // Sin Haiku salvo en su prueba: las demás cuentan las llamadas a la reserva.
  delete process.env.ANTHROPIC_API_KEY;
  process.env.OPENROUTER_API_KEY = 'prueba';
  process.env.OPENROUTER_URL = openrouter + '/v1/chat/completions';
  process.env.WORDPRESS_PORTAL = '1';
  process.env.ALMANZORA_CLAVE = CLAVE;
  process.env.ALMANZORA_CLAVE_GESTOR = CLAVE_GESTOR;
  // El fichero de rescate de los contactos, en una carpeta propia de la prueba.
  process.env.FOTOS_DIR = carpetaRescate;
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  delete process.env.DATABASE_URL;
  const errorOriginal = console.error;
  console.error = (...partes) => {
    errores.push(partes.map(String).join(' '));
    errorOriginal(...partes);
  };
  const { handler } = await import('../dist/server/entry.mjs');
  origen = await local(handler);
});

const pedir = (ruta, opciones = {}) => fetch(origen + ruta, { redirect: 'manual', ...opciones });
const esperarA = async (condicion, ms = 5000) => {
  const hasta = Date.now() + ms;
  while (!condicion() && Date.now() < hasta) await new Promise((r) => setTimeout(r, 50));
};
const enviarJSON = (ruta, cuerpo, cabeceras = {}) => pedir(ruta, {
  method: 'POST',
  headers: { origin: origen, 'content-type': 'application/json', ...cabeceras },
  body: JSON.stringify(cuerpo),
});

test('contacto: el formulario guarda en el gestor y no da el correo como única vía', async () => {
  const valido = {
    intencion: 'anunciarse', nombre: 'Ana Prueba', email: 'ana@example.org', servicio: 'lateral',
    presupuesto: 'hasta-150', mensaje: 'Quiero anunciar mi tienda en Vera.', origen: 'https://www.google.com/', web: '',
  };
  // Cada envío desde una IP distinta: el límite es de tres por minuto y por IP.
  const r = await enviarJSON('/api/contacto', valido, { 'user-agent': 'navegador-de-prueba', 'x-forwarded-for': '198.51.100.23' });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, id: 41 });
  assert.equal(gestor.contactos.length, 1);
  assert.equal(gestor.contactos[0].clave, CLAVE);
  assert.equal(JSON.parse(gestor.contactos[0].cuerpo).email, 'ana@example.org');
  assert.doesNotMatch(gestor.contactos[0].cuerpo, /198\.51\.100\.23|navegador-de-prueba/);

  // El señuelo: responde bien y no llega nada al gestor.
  const senuelo = await enviarJSON('/api/contacto', { ...valido, web: 'x' }, { 'x-forwarded-for': '198.51.100.24' });
  assert.equal(senuelo.status, 200);
  assert.equal(gestor.contactos.length, 1);

  // El gestor falla: el lector recibe el aviso del correo y el mensaje queda en el registro.
  gestor.contacto = 'roto';
  const roto = await enviarJSON('/api/contacto',
    { ...valido, mensaje: 'Mensaje que solo queda en el registro.', telefono: '600123123', empresa: 'Zapatería de Vera' },
    { 'x-forwarded-for': '198.51.100.25' });
  assert.equal(roto.status, 503);
  assert.match((await roto.json()).error, /correo/);
  // Todo lo que escribió el lector va al fichero de rescate, que es la única copia que va a existir;
  // al registro del contenedor, solo el aviso (auditoría del 18-dic, hallazgo 17).
  assert.ok(errores.some((l) => l.includes('NO SE PUDO GUARDAR') && l.includes('contactos-sin-guardar.jsonl')), 'falta el aviso');
  assert.ok(!errores.some((l) => l.includes('Mensaje que solo queda en el registro.')), 'el mensaje se copió al registro');
  const copia = JSON.stringify(rescate().find((fila) => fila.contacto.mensaje === 'Mensaje que solo queda en el registro.'));
  assert.ok(copia, 'el mensaje no está en el rescate');
  for (const dato of ['600123123', 'Zapatería de Vera', 'hasta-150', 'https://www.google.com/']) {
    assert.ok(copia.includes(dato), `falta ${dato} en el rescate`);
  }

  // El gestor no contesta: a los 10 s el lector tiene su respuesta.
  gestor.contacto = 'lento';
  const inicio = Date.now();
  const lento = await enviarJSON('/api/contacto', { ...valido, mensaje: 'Mensaje con el gestor colgado.' },
    { 'x-forwarded-for': '198.51.100.26' });
  assert.equal(lento.status, 503);
  assert.ok(Date.now() - inicio < 12_000, 'espera de más de 12 s');
  assert.ok(rescate().some((fila) => fila.contacto.mensaje === 'Mensaje con el gestor colgado.'), 'el mensaje no está en el rescate');
  gestor.contacto = 'bien';

  // La página ya no manda al lector a su programa de correo.
  const pagina = await (await pedir('/contacto')).text();
  const props = [...pagina.matchAll(/<astro-island[^>]*\sprops="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(props.length > 0, 'sin islas en /contacto');
  assert.ok(props.every((p) => !p.includes('redaccion@example.org')), 'el formulario sigue abriendo el correo');
});

test('asistente: la caché vive en el gestor y cambia si cambia la noticia', async () => {
  const facil = (ip) => enviarJSON('/api/asistente', { tipo: 'entrada', slug: 'ensayo', accion: 'facil' }, { 'x-forwarded-for': ip });
  const primera = await (await facil('198.51.100.31')).json();
  assert.deepEqual([primera.deCache, modelo.llamadas], [false, 1]);
  await esperarA(() => gestor.guardadas.length === 1);
  assert.match(gestor.guardadas[0] ?? '', /:facil::[a-f0-9]{16}$/);

  const segunda = await (await facil('198.51.100.32')).json();
  assert.deepEqual([segunda.texto, segunda.deCache, modelo.llamadas], ['Texto explicado.', true, 1]);

  // La redacción corrige la noticia. Pasado el minuto que Astro la guarda en memoria, la explicación se rehace.
  gestor.textoEnsayo = 'Texto corregido por la redacción.';
  const reloj = Date.now;
  Date.now = () => reloj() + 61_000;
  try {
    const corregida = await (await facil('198.51.100.33')).json();
    assert.deepEqual([corregida.deCache, modelo.llamadas], [false, 2]);
    await esperarA(() => gestor.guardadas.length === 2);
    const [vieja, nueva] = gestor.guardadas;
    assert.equal(vieja.split(':').slice(0, 4).join(':'), nueva.split(':').slice(0, 4).join(':'));
    assert.notEqual(vieja, nueva);

    // Con la caché del gestor rota, el lector recibe su respuesta igual.
    gestor.cacheRota = true;
    const sinCache = await facil('198.51.100.34');
    assert.equal(sinCache.status, 200);
    assert.equal(modelo.llamadas, 3);
  } finally {
    Date.now = reloj;
    gestor.cacheRota = false;
  }
  assert.ok(gestor.clavesAsistente.length > 0 && gestor.clavesAsistente.every((c) => c === CLAVE));
});

test('asistente: con clave de Anthropic contesta Haiku, y OpenRouter ni se entera', async () => {
  const peticiones = [];
  const anthropic = await local(async (req, res) => {
    peticiones.push({ ruta: req.url, cuerpo: JSON.parse(await leerCuerpo(req)) });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({
      id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', stop_sequence: null,
      content: [{ type: 'text', text: 'Translated by Haiku.' }], usage: { input_tokens: 900, output_tokens: 80 },
    }));
  });
  const antes = modelo.llamadas;
  process.env.ANTHROPIC_API_KEY = 'prueba';
  process.env.ANTHROPIC_BASE_URL = anthropic;
  try {
    const respuesta = await enviarJSON('/api/asistente', { tipo: 'entrada', slug: 'ensayo', accion: 'traducir', idioma: 'en' }, { 'x-forwarded-for': '198.51.100.41' });
    assert.equal(respuesta.status, 200);
    assert.equal((await respuesta.json()).texto, 'Translated by Haiku.');
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_BASE_URL;
  }
  assert.deepEqual(peticiones.map((p) => [p.ruta, p.cuerpo.model]), [['/v1/messages', 'claude-haiku-5-5']]);
  assert.equal(modelo.llamadas, antes);
});

test('asistente: 50 consultas al día por conexión; lo guardado no gasta y a los demás no les afecta', async () => {
  const reloj = Date.now;
  let adelanto = 0;
  Date.now = () => reloj() + adelanto;
  const pedirA = (ip, datos) => enviarJSON('/api/asistente', { tipo: 'entrada', slug: 'ensayo', ...datos }, { 'x-forwarded-for': ip });
  const pregunta = { accion: 'preguntar', pregunta: '¿A quién afecta?' };
  try {
    const antes = modelo.llamadas;
    // Lo que ya está guardado no cuenta: esta la contestó el gestor en la primera prueba o en esta.
    await pedirA('198.51.100.60', { accion: 'facil' });
    await esperarA(() => gestor.guardadas.length > 0);
    const guardada = await (await pedirA('198.51.100.61', { accion: 'facil' })).json();
    assert.equal(guardada.deCache, true);
    const base = modelo.llamadas;
    for (let i = 0; i < 50; i++) {
      adelanto += 7_000; // por debajo de las diez por minuto
      assert.equal((await pedirA('198.51.100.61', pregunta)).status, 200, `consulta ${i + 1}`);
    }
    assert.equal(modelo.llamadas, base + 50);
    adelanto += 7_000;
    const tope = await pedirA('198.51.100.61', pregunta);
    assert.equal(tope.status, 429);
    assert.match((await tope.json()).error, /50 consultas en 24 horas/);
    assert.equal(modelo.llamadas, base + 50, 'la 51 no llega al modelo');
    assert.equal((await pedirA('198.51.100.62', pregunta)).status, 200, 'otro lector sigue');
    assert.ok(antes <= base);
  } finally {
    Date.now = reloj;
  }
});

test('podcast del día: el de su día en Madrid, con Informativo primero', async () => {
  const pagina = async (ruta) => {
    const respuesta = await pedir(ruta);
    assert.equal(respuesta.status, 200, ruta);
    return respuesta.text();
  };
  // Con assert.ok y no con match: un fallo no vuelca la página entera.
  assert.ok(/\/podcast-download\/502\/informativo-05-01-2025\.mp3/.test(await pagina('/ensayo/')), 'ensayo: falta el informativo del 5');
  assert.ok(/\/podcast-download\/503\//.test(await pagina('/madrugada/')), 'madrugada: falta el del 6 en Madrid');
  assert.ok(!/podcast-download/.test(await pagina('/sin-podcast/')), 'sin-podcast: sale un podcast');
  assert.ok(parametrosPodcast.length > 0, 'no se pidió ningún podcast');
  assert.ok(parametrosPodcast.every((q) => q.has('after') && q.has('before')), 'se pidieron todos los episodios');
});

test('gestor: texto alternativo solo con su clave (la de la web hacia el gestor no abre)', async () => {
  const pedirAlt = (cuerpo, cabeceras = {}) => enviarJSON('/api/gestor/alt', cuerpo, cabeceras);
  const foto = 'data:image/jpeg;base64,' + Buffer.from('foto pequeña').toString('base64');
  const clave = { 'x-almanzora-clave': CLAVE_GESTOR };
  assert.equal((await pedirAlt({ imagen: foto })).status, 401);
  assert.equal((await pedirAlt({ imagen: foto }, { 'x-almanzora-clave': CLAVE })).status, 401);
  assert.equal((await pedirAlt({ imagen: foto }, { 'x-almanzora-clave': 'otra' })).status, 401);
  assert.equal((await pedirAlt({ imagen: 'https://example.org/a.jpg' }, clave)).status, 400);
  const antes = modelo.cuerpos.length;
  modelo.respuesta = '«Foto de un pastor con ovejas.»';
  try {
    const r = await pedirAlt({ imagen: foto, contexto: 'Trashumancia en Vélez' }, clave);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { alt: 'Un pastor con ovejas' });
  } finally {
    modelo.respuesta = 'Texto explicado.';
  }
  const partes = JSON.parse(modelo.cuerpos[antes] ?? '{}').messages?.[1]?.content ?? [];
  assert.ok(partes.some((p) => p.type === 'image_url' && p.image_url?.url === foto), 'el modelo no recibió la foto');
});

test('páginas especiales: se pintan limpias y con su portada', async () => {
  const pagina = await (await pedir('/feria-de-vera-2026/')).text();
  // Con assert.ok y no con match: un fallo no vuelca la página entera.
  assert.ok(/Feria-vera2026\.pdf/.test(pagina), 'falta el PDF');
  assert.ok(/class="wp-block-file"/.test(pagina), 'falta la tarjeta del PDF');
  // Sin libro, la portada del cuadernillo sale encima del PDF (con libro no: ver probar-wordpress.mjs).
  assert.ok(/<img[^>]+portada-vera\.jpg/.test(pagina), 'falta la portada del cuadernillo');
  assert.ok(!/alert\(1\)|onclick|peligro/.test(pagina), 'pasa algo que el saneado debía quitar');
  assert.ok(/<link rel="canonical" href="[^"]*\/feria-de-vera-2026\/"/.test(pagina), 'el canónico no es /feria-de-vera-2026/');
  assert.equal((await pedir('/pagina/feria-de-vera-2026')).status, 404);
  assert.equal((await pedir('/informativos/')).headers.get('location'), '/podcast');
  const mapa = await (await pedir('/sitemap.xml')).text();
  assert.ok(/\/feria-de-vera-2026\/<\/loc>\s*<lastmod>2026-09-23T10:00:00\.000Z</.test(mapa), 'la página no sale en el mapa del sitio con su fecha');
  // Una legal redirige a /legal/: el mapa no lista redirecciones.
  assert.ok(!/:\/\/[^/<]+\/aviso-legal\/<\/loc>/.test(mapa), 'el mapa lista /aviso-legal/, que redirige');
  assert.equal((await pedir('/aviso-legal/')).headers.get('location'), '/legal/aviso-legal/');
});
