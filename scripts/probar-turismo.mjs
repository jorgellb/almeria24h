// Turismo (/seccion/turismo), rediseño del 22-dic. Jorge: «algo también muy chulo en
// /seccion/turismo», tras Sucesos, Cultura y Agricultura.
//
// La guía del Levante. La última pieza abre como una postal —la foto grande y, encima, el pueblo—,
// cuatro más en «Lo más reciente», el mapa de la comarca con un círculo por pueblo del tamaño de
// sus piezas —al elegir uno, el archivo enseña solo las suyas— y el archivo por temporadas, que es
// como se mueve el turismo: la Semana Santa y las banderas azules en primavera, la ocupación en
// verano. Cada pieza dice dónde y cuándo (solo la fecha). La publicidad: las ocho centrales en
// orden y, bajo 1.280 px, las de las bandas intercaladas entre las filas en vez de al final.
// Uso: node --test scripts/probar-turismo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  RECIENTES,
  repartoDeTurismo,
  temporadaDe,
  destinosDe,
  piezasDelDestino,
  pinesDelMapa,
  ENCUADRE,
} from '../src/lib/guiaDelLevante.ts';
import { agruparPorPeriodo } from '../src/lib/ordenEditorial.ts';
import { planDeAnunciosEntreBloques } from '../src/lib/anunciosEntreBloques.ts';
import { MUNICIPIOS_LEVANTE } from '../src/data/levante.ts';

/* ── El reparto ────────────────────────────────────────────────────────── */

test('la postal, cuatro en «Lo más reciente» y el resto al archivo, sin saltarse ninguna', () => {
  assert.equal(RECIENTES, 4);
  const piezas = Array.from({ length: 12 }, (_, i) => i);
  const r = repartoDeTurismo(piezas);
  assert.equal(r.portada, 0);
  assert.deepEqual(r.recientes, [1, 2, 3, 4]);
  assert.deepEqual(r.archivo, piezas.slice(5));
  assert.equal(repartoDeTurismo([]).portada, undefined);
});

/* ── Las temporadas ────────────────────────────────────────────────────── */

test('la temporada de una fecha, con el invierno a caballo entre dos años', () => {
  assert.deepEqual(temporadaDe('2026-04-06T10:00:00Z'), { clave: '2026-0', nombre: 'Primavera', anios: '2026' });
  assert.deepEqual(temporadaDe('2026-07-16T10:00:00Z'), { clave: '2026-1', nombre: 'Verano', anios: '2026' });
  assert.deepEqual(temporadaDe('2026-09-28T10:00:00Z'), { clave: '2026-2', nombre: 'Otoño', anios: '2026' });
  assert.deepEqual(temporadaDe('2026-12-13T10:00:00Z'), { clave: '2026-3', nombre: 'Invierno', anios: '2026-2027' });
  assert.deepEqual(temporadaDe('2026-01-26T10:00:00Z'), { clave: '2025-3', nombre: 'Invierno', anios: '2025-2026' });
});

test('la temporada se cuenta en hora de Madrid: la última noche del mes ya es la siguiente', () => {
  assert.equal(temporadaDe('2026-05-31T22:30:00Z').nombre, 'Verano', '1 de junio a las 00:30 en Madrid');
  assert.equal(temporadaDe('2026-02-28T23:30:00Z').nombre, 'Primavera', '1 de marzo a las 00:30 en Madrid');
  assert.equal(temporadaDe('2025-11-30T23:30:00Z').clave, '2025-3', '1 de diciembre: invierno de 2025-2026');
});

