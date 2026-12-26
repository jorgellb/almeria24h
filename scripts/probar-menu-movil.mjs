// Pruebas del menú del móvil «En antena» (src/lib/menuMovil.ts): cómo se reparte el
// menú del gestor entre secciones y servicios, y los textos de las tres casillas de
// abajo (agenda, tiempo e informativos).
// Uso: node --test scripts/probar-menu-movil.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  capitalizar,
  detalleAgenda,
  detalleInformativo,
  detalleTiempo,
  diaEnAlmeria,
  repartirMenu,
  resumenParaMenu,
} from '../src/lib/menuMovil.ts';

const MENU = [
  { id: 'noticias', label: 'NOTICIAS', href: '/seccion/noticias' },
  { id: 'turismo', label: 'TURISMO', href: '/seccion/turismo' },
  { id: 'mancomunidad', label: 'MANCOMUNIDAD', href: '/seccion/mancomunidad' },
  { id: 'agenda', label: 'AGENDA', href: '/agenda' },
  { id: 'opinion', label: 'OPINIÓN', href: '/seccion/opinion' },
  { id: 'tiempo', label: 'TIEMPO', href: '/tiempo' },
  { id: 'informativos', label: 'INFORMATIVOS', href: '/podcast' },
];

test('las secciones van arriba y lo que no es sección (agenda, tiempo, informativos) abajo, cada uno en el orden del gestor', () => {
  const { secciones, servicios } = repartirMenu(MENU);
  assert.deepEqual(secciones.map((s) => s.id), ['noticias', 'turismo', 'mancomunidad', 'opinion']);
  assert.deepEqual(servicios.map((s) => s.id), ['agenda', 'tiempo', 'informativos']);
});

/*
  22-dic: Jorge quitó Actividades del menú y en el móvil quedaron siete secciones,
  con un hueco al lado de Opinión. La Agenda —actos, ferias, conciertos: lo más
  parecido a lo que se fue, y en escritorio va justo detrás de Opinión— sube a
  cerrar la fila. Tiempo e Informativos se quedan abajo con su dato del día.
*/
test('con secciones impares, la Agenda sube al final de las secciones a cerrar la fila; abajo quedan Tiempo e Informativos', () => {
  const impar = MENU.filter((e) => e.id !== 'turismo');
  const { secciones, servicios } = repartirMenu(impar);
  assert.deepEqual(secciones.map((s) => s.id), ['noticias', 'mancomunidad', 'opinion', 'agenda']);
  assert.deepEqual(servicios.map((s) => s.id), ['tiempo', 'informativos']);
});

test('con secciones impares y sin Agenda en el menú no sube nada: Tiempo e Informativos son casillas con su dato', () => {
  const { secciones, servicios } = repartirMenu(MENU.filter((e) => e.id !== 'turismo' && e.id !== 'agenda'));
  assert.deepEqual(secciones.map((s) => s.id), ['noticias', 'mancomunidad', 'opinion']);
  assert.deepEqual(servicios.map((s) => s.id), ['tiempo', 'informativos']);
});

test('los nombres del gestor, en mayúsculas, se escriben como una palabra normal', () => {
  assert.equal(capitalizar('OPINIÓN'), 'Opinión');
  assert.equal(capitalizar('MANCOMUNIDAD'), 'Mancomunidad');
  assert.equal(capitalizar('SEMANA SANTA'), 'Semana santa');
  assert.equal(capitalizar('Turismo'), 'Turismo');
  assert.equal(capitalizar(''), '');
});

const EVENTOS = [
  { dia: '2026-12-18', hora: '19:00', diaFin: null },
  { dia: '2026-12-10', hora: null, diaFin: '2027-01-06' }, // ya en marcha: no es «el próximo»
  { dia: '2026-12-21', hora: '11:00', diaFin: null },
  { dia: '2026-12-20', hora: '20:00', diaFin: null },
  { dia: '2026-12-20', hora: '18:30', diaFin: null },
];
const EPISODIOS = [
  { tipo: 'agenda', titulo: 'Agenda Cultural', publicadoEn: '2026-12-18T18:49:39.000Z' },
  { tipo: 'informativo', titulo: 'Informativo 18/12/2026', publicadoEn: '2026-12-18T19:34:03.000Z' },
  { tipo: 'informativo', titulo: 'Informativo 17/12/2026', publicadoEn: '2026-12-17T19:30:00.000Z' },
];

