// Las páginas especiales del gestor (ferias, fiestas, cuadernillos) cuando WordPress falla.
// Revisión del 20-dic: la lista se perdía con cualquier fallo (las ferias daban 404) y
// cada visita a una página sin Cloudflare delante iba al gestor.
// Sin red de fuera: un WordPress falso en 127.0.0.1.
// Uso: node --test scripts/probar-paginas.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { build } from 'esbuild';

const estado = { roto: false, paginas: 0, lista: 0 };
const servidor = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (estado.roto) return res.writeHead(502).end();
  res.setHeader('content-type', 'application/json');
  if (pathname === '/wp-json/almanzora/v1/paginas') {
    estado.lista += 1;
    return res.end(JSON.stringify([{ id: 21873, slug: 'feria-de-vera-2026', titulo: 'Feria de Vera 2026' }]));
  }
  if (pathname === '/wp-json/wp/v2/pages') {
    estado.paginas += 1;
    return res.end(JSON.stringify([{ id: 21873, slug: 'feria-de-vera-2026', status: 'publish', date_gmt: '2026-09-01T10:00:00',
      modified_gmt: '2026-09-23T10:00:00', title: { rendered: 'Feria de Vera 2026' }, excerpt: { rendered: '' },
      content: { rendered: '<p>Programa de la feria.</p>' } }]));
  }
  res.end('[]');
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
after(() => servidor.close());
process.env.WORDPRESS_URL = 'http://127.0.0.1:' + servidor.address().port;

async function cargar(nombre) {
  const salida = new URL(`../node_modules/.cache/probar-paginas/${nombre}.mjs`, import.meta.url);
  await build({
    stdin: { contents: "export { listaPaginasWP, paginasWP, paginaWP } from './src/lib/wordpress/paginas';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}-${Math.random()}`);
}
function adelantar(ms) {
  const real = Date.now;
  Date.now = () => real() + ms;
  return () => { Date.now = real; };
}
const errores = console.error;
console.error = () => {};
after(() => { console.error = errores; });

test('un fallo del gestor no borra la lista de páginas: la feria sigue abriendo', async () => {
  estado.roto = false;
  const { paginasWP } = await cargar('lista');
  assert.ok((await paginasWP()).has('feria-de-vera-2026'));
  estado.roto = true;
  const volver = adelantar(10 * 60_000);
  try {
    assert.ok((await paginasWP()).has('feria-de-vera-2026'), 'con el gestor caído, la última lista buena');
    await new Promise((r) => setTimeout(r, 30));
    assert.ok((await paginasWP()).has('feria-de-vera-2026'), 'también después del reintento fallido');
  } finally {
    volver();
    estado.roto = false;
  }
});

test('una página se guarda un rato: dos visitas seguidas no son dos lecturas al gestor', async () => {
  estado.roto = false;
  const { paginaWP } = await cargar('ficha');
  const antes = estado.paginas;
  const una = await paginaWP('feria-de-vera-2026');
  const otra = await paginaWP('feria-de-vera-2026');
  assert.equal(una.titulo, 'Feria de Vera 2026');
  assert.equal(otra.titulo, 'Feria de Vera 2026');
  assert.equal(estado.paginas - antes, 1);
});

test('una página recién publicada se ve en medio minuto, no en cinco (Especial Navidad, 22-dic)', async () => {
  const { listaPaginasWP } = await cargar('lista-al-dia');
  await listaPaginasWP();
  const antes = estado.lista;
  const volver = adelantar(31_000);
  try {
    await listaPaginasWP();
    // Se sirve la de antes y la nueva se pide por detrás: hay que darle un momento.
    for (let i = 0; i < 50 && estado.lista === antes; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(estado.lista, antes + 1, 'a los 31 s se vuelve a pedir la lista al gestor');
  } finally {
    volver();
  }
});