// Las fechas de las 69 piezas de la sección el 22-dic, en el orden de la redacción.
const FECHAS_REALES = `2026-12-13 2026-12-10 2026-11-16 2026-11-10 2026-10-30 2026-10-09 2026-09-28 2026-09-14 2026-08-20
2026-08-10 2026-08-05 2026-07-29 2026-07-22 2026-07-21 2026-07-15 2026-07-16 2026-07-07 2026-06-30 2026-06-29 2026-06-11
2026-06-10 2026-05-29 2026-05-27 2026-05-21 2026-05-13 2026-05-07 2026-05-07 2026-05-07 2026-05-06 2026-05-05 2026-05-05
2026-04-24 2026-04-20 2026-04-10 2026-04-06 2026-03-30 2026-03-25 2026-03-25 2026-03-20 2026-03-17 2026-03-12 2026-03-06
2026-03-05 2026-02-18 2026-02-17 2026-02-14 2026-01-26 2026-02-07 2026-01-23 2026-01-22 2025-12-18 2025-11-11 2025-11-05
2025-11-04 2025-10-21 2025-07-23 2025-06-25 2025-05-01 2025-04-27 2025-04-23 2025-04-14 2025-04-14 2025-04-14 2025-04-11
2025-04-09 2025-04-09 2025-04-08 2025-04-07 2025-03-17`
  .split(/\s+/)
  .map((d) => `${d}T10:00:00Z`);

test('con la sección de hoy: ocho temporadas, de la más reciente a la más antigua', () => {
  assert.equal(FECHAS_REALES.length, 69);
  const grupos = agruparPorPeriodo(FECHAS_REALES, (f) => temporadaDe(f).clave);
  assert.deepEqual(
    grupos.map((g) => `${temporadaDe(g.piezas[0]).nombre} ${temporadaDe(g.piezas[0]).anios}: ${g.piezas.length}`),
    [
      'Invierno 2026-2027: 2',
      'Otoño 2026: 6',
      'Verano 2026: 13',
      'Primavera 2026: 22',
      'Invierno 2025-2026: 8',
      'Otoño 2025: 4',
      'Verano 2025: 2',
      'Primavera 2025: 12',
    ]
  );
});

/* ── Los destinos ──────────────────────────────────────────────────────── */

const M = {
  vera: { slug: 'vera', nombre: 'Vera' },
  garrucha: { slug: 'garrucha', nombre: 'Garrucha' },
  pulpi: { slug: 'pulpi', nombre: 'Pulpí' },
  mojacar: { slug: 'mojacar', nombre: 'Mojácar' },
};
const CON_PUEBLOS = [
  { id: 1, pueblos: [M.vera] },
  { id: 2, pueblos: [M.garrucha, M.vera] },
  { id: 3, pueblos: [M.pulpi] },
  { id: 4, pueblos: [] },
  { id: 5, pueblos: [M.garrucha] },
  { id: 6, pueblos: [M.mojacar] },
];

test('los destinos: cada pieza cuenta en todos sus pueblos; del que más tiene al que menos, y a igualdad por nombre', () => {
  assert.deepEqual(destinosDe(CON_PUEBLOS, (p) => p.pueblos), [
    { slug: 'garrucha', nombre: 'Garrucha', cuenta: 2 },
    { slug: 'vera', nombre: 'Vera', cuenta: 2 },
    { slug: 'mojacar', nombre: 'Mojácar', cuenta: 1 },
    { slug: 'pulpi', nombre: 'Pulpí', cuenta: 1 },
  ]);
});

test('elegir un destino: todas sus piezas, también las que comparte con otro pueblo', () => {
  const slugs = (p) => p.pueblos.map((m) => m.slug);
  assert.deepEqual(piezasDelDestino(CON_PUEBLOS, 'vera', slugs).map((p) => p.id), [1, 2]);
  assert.deepEqual(piezasDelDestino(CON_PUEBLOS, 'turre', slugs), []);
});

/* ── El mapa ───────────────────────────────────────────────────────────── */

