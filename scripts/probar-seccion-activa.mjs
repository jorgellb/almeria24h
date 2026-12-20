// Pruebas de qué sección del menú se marca como activa (src/lib/seccionActiva.ts).
// Uso: node --test scripts/probar-seccion-activa.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esSeccionActiva } from '../src/lib/seccionActiva.ts';

test('la portada solo está activa en la portada', () => {
  assert.equal(esSeccionActiva('/', '/'), true);
  assert.equal(esSeccionActiva('/seccion/vera', '/'), false);
  assert.equal(esSeccionActiva('/agenda', '/'), false);
});

test('una sección está activa en su dirección y en lo que cuelga de ella', () => {
  assert.equal(esSeccionActiva('/seccion/vera', '/seccion/vera'), true);
  assert.equal(esSeccionActiva('/seccion/vera/', '/seccion/vera'), true);
  assert.equal(esSeccionActiva('/seccion/vera/pagina/2', '/seccion/vera'), true);
  assert.equal(esSeccionActiva('/agenda', '/agenda'), true);
});

test('una sección cuyo nombre empieza como otro no marca las dos', () => {
  assert.equal(esSeccionActiva('/seccion/accidentes-trenes', '/seccion/accidentes'), false);
  assert.equal(esSeccionActiva('/seccion/accidentes-trenes', '/seccion/accidentes-trenes'), true);
  assert.equal(esSeccionActiva('/seccion/cultura', '/seccion/cultura-popular'), false);
});

test('un enlace del menú escrito con barra final vale igual', () => {
  assert.equal(esSeccionActiva('/seccion/vera', '/seccion/vera/'), true);
  assert.equal(esSeccionActiva('/seccion/verano', '/seccion/vera/'), false);
});
