// El mapa de noticias para Google News (16-dic): lo que hacía Rank Math Pro en la web
// de siempre, ahora en la web. Solo las noticias de los dos últimos días.
// Uso: node --test scripts/probar-mapa-noticias.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recientes, xmlMapaNoticias } from '../src/lib/mapaNoticias.ts';

const ahora = Date.parse('2026-12-16T12:00:00Z');
const noticia = (ruta, publicada, extra = {}) => ({ ruta, titulo: 'Titular de ' + ruta, publicada, ...extra });

test('solo entran las de las últimas 48 horas, de la más nueva a la más vieja', () => {
  const lista = [
    noticia('/vieja/', '2026-12-14T11:59:59.000Z'),
    noticia('/justa/', '2026-12-14T12:00:00.000Z'),
    noticia('/hoy/', '2026-12-16T09:00:00.000Z'),
    noticia('/ayer/', '2026-12-15T20:00:00.000Z'),
    noticia('/futura/', '2026-12-16T12:00:01.000Z'),
  ];
  assert.deepEqual(recientes(lista, ahora).map((n) => n.ruta), ['/hoy/', '/ayer/', '/justa/']);
});

test('fuera las que la redacción marcó como no indexar y las de fecha rota', () => {
  const lista = [
    noticia('/oculta/', '2026-12-16T09:00:00.000Z', { noindex: true }),
    noticia('/sin-fecha/', 'no es una fecha'),
    noticia('/normal/', '2026-12-16T08:00:00.000Z'),
  ];
  assert.deepEqual(recientes(lista, ahora).map((n) => n.ruta), ['/normal/']);
});

test('se queda en las 1.000 más nuevas, el tope de Google News', () => {
  const lista = Array.from({ length: 1005 }, (_, i) =>
    noticia(`/n${i}/`, new Date(ahora - (i + 1) * 60_000).toISOString()));
  const salen = recientes(lista, ahora);
  assert.equal(salen.length, 1000);
  assert.equal(salen[0].ruta, '/n0/');
  assert.equal(salen.at(-1).ruta, '/n999/');
});

test('el XML lleva el periódico, el idioma, la fecha sin milésimas y el titular escapado', () => {
  const xml = xmlMapaNoticias(
    [{ ruta: '/vera-&-garrucha/', titulo: 'Vera <y> Garrucha & "Mojácar" ]]>', publicada: '2026-12-16T09:05:00.000Z' }],
    'https://www.actualidadalmanzora.es/',
  );
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /xmlns:news="http:\/\/www\.google\.com\/schemas\/sitemap-news\/0\.9"/);
  assert.match(xml, /<loc>https:\/\/www\.actualidadalmanzora\.es\/vera-&amp;-garrucha\/<\/loc>/);
  assert.match(xml, /<news:name>Actualidad Almanzora<\/news:name>/);
  assert.match(xml, /<news:language>es<\/news:language>/);
  assert.match(xml, /<news:publication_date>2026-12-16T09:05:00Z<\/news:publication_date>/);
  assert.match(xml, /<news:title>Vera &lt;y&gt; Garrucha &amp; &quot;Mojácar&quot; \]\]&gt;<\/news:title>/);
});

test('sin noticias recientes sale un mapa vacío pero válido', () => {
  const xml = xmlMapaNoticias([], 'https://www.actualidadalmanzora.es/');
  assert.match(xml, /<urlset[^>]*>\s*<\/urlset>$/);
});

test('un carácter de control en un titular no rompe el mapa de Google News', () => {
  const xml = xmlMapaNoticias([noticia('/pleno/', '2026-12-16T10:00:00Z', { titulo: 'Pleno\u000B en Vera\u0001' })], 'https://www.actualidadalmanzora.es/');
  // oxlint-disable-next-line no-control-regex -- se comprueba que no quede ninguno
  assert.doesNotMatch(xml, /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/);
  assert.match(xml, /Pleno en Vera/);
});