// Los destinos de la sección el 22-dic.
const DESTINOS_HOY = [
  ['vera', 'Vera', 23],
  ['mojacar', 'Mojácar', 17],
  ['cuevas-del-almanzora', 'Cuevas del Almanzora', 11],
  ['antas', 'Antas', 9],
  ['garrucha', 'Garrucha', 7],
  ['pulpi', 'Pulpí', 7],
  ['carboneras', 'Carboneras', 6],
  ['bedar', 'Bédar', 3],
  ['los-gallardos', 'Los Gallardos', 2],
  ['mancomunidad', 'Mancomunidad', 2],
  ['huercal-overa', 'Huércal Overa', 1],
  ['lubrin', 'Lubrín', 1],
].map(([slug, nombre, cuenta]) => ({ slug, nombre, cuenta }));

// El mapa en el móvil más estrecho que se mide: 390 px menos los 16 de cada lado.
const ANCHO_MOVIL = 358;
const ALTO_MOVIL = (ANCHO_MOVIL * ENCUADRE.alto) / ENCUADRE.ancho;
const sePisan = (pines) => {
  const choques = [];
  for (let i = 0; i < pines.length; i++) {
    for (let j = i + 1; j < pines.length; j++) {
      const [a, b] = [pines[i], pines[j]];
      const dx = ((a.x - b.x) / 100) * ANCHO_MOVIL;
      const dy = ((a.y - b.y) / 100) * ALTO_MOVIL;
      if (Math.hypot(dx, dy) < a.diametro / 2 + b.diametro / 2 + 2) choques.push(`${a.slug}–${b.slug}`);
    }
  }
  return choques;
};

test('el mapa: un círculo por pueblo con piezas; la Mancomunidad no es un sitio y va solo en la lista', () => {
  const pines = pinesDelMapa(DESTINOS_HOY);
  assert.deepEqual(pines.map((p) => p.slug).sort(), DESTINOS_HOY.map((d) => d.slug).filter((s) => s !== 'mancomunidad').sort());
  // «Huércal Overa» en el gestor, «Huércal-Overa» en el mapa: es el mismo término.
  assert.equal(pines.find((p) => p.slug === 'huercal-overa')?.codigo, '04053');
});

test('el círculo crece con las piezas, y el de una sola se puede tocar', () => {
  const pines = pinesDelMapa(DESTINOS_HOY);
  const d = Object.fromEntries(pines.map((p) => [p.slug, p.diametro]));
  assert.equal(Math.max(...pines.map((p) => p.diametro)), d.vera);
  assert.ok(d.vera > d.mojacar && d.mojacar > d.antas && d.antas > d.bedar && d.bedar > d.lubrin);
  assert.ok(d.lubrin >= 22, `un círculo de ${d.lubrin} px es difícil de tocar`);
});

test('con las piezas de hoy, ningún círculo pisa a otro en el móvil', () => {
  const pines = pinesDelMapa(DESTINOS_HOY);
  for (const p of pines) {
    assert.ok(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100, `${p.slug} fuera del mapa: ${p.x}, ${p.y}`);
  }
  assert.deepEqual(sePisan(pines), []);
});

test('si mañana escriben de cualquiera de los catorce municipios, cabe en el mapa sin pisar a nadie', () => {
  const todos = MUNICIPIOS_LEVANTE.map((m) => ({
    slug: m.nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    nombre: m.nombre,
    cuenta: 1,
  }));
  const pines = pinesDelMapa(todos);
  assert.equal(pines.length, 14);
  for (const p of pines) {
    const mx = (p.diametro / 2 / ANCHO_MOVIL) * 100;
    const my = (p.diametro / 2 / ALTO_MOVIL) * 100;
    assert.ok(p.x - mx > 0 && p.x + mx < 100 && p.y - my > 0 && p.y + my < 100, `${p.slug} se sale del mapa`);
  }
  assert.deepEqual(sePisan(pines), []);
});

/* ── La publicidad ─────────────────────────────────────────────────────── */

// La sección hoy: 69 piezas → postal, 4 recientes y el archivo; al cargar se ven 30 filas.
const HOY = { destacadas: 4, filas: 30, laterales: 11, centrales: 8 };

