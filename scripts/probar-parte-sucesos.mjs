// Sucesos (/seccion/sucesos), rediseño del 22-dic. Jorge: «quiero bloques profesionales y con
// rigor periodístico […] y respeta el despliegue de la publicidad que sea correcto».
//
// El rigor: cada pieza dice DÓNDE y CUÁNDO —el pueblo, sacado de sus categorías en el gestor, y la
// fecha; sin la hora, que Jorge quitó el 22-dic («me gusta pero quitamos la hora»)—, sin inventar nada. La publicidad: las ocho centrales en orden entre bloques y,
// bajo 1.280 px, las de las bandas intercaladas en el registro en vez de once seguidas al final.
// Uso: node --test scripts/probar-parte-sucesos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { repartoDelParte } from '../src/lib/parteDeSucesos.ts';
import { lugarDe, lugarDeLaEntrada } from '../src/lib/lugarDeLaPieza.ts';
import { planDeAnunciosEntreBloques as planDeAnunciosDelParte } from '../src/lib/anunciosEntreBloques.ts';
import { paraLaPortada } from '../src/data/newsData.ts';

/* ── El lugar ──────────────────────────────────────────────────────────── */

test('el lugar: uno, dos o «Varios municipios»; nada si no lleva pueblo', () => {
  assert.equal(lugarDe([]), undefined);
  assert.equal(lugarDe([{ nombre: 'Vera' }]), 'Vera');
  assert.equal(lugarDe([{ nombre: 'Vera' }, { nombre: 'Garrucha' }]), 'Vera y Garrucha');
  // Un antetítulo con cuatro pueblos no es un lugar; tampoco se elige uno a ojo.
  assert.equal(lugarDe(['Arboleas', 'Carboneras', 'Garrucha', 'Mojácar'].map((nombre) => ({ nombre }))), 'Varios municipios');
});

const CATEGORIAS = [
  { id: 27, slug: 'sucesos', nombre: 'Sucesos' },
  { id: 34, slug: 'pueblos', nombre: 'Pueblos' },
  { id: 50, slug: 'vera', nombre: 'Vera' },
  { id: 51, slug: 'garrucha', nombre: 'Garrucha' },
  { id: 52, slug: 'huercal-overa', nombre: 'Huércal-Overa' },
  { id: 28, slug: 'mancomunidad', nombre: 'Mancomunidad' },
];

test('el lugar sale de las categorías de pueblo de la entrada, no de las secciones', () => {
  assert.equal(lugarDeLaEntrada([27, 52], CATEGORIAS), 'Huércal-Overa');
  assert.equal(lugarDeLaEntrada([27, 50, 51], CATEGORIAS), 'Vera y Garrucha');
  assert.equal(lugarDeLaEntrada([27, 34], CATEGORIAS), undefined, '«Pueblos» no es un pueblo');
  assert.equal(lugarDeLaEntrada([27], CATEGORIAS), undefined);
  assert.equal(lugarDeLaEntrada(undefined, CATEGORIAS), undefined);
  // Las de la Mancomunidad dicen «Mancomunidad», nunca su pueblo (Jorge, 17-dic).
  assert.equal(lugarDeLaEntrada([27, 28, 50], CATEGORIAS), undefined);
});

test('el lugar viaja con la pieza hasta la página y las tandas de «mostrar más»', () => {
  const pieza = paraLaPortada({ id: 'a', slug: 'a', title: 't', subtitle: '', category: 'sucesos', categoryLabel: 'Sucesos', author: 'R', publishedAt: '2026-12-15T16:51:00Z', fechaCorta: '15 dic 2026', imageUrl: '', tags: [], sourceName: '', lugar: 'Vera' });
  assert.equal(pieza.lugar, 'Vera');
});

/* ── El reparto de las piezas ──────────────────────────────────────────── */