test('el próximo acto es el primero que empieza desde hoy, por día y hora; lo que ya estaba en marcha no cuenta', () => {
  const r = resumenParaMenu(EVENTOS, EPISODIOS, '2026-12-19');
  assert.deepEqual(r.agenda, { dia: '2026-12-20', hora: '18:30' });
});

test('el informativo es el último informativo, no la última emisión (que puede ser la agenda cultural)', () => {
  const r = resumenParaMenu(EVENTOS, EPISODIOS, '2026-12-19');
  assert.deepEqual(r.informativo, { dia: '2026-12-18' });
  const desordenados = resumenParaMenu([], [EPISODIOS[2], EPISODIOS[1]], '2026-12-19');
  assert.equal(desordenados.informativo.dia, '2026-12-18', 'el más reciente aunque llegue detrás');
});

test('el informativo subido a la mañana siguiente lleva el día de su título, no el de la subida (26-dic)', () => {
  const r = resumenParaMenu([], [{ tipo: 'informativo', titulo: 'Informativo 01/12/2026', publicadoEn: '2026-12-02T08:45:00.000Z' }], '2026-12-02');
  assert.deepEqual(r.informativo, { dia: '2026-12-01' });
  // Sin fecha en el título, el día en Almería: a las 23:30 de UTC allí ya es el siguiente.
  const madrugada = resumenParaMenu([], [{ tipo: 'informativo', titulo: 'Informativo especial', publicadoEn: '2026-12-18T23:30:00.000Z' }], '2026-12-19');
  assert.deepEqual(madrugada.informativo, { dia: '2026-12-19' });
});

test('sin actos por venir ni informativos, cada casilla se queda sin dato (null), sin inventar', () => {
  const r = resumenParaMenu([{ dia: '2026-12-01', hora: '10:00', diaFin: null }], [{ tipo: 'agenda', titulo: 'Agenda', publicadoEn: '2026-12-18T18:00:00Z' }], '2026-12-19');
  assert.deepEqual(r, { agenda: null, informativo: null });
});

test('la casilla de la agenda: día y hora; «Hoy» si es hoy; sin hora, solo el día', () => {
  assert.equal(detalleAgenda({ dia: '2026-12-20', hora: '20:00' }, '2026-12-19'), '20 dic · 20:00');
  assert.equal(detalleAgenda({ dia: '2026-12-19', hora: '20:00' }, '2026-12-19'), 'Hoy · 20:00');
  assert.equal(detalleAgenda({ dia: '2027-01-05', hora: null }, '2026-12-19'), '5 ene');
  assert.equal(detalleAgenda({ dia: '2026-12-19', hora: null }, '2026-12-19'), 'Hoy');
  assert.equal(detalleAgenda({ dia: '2026-09-03', hora: '09:30' }, '2026-08-30'), '3 sept · 09:30');
});

test('la casilla de los informativos: el día de emisión, o nada si no se sabe', () => {
  assert.equal(detalleInformativo({ dia: '2026-12-18' }), 'Del 18 dic');
  assert.equal(detalleInformativo({ dia: null }), null);
  // Lo que Cloudflare tuviera guardado de la versión anterior no traía el día.
  assert.equal(detalleInformativo({ publicadoEn: '2026-12-18T19:34:03.000Z' }), null);
});

test('la casilla del tiempo: municipio y los grados de ahora, o la máxima si aún no hay hora en curso', () => {
  assert.equal(detalleTiempo({ municipio: 'Vera', maxima: 21, ahora: { temperatura: 20 } }), 'Vera 20°');
  assert.equal(detalleTiempo({ municipio: 'Vera', maxima: 21, ahora: null }), 'Vera 21°');
  assert.equal(detalleTiempo({ municipio: 'Vera', maxima: null, ahora: { temperatura: null } }), null);
  assert.equal(detalleTiempo(null), null);
});

test('el día de hoy es el de Almería: a las 00:30 del 19 en España aún es día 18 en UTC', () => {
  assert.equal(diaEnAlmeria(new Date('2026-12-18T23:30:00Z')), '2026-12-19');
  assert.equal(diaEnAlmeria(new Date('2026-07-01T21:59:00Z')), '2026-07-01'); // en verano, UTC+2
  assert.equal(diaEnAlmeria(new Date('2026-07-01T22:00:00Z')), '2026-07-02');
});
