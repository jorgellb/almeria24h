// Pruebas de la trampa de foco de las ventanas modales (src/lib/focoModal.ts):
// con el tabulador, el foco da la vuelta dentro de la ventana y no se escapa a
// la página de detrás.
// Uso: node --test scripts/probar-foco-modal.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siguienteFoco } from '../src/lib/focoModal.ts';

test('en medio de la ventana el tabulador hace lo de siempre', () => {
  assert.equal(siguienteFoco(4, 1, false), null);
  assert.equal(siguienteFoco(4, 2, true), null);
});

test('desde el último, adelante vuelve al primero', () => {
  assert.equal(siguienteFoco(4, 3, false), 0);
});

test('desde el primero, atrás va al último', () => {
  assert.equal(siguienteFoco(4, 0, true), 3);
});

test('con el foco fuera de la ventana se mete dentro', () => {
  assert.equal(siguienteFoco(4, -1, false), 0);
  assert.equal(siguienteFoco(4, -1, true), 3);
});

test('con un solo elemento, el foco se queda en él', () => {
  assert.equal(siguienteFoco(1, 0, false), 0);
  assert.equal(siguienteFoco(1, 0, true), 0);
});
