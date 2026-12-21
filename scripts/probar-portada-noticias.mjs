// El bloque único de noticias de la portada y el sitio de cada anuncio
// (21-dic, el director: «las noticias deben estar agrupadas en un solo bloque»;
// Jorge: «la publicidad es importante que se despliegue correctamente»).
//
// Antes, los anuncios intercalados del móvil se iban gastando a ojo según se
// pintaba la portada: cada bloque de sección se llevaba dos. Con menos bloques
// en portada se habrían quedado campañas pagadas sin salir. Ahora se decide de
// antemano dónde va cada una y lo que no cabe sale igualmente al final.
// Uso: node --test scripts/probar-portada-noticias.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noticiasDelBloque, patronesDeLaPortada, planDeAnunciosDePortada } from '../src/lib/portadaNoticias.ts';

const S = 'seccion';
const D = 'destacado';
/** La portada de la noche del 21-dic: Agricultura, Turismo, Mancomunidad, Sucesos, Entrevistas, Opinión y Fiestas. */
const HOY = [S, S, D, S, D, D, D];
/** Con Cultura y Actividades de vuelta (cuando tengan dos noticias recientes). */
const CON_TODAS = [S, S, D, S, S, D, S, D, D];

/** Cada campaña sale una vez y solo una, con sitio propio o al final. */
function todasUnaVez(plan, laterales, centrales) {
  const movil = [...plan.movil.values(), ...plan.movilSobrantes].sort((a, b) => a - b);
  const centro = [...plan.centro.values(), ...plan.centroSobrantes].sort((a, b) => a - b);
  assert.deepEqual(movil, [...Array(laterales).keys()], 'huecos de banda en el móvil');
  assert.deepEqual(centro, [...Array(centrales).keys()], 'campañas del carril central');
}

for (const [nombre, elementos] of [['la portada de hoy', HOY], ['con todas las secciones', CON_TODAS]]) {
  test(`${nombre}: salen las once de las bandas y las ocho del centro, cada una en su sitio`, () => {
    const plan = planDeAnunciosDePortada({ patrones: 4, elementos, laterales: 11, centrales: 8 });
    todasUnaVez(plan, 11, 8);
    assert.deepEqual(plan.movilSobrantes, []);
    assert.deepEqual(plan.centroSobrantes, []);
  });
}

test('sin ninguna sección, cada campaña sale una vez: las que no caben, al final', () => {
  const plan = planDeAnunciosDePortada({ patrones: 4, elementos: [D, D, D, D], laterales: 11, centrales: 8 });
  todasUnaVez(plan, 11, 8);
  assert.deepEqual(plan.centroSobrantes, []);
});

test('con una portada mínima, lo que no tiene sitio sale al final en vez de perderse', () => {
  const plan = planDeAnunciosDePortada({ patrones: 0, elementos: [D], laterales: 11, centrales: 8 });
  todasUnaVez(plan, 11, 8);
  assert.ok(plan.movilSobrantes.length > 0);
  assert.ok(plan.centroSobrantes.length > 0);
});

// Jorge (21-dic, 23:25): «luego de Comercial Vera vienen 4 noticias y a partir de estas 4 noticias
// empieza a dibujarse la publicidad central […] a colocar la publicidad central en orden».
test('el carril central empieza tras las cuatro noticias de la apertura y sigue uno tras cada patrón, en orden', () => {
  const plan = planDeAnunciosDePortada({ patrones: 4, elementos: HOY, laterales: 11, centrales: 8 });
  const sitios = [...plan.centro.entries()];
  assert.deepEqual(sitios.slice(0, 5), [['apertura', 0], ['patron:1', 1], ['patron:2', 2], ['patron:3', 3], ['patron:4', 4]]);
  // Las que quedan, por las secciones y bandas, también en orden y sin pegarse al pie.
  assert.deepEqual(sitios.slice(5).map(([, n]) => n), [5, 6, 7]);
  assert.ok(sitios.slice(5).every(([sitio]) => sitio.startsWith('tras:')), String(sitios));
  assert.equal(plan.centro.has(`tras:${HOY.length - 1}`), false);
});

test('Comercial Vera es fijo: el reparto no lo conoce ni le guarda sitio', () => {
  const plan = planDeAnunciosDePortada({ patrones: 4, elementos: HOY, laterales: 11, centrales: 8 });
  const sitios = [...plan.movil.keys(), ...plan.centro.keys()];
  assert.equal(sitios.some((s) => /escaparate|vera|tramo/i.test(s)), false, String(sitios));
});

