// Los bloques de sección de la portada (16-dic, Jorge: «en cultura y sucesos
// solo pones 2 noticias, ¿por qué?»). Cada bloque buscaba sus noticias SOLO
// entre las 120 últimas y solo si su PRIMERA categoría era la de la sección:
// una noticia de «Antas» y «Cultura» no contaba para Cultura, y entre las 120
// últimas solo había 2 con Cultura delante.
// Uso: node --test scripts/probar-bloques-seccion.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bloqueConVida, deUnaSolaSeccion, repartirPorSeccion } from '../src/lib/bloquesDeSeccion.ts';

const pieza = (id, category, extra = {}) => ({
  id,
  slug: id,
  href: `/${id}/`,
  category,
  publishedAt: '2026-12-10T10:00:00Z',
  ...extra,
});
const ids = (lista) => lista.map((p) => p.id);
const nada = () => false;

test('un bloque saca sus piezas propias aunque su primera categoría sea otra', () => {
  const propias = {
    cultura: ['cica', 'dolmen', 'teatro', 'museo', 'coro'].map((id) => pieza(id, 'antas')),
  };
  const todas = [pieza('cica', 'antas'), pieza('otra', 'cultura')];
  const reparto = repartirPorSeccion(['cultura'], propias, todas, nada, 4);
  assert.deepEqual(ids(reparto.cultura), ['cica', 'dolmen', 'teatro', 'museo']);
});

test('sin piezas propias, el bloque usa las de la portada con esa categoría', () => {
  const todas = [pieza('a', 'sucesos'), pieza('b', 'politica'), pieza('c', 'sucesos')];
  assert.deepEqual(ids(repartirPorSeccion(['sucesos'], undefined, todas, nada, 4).sucesos), ['a', 'c']);
  // Y lo mismo si la consulta propia volvió vacía (el gestor falló).
  assert.deepEqual(ids(repartirPorSeccion(['sucesos'], { sucesos: [] }, todas, nada, 4).sucesos), ['a', 'c']);
});

test('lo que ya sale arriba o en una banda no se repite y deja sitio a la siguiente', () => {
  const propias = { sucesos: ['apertura', 'b', 'c', 'd', 'e'].map((id) => pieza(id, 'sucesos')) };
  const descartar = (p) => p.id === 'apertura';
  assert.deepEqual(ids(repartirPorSeccion(['sucesos'], propias, [], descartar, 4).sucesos), ['b', 'c', 'd', 'e']);
});

test('una noticia de dos secciones sale solo en el primer bloque', () => {
  const propias = {
    sucesos: [pieza('lucca', 'sucesos'), pieza('pateras', 'sucesos')],
    garrucha: [pieza('lucca', 'sucesos'), pieza('puerto', 'garrucha')],
  };
  const reparto = repartirPorSeccion(['sucesos', 'garrucha'], propias, [], nada, 4);
  assert.deepEqual(ids(reparto.sucesos), ['lucca', 'pateras']);
  assert.deepEqual(ids(reparto.garrucha), ['puerto']);
});

test('las piezas propias van en el orden de la redacción', () => {
  const propias = {
    cultura: [
      pieza('tercera', 'cultura', { orden: 3 }),
      pieza('primera', 'cultura', { orden: 1 }),
      pieza('segunda', 'cultura', { orden: 2 }),
    ],
  };
  assert.deepEqual(ids(repartirPorSeccion(['cultura'], propias, [], nada, 4).cultura), ['primera', 'segunda', 'tercera']);
});

// El director (21-dic): Actividades salía con «Vera», «Antas» y «Arboleas», tres fichas de
// marzo de 2025. Un bloque sale si tiene al menos dos noticias de los últimos tres meses.
test('un bloque con menos de dos noticias de los últimos 90 días no sale', () => {
  const ahora = Date.parse('2026-12-21T20:00:00Z');
  const hace = (dias) => new Date(ahora - dias * 86_400_000).toISOString();
  const con = (...dias) => dias.map((d, i) => pieza(`p${i}`, 'cultura', { publishedAt: hace(d) }));
  assert.equal(bloqueConVida(con(2, 30), ahora), true);
  assert.equal(bloqueConVida(con(2, 89, 400, 500), ahora), true, 'las viejas pueden acompañar');
  assert.equal(bloqueConVida(con(2, 120, 400, 500), ahora), false, 'una sola reciente no basta');
  assert.equal(bloqueConVida(con(300, 400), ahora), false);
  assert.equal(bloqueConVida([], ahora), false);
  assert.equal(bloqueConVida([pieza('a', 'cultura', { publishedAt: null }), pieza('b', 'cultura', { publishedAt: 'x' })], ahora), false, 'sin fecha no cuenta');
  assert.equal(bloqueConVida([pieza('a', 'cultura', { publishedAt: null, fecha: hace(1) }), ...con(3)], ahora), true, 'vale la fecha del gestor');
  assert.equal(bloqueConVida(con(1, 2, 3), ahora, 4), false, 'con otro mínimo');
});

test('una sola sección: ninguna o una de las del bloque, nunca dos', () => {
  const deSeccion = new Set([9, 26, 27, 13, 29]);
  assert.equal(deUnaSolaSeccion([25, 13, 38], deSeccion), true);
  assert.equal(deUnaSolaSeccion([25, 38], deSeccion), true, 'ninguna (se pide por su categoría, así que no pasa)');
  assert.equal(deUnaSolaSeccion([25, 13, 27], deSeccion), false);
  assert.equal(deUnaSolaSeccion([13, 26, 29], deSeccion), false);
  assert.equal(deUnaSolaSeccion([13, 13], deSeccion), true, 'la misma dos veces es una');
});
