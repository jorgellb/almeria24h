// Pruebas del contador de vistas y clics de la publicidad (src/lib/anunciosVistos.ts).
// Node 26 quita los tipos al importar un .ts sin dependencias.
// Uso: node --test scripts/probar-anuncios-vistos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearContador, esImpresion } from '../src/lib/anunciosVistos.ts';

const A = { slot: 'centro-5', pieza: 'paaaaaa', empresa: 'Uno' };
const B = { slot: 'centro-5', pieza: 'pbbbbbb', empresa: 'Dos' };
const C = { slot: 'centro-5', pieza: 'pcccccc', empresa: 'Uno' };

test('una imagen cuenta una vez por página vista', () => {
  const contador = crearContador();
  contador.vista(A);
  contador.vista(A);
  assert.deepEqual(contador.tomar(), [[{ slot: 'centro-5', pieza: 'paaaaaa', impresiones: 1, clics: 0, vistasEmpresa: 1 }]]);
  assert.deepEqual(contador.tomar(), []);
});

test('la empresa cuenta una vez aunque se vean varias de sus imágenes', () => {
  const contador = crearContador();
  contador.vista(A);
  contador.vista(C);
  contador.vista(B);
  const porPieza = Object.fromEntries(contador.tomar().flat().map((e) => [e.pieza, e.vistasEmpresa]));
  assert.deepEqual(porPieza, { paaaaaa: 1, pcccccc: 0, pbbbbbb: 1 });
});

test('sin imagen (código de red o huecos de antes) sale como siempre', () => {
  const contador = crearContador();
  contador.vista({ slot: 'der-1' });
  const [[entrada]] = contador.tomar();
  assert.deepEqual(entrada, { slot: 'der-1', impresiones: 1, clics: 0 });
  assert.equal('vistasEmpresa' in entrada, false);
});

test('un clic suma sin volver a contar la vista', () => {
  const contador = crearContador();
  contador.vista(A);
  contador.tomar();
  contador.clic(A);
  assert.deepEqual(contador.tomar(), [[{ slot: 'centro-5', pieza: 'paaaaaa', impresiones: 0, clics: 1, vistasEmpresa: 0 }]]);
});

test('lo visto se olvida solo al cambiar de página', () => {
  const contador = crearContador();
  contador.vista(A);
  contador.tomar();
  contador.vista(A);
  assert.deepEqual(contador.tomar(), []);
  contador.reiniciar();
  contador.vista(A);
  assert.equal(contador.tomar()[0][0].impresiones, 1);
});

test('lo pendiente sale en trozos de 30', () => {
  const contador = crearContador();
  for (let i = 0; i < 65; i++) contador.vista({ slot: 'izq-1', pieza: `p${String(i).padStart(6, '0')}`, empresa: 'Uno' });
  assert.deepEqual(contador.tomar().map((trozo) => trozo.length), [30, 30, 5]);
});

test('la misma empresa con o sin tildes, mayúsculas o espacios al final cuenta una vez', () => {
  // El gestor guarda la empresa en una tabla que no distingue «Óptica» de «optica »:
  // si el navegador las contara aparte, esa fila sumaría dos vistas por página.
  const contador = crearContador();
  contador.vista({ slot: 'centro-5', pieza: 'paaaaaa', empresa: 'Óptica Vera' });
  contador.vista({ slot: 'centro-5', pieza: 'pbbbbbb', empresa: 'optica vera ' });
  contador.vista({ slot: 'centro-5', pieza: 'pcccccc', empresa: 'Ópticas Vera' });
  const porPieza = Object.fromEntries(contador.tomar().flat().map((e) => [e.pieza, e.vistasEmpresa]));
  assert.deepEqual(porPieza, { paaaaaa: 1, pbbbbbb: 0, pcccccc: 1 });
});

test('un anuncio sin tamaño no cuenta como visto, aunque el navegador lo dé por «a la vista»', () => {
  // Una caja de 0×0 dentro de la pantalla sale como cortada entera (proporción 1).
  const caja = (width, height) => ({ width, height });
  assert.equal(esImpresion({ isIntersecting: true, intersectionRatio: 1, boundingClientRect: caja(0, 0) }), false);
  assert.equal(esImpresion({ isIntersecting: true, intersectionRatio: 1, boundingClientRect: caja(300, 0) }), false);
  assert.equal(esImpresion({ isIntersecting: true, intersectionRatio: 0.5, boundingClientRect: caja(300, 250) }), true);
  assert.equal(esImpresion({ isIntersecting: true, intersectionRatio: 0.3, boundingClientRect: caja(300, 250) }), false);
  assert.equal(esImpresion({ isIntersecting: false, intersectionRatio: 0, boundingClientRect: caja(300, 250) }), false);
});
