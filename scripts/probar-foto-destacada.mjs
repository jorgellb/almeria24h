// La foto principal de cada noticia sin `_embed` (revisión del 20-dic): el campo
// `almanzora_foto` del plugin trae lo que antes llegaba incrustado. Con `_embed`,
// cada página de 100 noticias costaba al gestor ~1 s y 470 KB; sin él, 0,2 s y 28 KB.
// Sin red de fuera: un WordPress falso en 127.0.0.1.
// Uso: node --test scripts/probar-foto-destacada.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { build } from 'esbuild';

const FOTO = {
  url: 'https://cms.example/wp-content/uploads/2026/12/pleno.jpg',
  grande: 'https://cms.example/wp-content/uploads/2026/12/pleno-1024x683.jpg',
  ancho: 2048, alto: 1365, alt: 'Pleno de Vera', pie: 'El pleno, el martes.',
};
const post = (id, extra = {}) => ({
  id, slug: 'noticia-' + id, status: 'publish', categories: [7], date_gmt: '2026-12-19T10:00:00', modified_gmt: '2026-12-19T10:00:00',
  title: { rendered: 'Noticia ' + id }, excerpt: { rendered: '' }, almanzora_foto: FOTO, ...extra,
});
const pedidas = [];
const servidor = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('content-type', 'application/json');
  res.setHeader('x-wp-totalpages', '1');
  if (url.pathname.endsWith('/categories')) return res.end(JSON.stringify([{ id: 7, name: 'Sucesos', slug: 'sucesos', parent: 0, count: 2 }]));
  pedidas.push(url);
  res.end(JSON.stringify([post(1), post(2, { almanzora_foto: null })]));
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
after(() => servidor.close());
process.env.WORDPRESS_URL = 'http://127.0.0.1:' + servidor.address().port;

async function cargar(nombre) {
  const salida = new URL(`../node_modules/.cache/probar-foto-destacada/${nombre}.mjs`, import.meta.url);
  await build({
    stdin: { contents: "export { aEntrada, entradasWP, candidatasDeCategoriaWP } from './src/lib/wordpress/noticias';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
    outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}-${Math.random()}`);
}

test('la foto sale del campo del plugin: la grande en los listados, la original en la ficha, con medidas, ALT y pie', async () => {
  const { aEntrada } = await cargar('aentrada');
  const lista = aEntrada(post(1), new Map(), true);
  assert.equal(lista.imagenUrl, FOTO.grande);
  assert.equal(lista.imagenAncho, 2048);
  assert.equal(lista.imagenAlto, 1365);
  assert.equal(lista.imagenAlt, 'Pleno de Vera');
  assert.equal(lista.imagenPie, 'El pleno, el martes.');
  assert.equal(aEntrada(post(1), new Map(), false).imagenUrl, FOTO.url);
  // Sin tamaño grande (una foto pequeña), la original.
  assert.equal(aEntrada(post(1, { almanzora_foto: { ...FOTO, grande: null } }), new Map(), true).imagenUrl, FOTO.url);
  // Sin foto, nada (y no se inventa).
  const sin = aEntrada(post(2, { almanzora_foto: null }), new Map(), true);
  assert.ok(!sin.imagenUrl);
  assert.equal(sin.imagenAlt, null);
});

test('un plugin anterior (sin el campo) sigue valiendo: la foto incrustada de siempre', async () => {
  const { aEntrada } = await cargar('antiguo');
  const viejo = post(3, { almanzora_foto: undefined, _embedded: { 'wp:featuredmedia': [{
    source_url: FOTO.url, alt_text: 'ALT viejo', caption: { rendered: '<p>Pie viejo</p>' },
    media_details: { width: 800, height: 600, sizes: { large: { source_url: FOTO.grande } } },
  }] } });
  const e = aEntrada(viejo, new Map(), true);
  assert.equal(e.imagenUrl, FOTO.grande);
  assert.equal(e.imagenAlt, 'ALT viejo');
  assert.equal(e.imagenPie, 'Pie viejo');
  assert.equal(e.imagenAncho, 800);
});

test('los listados y las candidatas a relacionadas ya no piden `_embed`, sino el campo de la foto', async () => {
  const { entradasWP, candidatasDeCategoriaWP } = await cargar('consultas');
  pedidas.length = 0;
  const entradas = await entradasWP({ limite: 10, sinCuerpo: true });
  const candidatas = await candidatasDeCategoriaWP(7);
  assert.equal(pedidas.length, 2);
  for (const url of pedidas) {
    assert.equal(url.searchParams.get('_embed'), null, url.search);
    assert.match(url.searchParams.get('_fields'), /(^|,)almanzora_foto(,|$)/);
    assert.doesNotMatch(url.searchParams.get('_fields'), /_embedded|_links/);
  }
  assert.equal(entradas[0].imagenUrl, FOTO.grande);
  assert.equal(candidatas[0].imagen, FOTO.grande);
  assert.equal(candidatas[1].imagen, null);
});
