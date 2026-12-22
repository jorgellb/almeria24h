// Agricultura (/seccion/agricultura), rediseño del 22-dic. Jorge: «vamos a mejorar también
// /seccion/agricultura, vamos a hacer algo espectacular», tras Sucesos y Cultura.
//
// Campo y agua: la última pieza abre a dos aguas —la foto y, al lado, el titular entero sobre el
// verde del olivo—, cuatro más en «Lo más reciente», los asuntos del agua que más se repiten en los
// titulares —con su línea de tiempo— y el archivo año a año colgado de la acequia. Cada pieza dice
// dónde y cuándo (solo la fecha). La publicidad: las ocho centrales en orden y, bajo 1.280 px, las
// de las bandas intercaladas entre las filas en vez de las once seguidas al final.
// Uso: node --test scripts/probar-agricultura.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  RECIENTES,
  repartoDeAgricultura,
  asuntosDe,
  piezasDelFiltro,
  lineaDeTiempo,
  MINIMO_POR_ASUNTO,
} from '../src/lib/campoYAgua.ts';
import { planDeAnunciosEntreBloques } from '../src/lib/anunciosEntreBloques.ts';

/* ── El reparto ────────────────────────────────────────────────────────── */

test('la portada, cuatro en «Lo más reciente» y el resto al archivo, sin saltarse ninguna', () => {
  assert.equal(RECIENTES, 4);
  const piezas = Array.from({ length: 20 }, (_, i) => i);
  const r = repartoDeAgricultura(piezas);
  assert.equal(r.portada, 0);
  assert.deepEqual(r.recientes, [1, 2, 3, 4]);
  assert.deepEqual(r.archivo, piezas.slice(5));
  assert.deepEqual(Object.values(repartoDeAgricultura([0, 1])), [0, [1], []]);
  assert.equal(repartoDeAgricultura([]).portada, undefined);
});

/* ── Los asuntos del agua ──────────────────────────────────────────────── */

// Titulares reales de la sección (22-dic), con el pueblo que les da el gestor.
const REALES = [
  ['Regantes de la comarca anuncian querella contra la presidenta de Explotación del Tajo', []],
  ['El alcalde de Antas pide al Gobierno agua de un Tajo desbordado y un mes después le responden por peteneras', ['antas']],
  ['El comienzo del recorte a la mitad del trasvase Tajo-Segura cumple dos años de letargo', []],
  ['2021: El año del hachazo al trasvase del Tajo', []],
  ['La desaladora de la vergüenza se construyó en zona inundable para salvaguardar intereses urbanísticos', ['cuevas-del-almanzora']],
  ['Desaladora de la «vergüenza»: Una obra de «emergencia» sin hacer 13 años después de su inundación', ['cuevas-del-almanzora']],
  ['Resumen de un desatino: «La desaladora de la vergüenza es un despropósito continuo”', []],
  ['La SAT de Antas dará agua a sus socios de Jauro afectados por el precinto de pozos', ['antas']],
  ['“Creeré en la inocencia de mis vecinos investigados por presunta sobreexplotación de pozos hasta que se demuestre lo contrario”', ['antas']],
  ['El denunciante de los pozos sobreexplotados en Antas también está siendo investigado', ['antas']],
  ['Abiertas las compuertas del trasvase del Negratín para transferir 45 Hm³ al Almanzora', []],
  ['La agricultura comarcal celebra la reactivación del trasvase de El Negratín tras cinco años de sequía', []],
  ['MALA NOTICIA: Las lluvias del invierno no reaniman al embalse del Negratín', []],
  ['Acuamed: El Gobierno construirá y pagará la desaladora Bajo Almanzora II', []],
  ['La desaladora Bajo Almanzora II no estará en marcha antes del 2028', []],
  // Las que no son de ningún asunto, aunque se le parezcan.
  ['Galasa redacta el proyecto para conectar Pulpí con la desaladora de Águilas', ['pulpi']],
  ['Los jornaleros vuelven al tajo tras las lluvias', []],
  ['Huércal Overa abre dos pozos nuevos para el riego', ['huercal-overa']],
].map(([title, pueblos], n) => ({
  slug: `r${n}`,
  title,
  pueblos,
  publishedAt: new Date(Date.parse('2026-11-12T10:00:00Z') - n * 20 * 86400e3).toISOString(),
}));
const pueblosDe = (p) => p.pueblos;

