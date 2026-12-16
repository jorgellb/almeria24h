// Los bloques de sección de la portada (16-dic, Jorge: «en cultura y sucesos
// solo pones 2 noticias, ¿por qué?»). Cada bloque buscaba sus noticias SOLO
// entre las 120 últimas y solo si su PRIMERA categoría era la de la sección:
// una noticia de «Antas» y «Cultura» no contaba para Cultura, y entre las 120
// últimas solo había 2 con Cultura delante.
// Uso: node --test scripts/probar-bloques-seccion.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repartirPorSeccion } from '../src/lib/bloquesDeSeccion.ts';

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