test('en el móvil, los de las bandas van en medio de cada patrón, sin pegarse a los del centro', () => {
  const plan = planDeAnunciosDePortada({ patrones: 4, elementos: HOY, laterales: 11, centrales: 8 });
  assert.deepEqual([...plan.movil.entries()].slice(0, 7), [
    ['medio:1', 0], ['medio:2', 1], ['medio:3', 2], ['medio:4', 3], ['mitad:0', 4], ['fin:0', 5], ['mitad:1', 6],
  ]);
  assert.equal(plan.movil.has('apertura'), false, 'tras la apertura ya va el primero del centro');
  // Las bandas destacadas también llevan el suyo detrás.
  assert.equal(plan.movil.get('tras:2'), 8);
});

test('con menos patrones a la vista no se reserva sitio en los que no se pintan', () => {
  const plan = planDeAnunciosDePortada({ patrones: 1, elementos: HOY, laterales: 11, centrales: 8 });
  todasUnaVez(plan, 11, 8);
  const sitios = [...plan.movil.keys(), ...plan.centro.keys()];
  assert.deepEqual(sitios.filter((s) => /^(patron|medio):[2-9]/.test(s)), []);
  assert.deepEqual([...plan.centro.keys()].slice(0, 2), ['apertura', 'patron:1']);
});

test('sin campañas no se reserva ningún sitio', () => {
  const plan = planDeAnunciosDePortada({ patrones: 4, elementos: HOY, laterales: 0, centrales: 0 });
  assert.equal(plan.movil.size + plan.centro.size + plan.movilSobrantes.length + plan.centroSobrantes.length, 0);
});

/* ── Los patrones del bloque ──────────────────────────────────────────── */

test('las noticias se reparten en patrones de cinco que van cambiando de diseño', () => {
  const piezas = Array.from({ length: 23 }, (_, i) => ({ id: `n${i}` }));
  const patrones = patronesDeLaPortada(piezas, 4);
  assert.deepEqual(patrones.map((p) => p.diseno), ['abridor', 'columnas', 'doble', 'rio']);
  assert.deepEqual(patrones.map((p) => p.piezas.length), [5, 5, 5, 5]);
  assert.deepEqual(patrones.flatMap((p) => p.piezas.map((x) => x.id)), piezas.slice(0, 20).map((x) => x.id), 'en el mismo orden, sin saltarse ninguna');
  // Al destapar más, el ciclo sigue; el último, corto, va en el que admite cualquier número.
  const todos = patronesDeLaPortada(piezas, 6);
  assert.deepEqual(todos.map((p) => p.diseno), ['abridor', 'columnas', 'doble', 'rio', 'rio']);
  assert.deepEqual(todos.map((p) => p.piezas.length), [5, 5, 5, 5, 3]);
  const cortos = patronesDeLaPortada(piezas.slice(0, 7), 4);
  assert.deepEqual(cortos.map((p) => [p.diseno, p.piezas.length]), [['abridor', 5], ['rio', 2]]);
  assert.deepEqual(patronesDeLaPortada([], 4), []);
});

/* ── Qué noticias entran en el bloque ─────────────────────────────────── */

const AHORA = Date.parse('2026-12-21T22:00:00Z');
const n = (id, fecha, extra = {}) => ({ id, category: 'noticias', publishedAt: fecha, ...extra });

test('el bloque va por fecha y hora, aunque «Ordenar» diga otra cosa', () => {
  const lista = [
    n('sotomayor', '2026-11-04T10:23:00Z', { orden: 5 }),
    n('tarde', '2026-12-21T19:17:00Z', { orden: 28 }),
    n('manana', '2026-12-21T09:55:00Z', { orden: 27 }),
    n('ayer', '2026-12-20T12:00:00Z', { orden: 30 }),
  ];
  assert.deepEqual(noticiasDelBloque(lista, new Set(), AHORA).map((a) => a.id), ['tarde', 'manana', 'ayer', 'sotomayor']);
});

test('entra la Mancomunidad; no entran Opinión, Entrevistas, lo que ya va arriba ni lo programado', () => {
  const lista = [
    n('apertura', '2026-12-21T10:00:00Z'),
    n('apoyo', '2026-12-21T09:00:00Z'),
    n('presa-romana', '2026-12-21T08:00:00Z', { category: 'mancomunidad' }),
    n('columna', '2026-12-21T07:00:00Z', { isOpinion: true }),
    n('columna-sin-marca', '2026-12-21T06:30:00Z', { category: 'opinion' }),
    n('entrevista', '2026-12-21T06:00:00Z', { category: 'entrevistas' }),
    n('manana-a-las-8', '2026-12-22T08:00:00Z'),
    n('sucesos', '2026-12-20T08:00:00Z', { category: 'sucesos' }),
  ];
  assert.deepEqual(
    noticiasDelBloque(lista, new Set(['apertura', 'apoyo']), AHORA).map((a) => a.id),
    ['presa-romana', 'sucesos']
  );
});