test('los asuntos salen de los titulares, y solo con tres piezas o más', () => {
  assert.equal(MINIMO_POR_ASUNTO, 3);
  const asuntos = asuntosDe(REALES, pueblosDe);
  const resumen = Object.fromEntries(asuntos.map((a) => [a.nombre, a.piezas.map((p) => p.slug)]));
  assert.deepEqual(resumen, {
    'Trasvase Tajo-Segura': ['r0', 'r1', 'r2', 'r3'],
    'La desaladora de la vergüenza': ['r4', 'r5', 'r6'],
    'Los pozos de Antas': ['r7', 'r8', 'r9'],
    'El trasvase del Negratín': ['r10', 'r11', 'r12'],
  });
  // Bajo Almanzora II tiene dos: no llega. El «tajo» de los jornaleros, la desaladora de Águilas y
  // los pozos de Huércal Overa no son de ningún asunto.
  assert.deepEqual(asuntos.map((a) => a.clave), ['trasvase-tajo', 'desaladora-verguenza', 'pozos-antas', 'negratin']);
});

test('los asuntos, del que más piezas tiene al que menos; a igualdad, el más reciente antes', () => {
  const asuntos = asuntosDe(REALES, pueblosDe);
  for (let i = 1; i < asuntos.length; i++) {
    const [a, b] = [asuntos[i - 1], asuntos[i]];
    assert.ok(
      a.piezas.length > b.piezas.length || (a.piezas.length === b.piezas.length && a.piezas[0].publishedAt >= b.piezas[0].publishedAt),
      `${a.nombre} antes que ${b.nombre}`
    );
  }
});

test('el filtro: por asunto o por pueblo, de todas las piezas; sin filtro, ninguna se pierde', () => {
  assert.deepEqual(piezasDelFiltro(REALES, { tipo: 'asunto', clave: 'pozos-antas' }, pueblosDe).map((p) => p.slug), ['r7', 'r8', 'r9']);
  assert.deepEqual(piezasDelFiltro(REALES, { tipo: 'pueblo', clave: 'antas' }, pueblosDe).map((p) => p.slug), ['r1', 'r7', 'r8', 'r9']);
  assert.equal(piezasDelFiltro(REALES, null, pueblosDe).length, REALES.length);
  assert.deepEqual(piezasDelFiltro(REALES, { tipo: 'asunto', clave: 'no-existe' }, pueblosDe), []);
});

test('la línea de tiempo: veinticuatro meses hasta el último, con las anteriores contadas aparte', () => {
  const linea = lineaDeTiempo(
    ['2026-11-12T10:00:00Z', '2026-11-03T10:00:00Z', '2025-01-20T10:00:00Z', '2024-12-01T10:00:00Z', '2022-01-02T10:00:00Z'],
    '2026-11'
  );
  // De diciembre de 2024 a noviembre de 2026: noviembre de 2026 es el último mes, en el centro de su tramo.
  assert.deepEqual(linea.marcas.map((m) => Math.round(m * 1000)), [979, 979, 63, 21]);
  assert.equal(linea.anteriores, 1, 'la de 2022 se cuenta, no se pinta');
  assert.deepEqual(linea.anios, [
    { anio: '2025', donde: 1 / 24 },
    { anio: '2026', donde: 13 / 24 },
  ]);
  // El mes va en la hora de Madrid: la medianoche del 1 de diciembre allí es aún noviembre en UTC.
  assert.deepEqual(lineaDeTiempo(['2024-11-30T23:30:00Z'], '2026-11').marcas.map((m) => Math.round(m * 1000)), [21]);
});

/* ── La publicidad ─────────────────────────────────────────────────────── */

