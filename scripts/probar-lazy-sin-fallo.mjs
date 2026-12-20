// Pruebas de la carga perezosa que no tumba la página (src/components/tiempo/lazySinFallo.ts).
// Tras un despliegue, una pestaña vieja pide un trozo de JavaScript que ya no
// existe: la carta de las cámaras no sale, pero el tiempo y las cámaras siguen.
// Uso: node --test scripts/probar-lazy-sin-fallo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargaSinFallo } from '../src/components/tiempo/lazySinFallo.ts';

const Carta = () => 'carta';

test('si el trozo llega, se usa tal cual', async () => {
  const modulo = await cargaSinFallo(() => Promise.resolve({ default: Carta }))();
  assert.equal(modulo.default, Carta);
});

test('si el trozo no llega, queda un componente que no pinta nada', async () => {
  const avisos = [];
  const avisar = console.warn;
  console.warn = (...args) => avisos.push(args);
  try {
    const modulo = await cargaSinFallo(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')))();
    assert.equal(typeof modulo.default, 'function');
    assert.equal(modulo.default({}), null);
    assert.equal(avisos.length, 1, 'se avisa en la consola');
  } finally {
    console.warn = avisar;
  }
});
