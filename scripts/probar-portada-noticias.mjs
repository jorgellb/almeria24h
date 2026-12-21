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
import { noticiasDelBloque, planDeAnunciosDePortada } from '../src/lib/portadaNoticias.ts';

const S = 'seccion';
const D = 'destacado';
/** La portada del 21-dic: Agricultura, Turismo, Mancomunidad, Sucesos, Cultura, Entrevistas, Actividades, Opinión y Fiestas. */
const HOY = [S, S, D, S, S, D, S, D, D];
/** La misma sin Turismo ni Actividades, que es lo que pasa si no tienen nada reciente. */
const SIN_DOS = [S, D, S, S, D, D, D];

/** Cada campaña sale una vez y solo una, con sitio propio o al final. */
function todasUnaVez(plan, laterales, centrales) {
  const movil = [...plan.movil.values(), ...plan.movilSobrantes].sort((a, b) => a - b);
  const centro = [...plan.centro.values(), ...plan.centroSobrantes].sort((a, b) => a - b);
  assert.deepEqual(movil, [...Array(laterales).keys()], 'huecos de banda en el móvil');
  assert.deepEqual(centro, [...Array(centrales).keys()], 'campañas del carril central');
}

test('con la portada de hoy salen las once de las bandas y las ocho del centro, cada una en su sitio', () => {
  const plan = planDeAnunciosDePortada({ tramos: 3, tramoDelEscaparate: 1, elementos: HOY, laterales: 11, centrales: 8 });
  todasUnaVez(plan, 11, 8);
  assert.deepEqual(plan.movilSobrantes, []);
  assert.deepEqual(plan.centroSobrantes, []);
});

test('sin Turismo ni Actividades en portada tampoco se pierde ninguna campaña', () => {
  const plan = planDeAnunciosDePortada({ tramos: 3, tramoDelEscaparate: 1, elementos: SIN_DOS, laterales: 11, centrales: 8 });
  todasUnaVez(plan, 11, 8);
  assert.deepEqual(plan.movilSobrantes, []);
  assert.deepEqual(plan.centroSobrantes, []);
});

test('con una portada mínima, lo que no tiene sitio sale al final en vez de perderse', () => {
  const plan = planDeAnunciosDePortada({ tramos: 1, tramoDelEscaparate: 1, elementos: [D, D], laterales: 11, centrales: 8 });
  todasUnaVez(plan, 11, 8);
  assert.ok(plan.movilSobrantes.length > 0);
  assert.ok(plan.centroSobrantes.length > 0);
});

test('detrás de Comercial Vera no se pone otro anuncio', () => {
  const plan = planDeAnunciosDePortada({ tramos: 3, tramoDelEscaparate: 1, elementos: HOY, laterales: 11, centrales: 8 });
  assert.equal(plan.movil.has('tramo:1'), false);
  assert.equal(plan.centro.has('tramo:1'), false);
});

test('el móvil empieza tras la apertura y sigue el orden de la página: bloque de noticias y después secciones y bandas', () => {
  const plan = planDeAnunciosDePortada({ tramos: 3, tramoDelEscaparate: 1, elementos: HOY, laterales: 11, centrales: 8 });
  assert.deepEqual([...plan.movil.entries()].slice(0, 6), [
    ['apertura', 0], ['tramo:2', 1], ['tramo:3', 2], ['mitad:0', 3], ['fin:0', 4], ['mitad:1', 5],
  ]);
  // Las bandas destacadas también llevan el suyo detrás.
  assert.equal(plan.movil.get('tras:2'), 7);
});

test('el carril central se reparte por toda la portada, empezando dentro del bloque de noticias y en orden', () => {
  const plan = planDeAnunciosDePortada({ tramos: 3, tramoDelEscaparate: 1, elementos: HOY, laterales: 11, centrales: 8 });
  const sitios = [...plan.centro.keys()];
  assert.equal(sitios[0], 'tramo:2');
  assert.ok(sitios.filter((s) => s.startsWith('tras:')).length >= 5, `repartido por las secciones: ${sitios}`);
  assert.deepEqual([...plan.centro.values()], [0, 1, 2, 3, 4, 5, 6, 7]);
  // Con sitio de sobra, nada va pegado al pie detrás del último bloque.
  assert.equal(plan.centro.has(`tras:${HOY.length - 1}`), false);
});

test('sin campañas no se reserva ningún sitio', () => {
  const plan = planDeAnunciosDePortada({ tramos: 3, tramoDelEscaparate: 1, elementos: HOY, laterales: 0, centrales: 0 });
  assert.equal(plan.movil.size + plan.centro.size + plan.movilSobrantes.length + plan.centroSobrantes.length, 0);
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

test('con tan pocas noticias que no hay bloque, ningún anuncio espera detrás de un tramo que no se pinta', () => {
  const plan = planDeAnunciosDePortada({ tramos: 0, tramoDelEscaparate: null, elementos: HOY, laterales: 11, centrales: 8 });
  todasUnaVez(plan, 11, 8);
  assert.deepEqual([...plan.movil.keys(), ...plan.centro.keys()].filter((s) => s.startsWith('tramo:')), []);
});
