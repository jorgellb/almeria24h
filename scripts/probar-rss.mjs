// El feed RSS (src/lib/rss.ts). Uso: node --test scripts/probar-rss.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Compilado en memoria con esbuild, como el resto: src/ importa sin extensión.
const salida = new URL('../node_modules/.cache/probar-rss/rss.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/rss.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const { feedRss } = await import(salida.href);

const BASE = 'https://www.actualidadalmanzora.es/';
const pieza = (slug, publishedAt, imageUrl = '') => ({
  slug, href: `/${slug}/`, title: `Titular de ${slug} & más`, subtitle: 'Entradilla <con> "comillas"', publishedAt,
  categoryLabel: 'Sucesos', sourceName: 'Actualidad Almanzora', sourceUrl: BASE, imageUrl,
});
const AHORA = new Date('2026-12-19T19:00:00Z');

test('las entradas van de la más nueva a la más vieja, aunque la portada fije otras arriba', () => {
  const xml = feedRss([pieza('fijada', '2026-11-04T09:23:43Z'), pieza('nueva', '2026-12-18T15:35:19Z'), pieza('ayer', '2026-12-17T17:39:09Z')], BASE, AHORA);
  const orden = [...xml.matchAll(/<link>https:\/\/www\.actualidadalmanzora\.es\/([a-z]+)\/<\/link>/g)].map((m) => m[1]);
  assert.deepEqual(orden, ['nueva', 'ayer', 'fijada']);
});

test('cada noticia con foto del gestor lleva su imagen reducida, con dirección completa', () => {
  const xml = feedRss([pieza('con-foto', '2026-12-18T15:35:19Z', 'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/plaza.jpg'), pieza('sin-foto', '2026-12-17T10:00:00Z', '/img/placeholder-almeria.svg')], BASE, AHORA);
  assert.match(xml, /<rss version="2\.0" xmlns:media="http:\/\/search\.yahoo\.com\/mrss\/" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom">/);
  assert.match(xml, /<media:content url="https:\/\/www\.actualidadalmanzora\.es\/foto\/1024\/2026\/12\/plaza\.jpg" medium="image" type="image\/webp" width="1024" \/>/);
  assert.equal((xml.match(/<media:content/g) ?? []).length, 1, 'la que no tiene foto propia no lleva el dibujo de reserva');
});

test('el canal se nombra a sí mismo y escapa lo que llega del gestor', () => {
  const xml = feedRss([pieza('una', '2026-12-18T15:35:19Z')], BASE, AHORA);
  assert.match(xml, /<atom:link href="https:\/\/www\.actualidadalmanzora\.es\/rss\.xml" rel="self" type="application\/rss\+xml" \/>/);
  assert.match(xml, /<title>Titular de una &amp; más<\/title>/);
  assert.match(xml, /<description>Entradilla &lt;con&gt; &quot;comillas&quot;<\/description>/);
  assert.match(xml, /<lastBuildDate>Sat, 19 Dec 2026 19:00:00 GMT<\/lastBuildDate>/);
});