test('con la sección de hoy salen los diecinueve, y en el móvil entre las filas y no al final', () => {
  const plan = planDeAnunciosEntreBloques(HOY);
  const movil = [...plan.movil.values(), ...plan.movilSobrantes].sort((a, b) => a - b);
  const centro = [...plan.centro.values(), ...plan.centroSobrantes].sort((a, b) => a - b);
  assert.deepEqual(movil, [...Array(11).keys()], 'los de las bandas');
  assert.deepEqual(centro, [...Array(8).keys()], 'los centrales');
  assert.equal(plan.centro.size, 8);
  assert.ok(plan.movil.size >= 7, `entre las filas: ${plan.movil.size}`);
});

/* ── La página pintada ─────────────────────────────────────────────────── */

const salida = new URL('../node_modules/.cache/probar-turismo/SeccionTurismo.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/SeccionTurismo.tsx', import.meta.url).pathname],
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
const { SeccionTurismo } = await import(`${salida.href}?${Date.now()}`);

const LUGARES = [
  ['Vera', [M.vera]],
  ['Mojácar', [M.mojacar]],
  ['Garrucha y Vera', [M.garrucha, M.vera]],
  [undefined, [{ slug: 'mancomunidad', nombre: 'Mancomunidad' }]],
  [undefined, []],
];
const pieza = (n, cambios = {}) => {
  const [lugar, pueblos] = LUGARES[n % LUGARES.length];
  return {
    id: `t${n}`,
    slug: `t${n}`,
    href: `/t${n}/`,
    title: `Titular de turismo número ${n}, con todas sus palabras hasta el final`,
    subtitle: `Entradilla de la pieza ${n}.`,
    category: 'turismo',
    categoryLabel: 'Turismo',
    author: 'Redacción',
    // Una cada nueve días hacia atrás, a media tarde: las 35 a la vista cruzan cinco temporadas.
    publishedAt: new Date(Date.parse('2026-12-13T16:51:00Z') - n * 9 * 86400e3).toISOString(),
    fechaCorta: 'x',
    imageUrl: `/foto-${n}.jpg`,
    tags: [],
    lugar,
    _pueblos: pueblos,
    ...cambios,
  };
};
const PIEZAS = Array.from({ length: 69 }, (_, n) => pieza(n));
const pintar = (piezas) =>
  renderToStaticMarkup(
    React.createElement(SeccionTurismo, {
      piezas,
      municipios: Object.fromEntries(piezas.map((p) => [p.slug, p._pueblos])),
      nombreSeccion: 'Turismo',
      descripcion: null,
    })
  );
const html = pintar(PIEZAS);
const de = (n) => html.indexOf(`href="/t${n}/"`);
const bloque = (nombre) => html.indexOf(`data-bloque="${nombre}"`);
const trozo = (nombre) => {
  const desde = bloque(nombre);
  const hasta = html.indexOf('data-bloque=', desde + 12);
  return html.slice(desde, hasta === -1 ? undefined : hasta);
};

test('pintada: la postal, las cuatro recientes y treinta filas del archivo, una vez y en su orden', () => {
  const vistas = 1 + 4 + 30;
  for (let n = 0; n < vistas; n++) {
    assert.ok(de(n) > -1, `falta la ${n}`);
    assert.equal(html.split(`href="/t${n}/"`).length, 2, `la ${n}, repetida`);
  }
  for (let n = 1; n < vistas; n++) assert.ok(de(n) > de(n - 1), `la ${n} antes que la ${n - 1}`);
  assert.equal(de(vistas), -1, 'las demás esperan a «Mostrar más»');
  assert.match(html, /Mostrar más/);
});