test('la apertura, cuatro «Más recientes», tres destacadas y el resto al registro, sin saltarse ninguna', () => {
  const piezas = Array.from({ length: 30 }, (_, i) => i);
  const r = repartoDelParte(piezas);
  assert.equal(r.abre, 0);
  assert.deepEqual(r.recientes, [1, 2, 3, 4]);
  assert.deepEqual(r.destacadas, [5, 6, 7]);
  assert.deepEqual(r.registro, piezas.slice(8));
  const pocas = repartoDelParte([0, 1, 2]);
  assert.deepEqual([pocas.abre, pocas.recientes, pocas.destacadas, pocas.registro], [0, [1, 2], [], []]);
  assert.equal(repartoDelParte([]).abre, undefined);
});

/* ── La publicidad ─────────────────────────────────────────────────────── */

const HOY = { destacadas: 3, filas: 22, laterales: 11, centrales: 8 };

function todasUnaVez(plan, laterales, centrales) {
  const movil = [...plan.movil.values(), ...plan.movilSobrantes].sort((a, b) => a - b);
  const centro = [...plan.centro.values(), ...plan.centroSobrantes].sort((a, b) => a - b);
  assert.deepEqual(movil, [...Array(laterales).keys()], 'los de las bandas');
  assert.deepEqual(centro, [...Array(centrales).keys()], 'los centrales');
}

test('con la sección de hoy salen los diecinueve, cada uno una vez', () => {
  todasUnaVez(planDeAnunciosDelParte(HOY), 11, 8);
});

test('los centrales, en orden: tras la apertura, tras las destacadas y repartidos por el registro', () => {
  const plan = planDeAnunciosDelParte(HOY);
  assert.deepEqual([...plan.centro.entries()], [
    ['apertura', 0], ['destacadas', 1],
    ['fila:3', 2], ['fila:6', 3], ['fila:9', 4], ['fila:13', 5], ['fila:16', 6], ['fila:19', 7],
  ]);
  assert.deepEqual(plan.centroSobrantes, []);
});

test('en el móvil, los de las bandas van en medio de cada dos centrales, nunca en el mismo hueco', () => {
  const plan = planDeAnunciosDelParte(HOY);
  assert.deepEqual([...plan.movil.keys()], ['fila:1', 'fila:4', 'fila:7', 'fila:11', 'fila:14', 'fila:17', 'fila:20']);
  assert.deepEqual([...plan.movil.values()], [0, 1, 2, 3, 4, 5, 6], 'en el orden de móvil');
  assert.deepEqual(plan.movilSobrantes, [7, 8, 9, 10], 'los que no caben, al final');
  for (const sitio of plan.movil.keys()) assert.equal(plan.centro.has(sitio), false, `dos anuncios en ${sitio}`);
});

test('con pocas piezas no se reserva sitio donde no hay nada, y lo que sobra sale al final', () => {
  const solo = planDeAnunciosDelParte({ destacadas: 0, filas: 0, laterales: 11, centrales: 8 });
  assert.deepEqual([...solo.centro.keys()], ['apertura']);
  todasUnaVez(solo, 11, 8);
  const corta = planDeAnunciosDelParte({ destacadas: 3, filas: 4, laterales: 11, centrales: 8 });
  todasUnaVez(corta, 11, 8);
  const sitios = [...corta.centro.keys(), ...corta.movil.keys()];
  assert.ok(sitios.every((s) => !s.startsWith('fila:') || Number(s.slice(5)) < 4), `nada tras la última fila: ${sitios}`);
});

test('sin campañas no se reserva ningún sitio', () => {
  const plan = planDeAnunciosDelParte({ ...HOY, laterales: 0, centrales: 0 });
  assert.equal(plan.centro.size + plan.movil.size + plan.centroSobrantes.length + plan.movilSobrantes.length, 0);
});

/* ── La página pintada ─────────────────────────────────────────────────── */

const salida = new URL('../node_modules/.cache/probar-parte-sucesos/SeccionSucesos.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/SeccionSucesos.tsx', import.meta.url).pathname],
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
const { SeccionSucesos } = await import(`${salida.href}?${Date.now()}`);

