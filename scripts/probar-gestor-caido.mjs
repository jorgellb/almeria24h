/**
 * La web con el gestor caído, lento o con direcciones raras, sobre el build de dist/ y un
 * WordPress simulado (auditoría del 26-dic). Lo que se vigila: que con el gestor caído se
 * conteste 503 y no «no existe» ni una página vacía que Google o Cloudflare den por buena.
 * Uso: npm run build && node --test scripts/probar-gestor-caido.mjs
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';

const servidores = [];
async function local(atender) {
  const servidor = createServer(atender);
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  servidores.push(servidor);
  return 'http://127.0.0.1:' + servidor.address().port;
}
after(() => {
  for (const s of servidores) {
    s.closeAllConnections?.();
    s.close();
  }
});

const post = (id, slug, titulo, texto, extra = {}) => ({
  id, slug, status: 'publish', categories: [7], date_gmt: '2025-03-04T10:00:00', modified_gmt: '2025-03-04T10:00:00',
  title: { rendered: titulo }, content: { rendered: `<p>${texto}</p>` },
  // Como lo da el plugin desde el 26-dic: la firma y el arranque, en sus campos.
  almanzora: { entradilla: null, firma: null, autores: ['Ana Pérez'], entrevistado: null, relacionadas: [], seo: { titulo: null, descripcion: null, noindex: false } },
  almanzora_extracto: 'Arranque de la noticia.', ...extra,
});
const OLA = '%f0%9f%8c%8a-ola-de-3000-m%c2%b2';
const POSTS = [
  post(1, 'vera-hoy', 'Vera estrena paseo', 'Obras acabadas.', { date_gmt: '2026-12-20T10:00:00' }),
  post(2, OLA, '🌊 Ola de 3000 m²', 'El mar.'),
  // Solo se encuentra buscando en el gestor: es antigua y la palabra va en el cuerpo.
  post(3, 'pleno-de-2023', 'El pleno aprueba las cuentas', 'Se aprobó la desaladora de Villaricos por unanimidad.', { date_gmt: '2023-02-01T10:00:00' }),
];

/** 'bien', o 'caido' (500 a todo). */
let estado = 'caido';
const busquedas = [];
const preguntas = [];
/** Lo que la web le pide a la lista de noticias del gestor. */
const listas = [];
let origen;

before(async () => {
  const wp = await local((req, res) => {
    const { pathname, searchParams: q } = new URL(req.url, 'http://localhost');
    res.setHeader('content-type', 'application/json');
    const json = (v) => res.end(JSON.stringify(v));
    if (estado === 'caido') return res.writeHead(500).end('{}');
    if (pathname === '/wp-json/wp/v2/categories') return json([{ id: 7, name: 'Vera', slug: 'vera', parent: 0, count: 3 }]);
    if (pathname === '/wp-json/wp/v2/temas') return json([{ id: 4, slug: 'el-agua', name: 'El agua', description: 'Presentación escrita por la redacción.', count: 1 }]);
    if (pathname === '/wp-json/wp/v2/posts') {
      listas.push(Object.fromEntries(q));
      if (q.get('search')) {
        busquedas.push(q.get('search'));
        const palabras = q.get('search').toLowerCase().split(/\s+/);
        return json(POSTS.filter((p) => palabras.every((w) => (p.title.rendered + p.content.rendered).toLowerCase().includes(w))));
      }
      // WordPress busca la dirección tal cual la guarda: en minúsculas y con sus %xx.
      if (q.get('slug')) return json(POSTS.filter((p) => p.slug === encodeURIComponent(decodeURIComponent(q.get('slug'))).toLowerCase()));
      return json(POSTS.filter((p) => p.id !== 3));
    }
    return res.writeHead(404).end('{}');
  });
  const modelo = await local(async (req, res) => {
    let cuerpo = '';
    for await (const trozo of req) cuerpo += trozo;
    preguntas.push(cuerpo);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: 'Se aprobó en 2023 [1].' } }] }));
  });
  Object.assign(process.env, {
    WORDPRESS_URL: wp, OPENROUTER_API_KEY: 'prueba', OPENROUTER_URL: modelo + '/v1/chat/completions', ASTRO_NODE_AUTOSTART: 'disabled',
  });
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.DATABASE_URL;
  delete process.env.TURNSTILE_SECRET;
  const { handler } = await import('../dist/server/entry.mjs');
  origen = await local(handler);
});