test('pintada: la cabecera, la postal, lo más reciente, el mapa y el archivo, por ese orden', () => {
  const orden = ['portada', 'recientes', 'mapa', 'archivo'].map(bloque);
  assert.ok(html.indexOf('<h1') > -1 && html.indexOf('<h1') < orden[0], 'el h1 primero');
  for (let i = 1; i < orden.length; i++) assert.ok(orden[i] > orden[i - 1], `el bloque ${i} fuera de su sitio`);
  const temporadas = html.match(/data-temporada="/g) ?? [];
  assert.ok(temporadas.length >= 4, `el archivo por temporadas: ${temporadas.length}`);
  for (const nombre of ['Invierno', 'Otoño', 'Verano', 'Primavera']) assert.match(trozo('archivo'), new RegExp(`>${nombre}<`));
});

test('pintada: la postal lleva el pueblo encima de la foto, y la foto se pide primero', () => {
  const postal = trozo('portada');
  assert.match(postal, /fetchPriority="high"|fetchpriority="high"/);
  assert.ok(postal.indexOf('>Vera<') > -1 && postal.indexOf('>Vera<') < postal.indexOf('<h2'), 'el pueblo, sobre la foto');
});

test('pintada: el mapa, con un círculo por pueblo y su recuento; la lista de destinos, con botones sin pulsar', () => {
  const mapa = trozo('mapa');
  assert.doesNotMatch(mapa, /<a /, 'el mapa no lleva a otra página');
  assert.match(mapa, /data-pin="vera"[^>]*>[\s\S]*?>28</, 'Vera, con sus veintiocho piezas');
  assert.match(mapa, /data-pin="garrucha"/);
  assert.doesNotMatch(mapa, /data-pin="mancomunidad"/, 'la Mancomunidad no es un sitio del mapa');
  const botones = mapa.match(/<button[^>]*aria-pressed="false"/g) ?? [];
  assert.equal(botones.length, 4, 'Vera, Mojácar, Mancomunidad y Garrucha');
  assert.match(mapa, />Mancomunidad</);
  assert.match(mapa, /loading="lazy"/, 'el relieve espera a que se llegue al mapa');
});

test('pintada: cada pieza dice dónde y cuándo, solo con la fecha; la Mancomunidad, como Mancomunidad', () => {
  const fechas = [...html.matchAll(/<time dateTime="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(fechas).size, 35, 'una fecha por pieza a la vista');
  assert.match(html, />13 dic 2026</);
  assert.doesNotMatch(html.replace(/dateTime="[^"]+"/g, ''), /\b\d{1,2}:\d{2}\b/, 'ninguna hora a la vista');
  assert.match(trozo('archivo'), />Garrucha y Vera</);
  assert.match(trozo('recientes'), />Mancomunidad</);
});

test('pintada: titulares enteros y entradillas en la postal y en lo más reciente', () => {
  for (const [, etiqueta, clases] of html.matchAll(/<(h[1-3])[^>]*class="([^"]*)"/g)) {
    assert.doesNotMatch(clases, /line-clamp|truncate/, `${etiqueta} recortado`);
  }
  assert.match(trozo('portada'), /Entradilla de la pieza 0\./);
  assert.match(trozo('recientes'), /Entradilla de la pieza 1\./);
});

test('pintada: una postal sin foto sigue siendo portada, con su pueblo y su titular', () => {
  const sinFoto = pintar([pieza(0, { imageUrl: '/img/placeholder-almeria.svg' }), ...PIEZAS.slice(1, 8)]);
  const desde = sinFoto.indexOf('data-bloque="portada"');
  const postal = sinFoto.slice(desde, sinFoto.indexOf('data-bloque=', desde + 12));
  assert.doesNotMatch(postal, /<img/);
  assert.match(postal, />Vera</);
  assert.match(postal, /Titular de turismo número 0,/);
});

test('pintada: sin piezas, un aviso y nada más', () => {
  const vacia = pintar([]);
  assert.match(vacia, /Todavía no hay piezas en esta sección/);
  assert.doesNotMatch(vacia, /data-bloque=/);
});
