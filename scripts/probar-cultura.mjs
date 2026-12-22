// Cultura (/seccion/cultura), rediseño del 22-dic. Jorge: «vamos a hacer algo chulo también en la
// sección cultura», tras el de Sucesos.
//
// El suplemento: la última pieza abre como la portada de una revista —la foto a todo lo ancho con
// «Cultura» encima y el titular entero—, seis más en «Lo más reciente» y el archivo mes a mes. Cada
// pieza dice dónde (de sus categorías de pueblo) y cuándo (solo la fecha, sin hora). La publicidad:
// las ocho centrales en orden —antes salían siete— y, bajo 1.280 px, las de las bandas intercaladas.
// Uso: node --test scripts/probar-cultura.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { repartoDeCultura, RECIENTES } from '../src/lib/suplementoDeCultura.ts';
import { planDeAnunciosEntreBloques } from '../src/lib/anunciosEntreBloques.ts';
import { dondeDe } from '../src/lib/lugarDeLaPieza.ts';
import { readFileSync } from 'node:fs';

/* ── El reparto ────────────────────────────────────────────────────────── */

test('la portada, seis en «Lo más reciente» y el resto al archivo, sin saltarse ninguna', () => {
  assert.equal(RECIENTES, 6);
  const piezas = Array.from({ length: 30 }, (_, i) => i);
  const r = repartoDeCultura(piezas);
  assert.equal(r.portada, 0);
  assert.deepEqual(r.recientes, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(r.archivo, piezas.slice(7));
  const pocas = repartoDeCultura([0, 1, 2]);
  assert.deepEqual([pocas.portada, pocas.recientes, pocas.archivo], [0, [1, 2], []]);
  assert.equal(repartoDeCultura([]).portada, undefined);
});

test('el dónde: su pueblo; si es de la Mancomunidad, «Mancomunidad»; si no, nada', () => {
  assert.equal(dondeDe({ lugar: 'Antas', categoryLabel: 'Cultura' }), 'Antas');
  assert.equal(dondeDe({ lugar: undefined, categoryLabel: 'Mancomunidad' }), 'Mancomunidad');
  assert.equal(dondeDe({ lugar: undefined, categoryLabel: 'Cultura' }), undefined);
});

/* ── La publicidad ─────────────────────────────────────────────────────── */

// La sección hoy: 30 piezas al cargar → 6 en «Lo más reciente» y 23 en el archivo.
const HOY = { destacadas: 6, filas: 23, laterales: 11, centrales: 8 };

test('con la sección de hoy salen los diecinueve, y los ocho centrales entre las noticias', () => {
  const plan = planDeAnunciosEntreBloques(HOY);
  const movil = [...plan.movil.values(), ...plan.movilSobrantes].sort((a, b) => a - b);
  const centro = [...plan.centro.values(), ...plan.centroSobrantes].sort((a, b) => a - b);
  assert.deepEqual(movil, [...Array(11).keys()], 'los de las bandas');
  assert.deepEqual(centro, [...Array(8).keys()], 'los centrales');
  // Antes el octavo central no salía en Cultura a ningún ancho (medido el 22-dic: 18 de 19).
  assert.equal(plan.centro.size, 8, 'los ocho, cada uno en su sitio');
  assert.deepEqual([...plan.centro.keys()].slice(0, 2), ['apertura', 'destacadas']);
  for (const sitio of plan.movil.keys()) assert.equal(plan.centro.has(sitio), false, `dos anuncios en ${sitio}`);
});

test('la página no apila al final los anuncios que Sucesos, Cultura, Agricultura y Turismo ya intercalan, salvo en sus archivos', () => {
  const pagina = readFileSync(new URL('../src/pages/seccion/[slug].astro', import.meta.url), 'utf8');
  const lista = pagina.match(/const INTERCALAN_SUS_ANUNCIOS = new Set\(\[([^\]]*)\]\)/);
  assert.ok(lista, 'la lista de las que intercalan');
  assert.deepEqual(lista[1].split(',').map((s) => s.trim()).filter(Boolean).sort(), ['SLUG_AGRICULTURA', 'SLUG_CULTURA', 'SLUG_SUCESOS', 'SLUG_TURISMO']);
  assert.match(pagina, /\(\(conMaquetaPropia && !INTERCALAN_SUS_ANUNCIOS\.has\(slugSeccion\)\) \|\| esArchivo\) && \(\s*<div class="max-w-7xl mx-auto px-4">\s*<AdInlineTodos client:idle \/>/);
});

/* ── La página pintada ─────────────────────────────────────────────────── */

const salida = new URL('../node_modules/.cache/probar-cultura/SeccionCultura.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/SeccionCultura.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.SSR': 'true' },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty' },
  logLevel: 'silent',
});
const { SeccionCultura } = await import(`${salida.href}?${Date.now()}`);