const pedir = (ruta, opciones) => fetch(origen + ruta, { redirect: 'manual', ...opciones });

test('con el gestor caído y sin copia: 503 sin guardar, nunca «no existe» ni una página vacía', async () => {
  for (const ruta of ['/seccion/vera', '/autor', '/autor/ana-perez', '/tema/el-agua', '/api/serie/vera.json', '/api/buscar.json?q=paseo', '/vera-hoy/']) {
    const r = await pedir(ruta);
    await r.arrayBuffer();
    assert.equal(r.status, 503, `${ruta}: ${r.status}`);
    assert.equal(r.headers.get('cache-control'), 'no-store', ruta);
    assert.ok(r.headers.get('retry-after'), ruta);
  }
});

test('cuando el gestor vuelve, las mismas direcciones abren', async () => {
  estado = 'bien';
  for (const ruta of ['/seccion/vera', '/autor', '/autor/ana-perez', '/tema/el-agua', '/api/serie/vera.json', '/api/buscar.json?q=paseo', '/vera-hoy/']) {
    const r = await pedir(ruta);
    await r.arrayBuffer();
    assert.equal(r.status, 200, `${ruta}: ${r.status}`);
  }
  // Y lo que de verdad no existe sigue siendo 404.
  for (const ruta of ['/seccion/no-existe', '/autor/nadie', '/tema/nada', '/no-existe/']) {
    const r = await pedir(ruta);
    await r.arrayBuffer();
    assert.equal(r.status, 404, ruta);
  }
});

test('las listas no piden al gestor lo que le cuesta caro, y la portada no trae noticias de más (26-dic)', async () => {
  const portada = await pedir('/');
  assert.equal(portada.status, 200);
  await portada.arrayBuffer();
  assert.match(await (await pedir('/seccion/vera')).text(), /Arranque de la noticia/, 'el arranque sale del campo del plugin');
  const campos = listas.flatMap((l) => (l._fields ?? '').split(','));
  assert.ok(campos.includes('almanzora_extracto') && campos.includes('content.protected'), campos.join());
  assert.deepEqual(campos.filter((c) => /^(authors|excerpt)/.test(c)), [], '`authors` y `excerpt` pasan por todos los plugins');
  // La portada quiere 120: dos páginas de 60, no dos de 100.
  assert.ok(listas.some((l) => l.per_page === '60'), JSON.stringify(listas.map((l) => l.per_page)));
});

test('una noticia con un emoji o un «m²» en la dirección se abre', async () => {
  for (const ruta of [`/${OLA}/`, `/${OLA.toUpperCase().replaceAll('OLA-DE', 'ola-de').replace('-M%', '-m%')}/`]) {
    const r = await pedir(ruta);
    assert.equal(r.status, 200, ruta);
    assert.match(await r.text(), /Ola de 3000 m²/);
  }
  // Un porcentaje mal escrito no es una noticia ni un error del servidor.
  const rara = await pedir('/%e0%a4%a/');
  await rara.arrayBuffer();
  assert.ok([400, 404].includes(rara.status), String(rara.status));
});

test('«Pregunta a todo el archivo» encuentra lo antiguo y lo que solo está en el cuerpo', async () => {
  const r = await pedir('/api/asistente', {
    method: 'POST',
    headers: { origin: origen, 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.7' },
    body: JSON.stringify({ accion: 'buscar', pregunta: '¿Cuándo se aprobó la desaladora de Villaricos?' }),
  });
  assert.equal(r.status, 200);
  const { fuentes } = await r.json();
  assert.deepEqual(fuentes.map((f) => [f.href, f.fecha, f.seccion]), [['/pleno-de-2023/', '2023-02-01', 'Vera']]);
  assert.match(preguntas.at(-1), /desaladora de Villaricos por unanimidad/, 'el cuerpo de la noticia llega al modelo');
  // El gestor exige todas las palabras: las que no dicen nada no se le mandan.
  assert.ok(busquedas.some((b) => !/cuando|cuándo|\bla\b/i.test(b)), busquedas.join(' | '));
});