// La sección hoy: 71 piezas → portada, 4 recientes y el archivo; al cargar se ven 30 filas.
const HOY = { destacadas: 4, filas: 30, laterales: 11, centrales: 8 };

test('con la sección de hoy salen los diecinueve, y los ocho centrales entre las noticias', () => {
  const plan = planDeAnunciosEntreBloques(HOY);
  const movil = [...plan.movil.values(), ...plan.movilSobrantes].sort((a, b) => a - b);
  const centro = [...plan.centro.values(), ...plan.centroSobrantes].sort((a, b) => a - b);
  assert.deepEqual(movil, [...Array(11).keys()], 'los de las bandas');
  assert.deepEqual(centro, [...Array(8).keys()], 'los centrales');
  assert.equal(plan.centro.size, 8, 'los ocho, cada uno en su sitio');
  assert.ok(plan.movil.size >= 7, `en el móvil, entre las filas y no al final: ${plan.movil.size}`);
  for (const sitio of plan.movil.keys()) assert.equal(plan.centro.has(sitio), false, `dos anuncios en ${sitio}`);
});

/* ── La página pintada ─────────────────────────────────────────────────── */

const salida = new URL('../node_modules/.cache/probar-agricultura/SeccionAgricultura.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/SeccionAgricultura.tsx', import.meta.url).pathname],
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
const { SeccionAgricultura } = await import(`${salida.href}?${Date.now()}`);

const LUGARES = [['Antas', 'antas'], ['Cuevas del Almanzora', 'cuevas-del-almanzora'], ['Huércal Overa', 'huercal-overa'], [undefined]];
const titularDe = (n) =>
  n % 5 === 1
    ? `Los regantes vuelven a pedir agua del trasvase Tajo-Segura, pieza ${n}`
    : n % 7 === 2
      ? `La desaladora de la vergüenza sigue sin funcionar, pieza ${n}`
      : `Titular de agricultura número ${n}, con todas sus palabras hasta el final`;
const pieza = (n, cambios = {}) => {
  const [lugar, slug] = LUGARES[n % LUGARES.length];
  return {
    id: `a${n}`,
    slug: `a${n}`,
    href: `/a${n}/`,
    title: titularDe(n),
    subtitle: `Entradilla de la pieza ${n}.`,
    category: 'agricultura',
    categoryLabel: 'Agricultura',
    author: 'Redacción',
    // Una cada doce días hacia atrás, a media tarde: las 35 a la vista cruzan meses y llegan a 2025.
    publishedAt: new Date(Date.parse('2026-11-12T16:51:00Z') - n * 12 * 86400e3).toISOString(),
    fechaCorta: 'x',
    imageUrl: `/foto-${n}.jpg`,
    tags: [],
    lugar,
    _pueblo: slug,
    ...cambios,
  };
};
const PIEZAS = Array.from({ length: 71 }, (_, n) => pieza(n));
const municipiosDe = (piezas) =>
  Object.fromEntries(piezas.map((p) => [p.slug, p._pueblo ? [{ slug: p._pueblo, nombre: p.lugar }] : []]));
const pintar = (piezas) =>
  renderToStaticMarkup(
    React.createElement(SeccionAgricultura, { piezas, municipios: municipiosDe(piezas), nombreSeccion: 'Agricultura', descripcion: null })
  );
const html = pintar(PIEZAS);
const de = (n) => html.indexOf(`href="/a${n}/"`);
const bloque = (nombre) => html.indexOf(`data-bloque="${nombre}"`);

test('pintada: la portada, las cuatro recientes y treinta filas del archivo, una vez y en su orden', () => {
  const vistas = 1 + 4 + 30;
  for (let n = 0; n < vistas; n++) {
    assert.ok(de(n) > -1, `falta la ${n}`);
    assert.equal(html.split(`href="/a${n}/"`).length, 2, `la ${n}, repetida`);
  }
  for (let n = 1; n < vistas; n++) assert.ok(de(n) > de(n - 1), `la ${n} antes que la ${n - 1}`);
  assert.equal(de(vistas), -1, 'las demás esperan a «Mostrar más»');
  assert.match(html, /Mostrar más/);
});