const LUGARES = ['Antas', 'Cuevas del Almanzora', 'Turre', 'Antas y Cuevas del Almanzora', undefined];
const pieza = (n, cambios = {}) => ({
  id: `c${n}`,
  slug: `c${n}`,
  href: `/c${n}/`,
  title: `Titular de cultura número ${n}, con todas sus palabras hasta el final`,
  subtitle: `Entradilla de la pieza ${n}.`,
  category: n === 9 ? 'mancomunidad' : 'cultura',
  categoryLabel: n === 9 ? 'Mancomunidad' : 'Cultura',
  author: 'Redacción',
  // Una cada cinco días hacia atrás, a media tarde: cruzan meses.
  publishedAt: new Date(Date.parse('2026-12-21T16:51:00Z') - n * 5 * 86400e3).toISOString(),
  fechaCorta: 'x',
  imageUrl: `/foto-${n}.jpg`,
  tags: [],
  lugar: n === 9 ? undefined : LUGARES[n % LUGARES.length],
  ...cambios,
});
const PIEZAS = Array.from({ length: 30 }, (_, n) => pieza(n));
const pintar = (piezas) =>
  renderToStaticMarkup(React.createElement(SeccionCultura, { piezas, nombreSeccion: 'Cultura', descripcion: null, hayMas: true }));
const html = pintar(PIEZAS);
const de = (n) => html.indexOf(`href="/c${n}/"`);
const bloque = (nombre) => html.indexOf(`data-bloque="${nombre}"`);

test('pintada: todas las piezas una vez y en su orden', () => {
  for (let n = 0; n < 30; n++) {
    assert.ok(de(n) > -1, `falta la ${n}`);
    assert.equal(html.split(`href="/c${n}/"`).length, 2, `la ${n}, repetida`);
  }
  for (let n = 1; n < 30; n++) assert.ok(de(n) > de(n - 1), `la ${n} antes que la ${n - 1}`);
});

test('pintada: la portada lleva el nombre de la sección y la última pieza; luego lo más reciente y el archivo', () => {
  assert.ok(bloque('portada') > -1 && bloque('recientes') > bloque('portada') && bloque('archivo') > bloque('recientes'));
  const h1 = html.indexOf('<h1');
  assert.ok(h1 > bloque('portada') && h1 < de(0), 'el h1 «Cultura», en la portada y antes del titular');
  assert.match(html.slice(h1, html.indexOf('</h1>')), />Cultura$/);
  assert.ok(de(0) < bloque('recientes'), 'la última pieza abre la portada');
  assert.match(html, />Lo más reciente</);
  assert.ok((html.match(/data-mes="/g) ?? []).length >= 2, 'el archivo, por meses');
});

test('pintada: cada pieza dice dónde y cuándo, solo con la fecha', () => {
  const tiempos = [...html.matchAll(/<time [^>]*datetime="([^"]+)"/gi)].map((m) => m[1]);
  assert.equal(new Set(tiempos).size, 30, 'un <time> por pieza');
  assert.match(html, /21 dic 2026/, 'la fecha de la portada');
  const texto = html.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(texto, /\b\d{1,2}:\d{2}\b/, 'ninguna hora a la vista (Jorge, 22-dic)');
  assert.match(html, />Antas y Cuevas del Almanzora</);
  assert.match(html, />Turre</);
  const i = de(9);
  assert.match(html.slice(Math.max(0, i - 1500), i + 1500), />Mancomunidad</, 'la de la Mancomunidad');
});

test('pintada: entradilla en la portada y en lo más reciente; titulares enteros', () => {
  for (let n = 0; n <= 6; n++) assert.match(html, new RegExp(`Entradilla de la pieza ${n}\\.`), `la ${n}`);
  for (const [, clases] of html.matchAll(/<h[1-3][^>]*class="([^"]*)"/g)) {
    assert.doesNotMatch(clases, /line-clamp|truncate/, clases);
  }
  for (const [, clases] of html.matchAll(/class="([^"]*line-clamp-\d[^"]*)"/g)) {
    assert.doesNotMatch(clases, /(^|\s)([\w@-]+:)?(block|flex|grid|inline)(\s|$)/, clases);
  }
});

test('pintada: una portada sin foto sigue siendo portada, con su titular', () => {
  const sinFoto = pintar([pieza(0, { imageUrl: '/img/placeholder-almeria.svg' }), ...PIEZAS.slice(1, 4)]);
  const portada = sinFoto.slice(sinFoto.indexOf('data-bloque="portada"'), sinFoto.indexOf('data-bloque="recientes"'));
  assert.doesNotMatch(portada, /<img/, 'sin la foto de respaldo');
  assert.match(portada, /Titular de cultura número 0/);
  assert.match(portada, /<h1/);
});

test('pintada: sin piezas, un aviso y nada más', () => {
  assert.match(pintar([]), /Todavía no hay piezas en esta sección/);
});