const LUGARES = ['Vera', 'Garrucha', 'Huércal-Overa', 'Vera y Garrucha', undefined];
const pieza = (n) => ({
  id: `s${n}`,
  slug: `s${n}`,
  href: `/s${n}/`,
  title: `Titular del suceso número ${n}, con todas sus palabras hasta el final`,
  subtitle: `Entradilla del suceso ${n}.`,
  category: n === 9 ? 'mancomunidad' : 'sucesos',
  categoryLabel: n === 9 ? 'Mancomunidad' : 'Sucesos',
  author: 'Redacción',
  // Una cada nueve horas hacia atrás: cruzan días y, al final, de mes.
  publishedAt: new Date(Date.parse('2026-12-21T16:51:00Z') - n * 9 * 3600e3 * 4).toISOString(),
  fechaCorta: 'x',
  imageUrl: `/foto-${n}.jpg`,
  tags: [],
  lugar: n === 9 ? undefined : LUGARES[n % LUGARES.length],
});
const PIEZAS = Array.from({ length: 30 }, (_, n) => pieza(n));
const html = renderToStaticMarkup(
  React.createElement(SeccionSucesos, { piezas: PIEZAS, nombreSeccion: 'Sucesos', descripcion: null, hayMas: true }),
);
const de = (n) => html.indexOf(`href="/s${n}/"`);

test('pintada: todas las piezas una vez y en su orden', () => {
  for (let n = 0; n < 30; n++) {
    assert.ok(de(n) > -1, `falta la ${n}`);
    assert.equal(html.split(`href="/s${n}/"`).length, 2, `la ${n}, repetida`);
  }
  for (let n = 1; n < 30; n++) assert.ok(de(n) > de(n - 1), `la ${n} antes que la ${n - 1}`);
});

test('pintada: los bloques, por su nombre', () => {
  const bloque = (nombre) => html.indexOf(`data-bloque="${nombre}"`);
  assert.ok(bloque('apertura') > -1 && bloque('recientes') > bloque('apertura'));
  assert.ok(bloque('destacadas') > bloque('recientes') && bloque('registro') > bloque('destacadas'));
  assert.match(html, />Más recientes</);
  // Los meses del registro siguen, con su cuenta.
  assert.ok((html.match(/data-mes="/g) ?? []).length >= 2, 'el registro, por meses');
});

test('pintada: cada pieza dice dónde y cuándo, con <time> y solo la fecha', () => {
  const tiempos = [...html.matchAll(/<time [^>]*datetime="([^"]+)"/gi)].map((m) => m[1]);
  assert.equal(new Set(tiempos).size, 30, 'un <time> por pieza');
  assert.match(html, /21 dic 2026/, 'la fecha de la apertura');
  // Sin hora en ningún sitio (Jorge, 22-dic: «quitamos la hora»). Se mira el texto, no los
  // atributos: el datetime de <time> sí la lleva, para los buscadores.
  const texto = html.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(texto, /\b\d{1,2}:\d{2}\b/, 'ninguna hora a la vista');
  assert.match(html, />Huércal-Overa</);
  assert.match(html, />Vera y Garrucha</);
  // La de la Mancomunidad dice «Mancomunidad», no un pueblo.
  const i = de(9);
  assert.match(html.slice(i, i + 1500), /Mancomunidad/);
});

test('pintada: entradilla en la apertura y en las destacadas; titulares enteros', () => {
  for (const n of [0, 5, 6, 7]) assert.match(html, new RegExp(`Entradilla del suceso ${n}\\.`), `la ${n}`);
  for (const [, clases] of html.matchAll(/<h[1-3][^>]*class="([^"]*)"/g)) {
    assert.doesNotMatch(clases, /line-clamp|truncate/, clases);
  }
  // Un recorte con `block` a cualquier ancho se anula (lo que pasó en la portada el 21-dic).
  for (const [, clases] of html.matchAll(/class="([^"]*line-clamp-\d[^"]*)"/g)) {
    assert.doesNotMatch(clases, /(^|\s)([\w@-]+:)?(block|flex|grid|inline)(\s|$)/, clases);
  }
});

test('pintada: sin piezas, un aviso y nada más', () => {
  const vacia = renderToStaticMarkup(React.createElement(SeccionSucesos, { piezas: [], nombreSeccion: 'Sucesos', hayMas: false }));
  assert.match(vacia, /Todavía no hay piezas/);
});