test('pintada: la cabecera, la portada, lo más reciente, los asuntos y el archivo, por ese orden', () => {
  const h1 = html.indexOf('<h1');
  assert.ok(h1 > -1 && h1 < bloque('portada'), 'el h1, encima de la portada');
  assert.match(html.slice(h1, html.indexOf('</h1>')), />Agricultura$/);
  assert.ok(
    bloque('portada') < bloque('recientes') && bloque('recientes') < bloque('asuntos') && bloque('asuntos') < bloque('archivo'),
    'el orden de los bloques'
  );
  assert.ok(de(0) > bloque('portada') && de(0) < bloque('recientes'), 'la última pieza abre la portada');
  assert.match(html, />Lo más reciente</);
  assert.ok((html.match(/data-anio="/g) ?? []).length >= 2, 'el archivo, por años');
  assert.ok((html.match(/data-mes="/g) ?? []).length >= 4, 'y dentro, por meses');
});

test('pintada: los asuntos, con su recuento de todo el archivo y sin pulsar; y los pueblos', () => {
  const asuntos = html.slice(bloque('asuntos'), bloque('archivo'));
  const tajo = PIEZAS.filter((p) => /Tajo/.test(p.title)).length;
  assert.match(asuntos, />Trasvase Tajo-Segura</);
  assert.match(asuntos, new RegExp(`>${tajo}<`), `las ${tajo} del Tajo, no solo las cargadas a la vista`);
  assert.match(asuntos, />La desaladora de la vergüenza</);
  assert.doesNotMatch(asuntos, /aria-pressed="true"/, 'ninguno pulsado al llegar');
  assert.match(asuntos, />Antas</, 'los pueblos');
  assert.doesNotMatch(asuntos, /<a /, 'los asuntos filtran aquí, no llevan a otra página');
});

test('pintada: cada pieza dice dónde y cuándo, solo con la fecha', () => {
  const vistas = 35;
  const tiempos = [...html.matchAll(/<time [^>]*datetime="([^"]+)"/gi)].map((m) => m[1]);
  assert.equal(new Set(tiempos).size, vistas, 'un <time> por pieza a la vista');
  assert.match(html, /12 nov 2026/, 'la fecha de la portada');
  const texto = html.replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(texto, /\b\d{1,2}:\d{2}\b/, 'ninguna hora a la vista (Jorge, 22-dic)');
  assert.match(html, />Huércal Overa</);
  assert.match(html, />Cuevas del Almanzora</);
});

test('pintada: entradilla en la portada y en lo más reciente; titulares enteros', () => {
  for (let n = 0; n <= 4; n++) assert.match(html, new RegExp(`Entradilla de la pieza ${n}\\.`), `la ${n}`);
  for (const [, clases] of html.matchAll(/<h[1-3][^>]*class="([^"]*)"/g)) {
    assert.doesNotMatch(clases, /line-clamp|truncate/, clases);
  }
  for (const [, clases] of html.matchAll(/class="([^"]*line-clamp-\d[^"]*)"/g)) {
    assert.doesNotMatch(clases, /(^|\s)([\w@-]+:)?(block|flex|grid|inline)(\s|$)/, clases);
  }
});

test('pintada: una portada sin foto sigue siendo portada, con su titular', () => {
  const sinFoto = pintar([pieza(0, { imageUrl: '/img/placeholder-almeria.svg' }), ...PIEZAS.slice(1, 6)]);
  const portada = sinFoto.slice(sinFoto.indexOf('data-bloque="portada"'), sinFoto.indexOf('data-bloque="recientes"'));
  assert.doesNotMatch(portada, /<img/, 'sin la foto de respaldo');
  assert.match(portada, /Titular de agricultura número 0/);
});

test('pintada: sin piezas, un aviso y nada más', () => {
  assert.match(pintar([]), /Todavía no hay piezas en esta sección/);
});
