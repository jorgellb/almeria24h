// Pruebas de la hoja del libro de las ferias (src/styles/flipbook.css).
// Uso: node --test scripts/probar-flipbook-estilos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
const hoja = leer('src/styles/flipbook.css').replace(/\/\*[\s\S]*?\*\//g, '');
const visor = leer('src/lib/flipbook/visor.ts');

/*
  Un selector que el navegador no entiende tira la regla ENTERA: Firefox no
  conoce `:-webkit-full-screen` y un Safari antiguo no conoce `:fullscreen`. La
  pantalla completa va con una clase que pone el visor, igual para todos.
*/
test('la pantalla completa no depende de selectores que algún navegador no entiende', () => {
  assert.doesNotMatch(hoja, /full-?screen/);
  assert.match(hoja, /\.aalfb\.is-full\s*\{/);
  assert.match(visor, /classList\.toggle\('is-full'/);
});

test('el libro se abre a la vez que pasa la hoja: la misma duración en el visor y en la hoja', () => {
  assert.equal(hoja.match(/--aalfb-paso:\s*(\d+)ms/)?.[1], visor.match(/\bpaso: (\d+),/)?.[1]);
});

test('quien pide menos movimiento no ve moverse el libro', () => {
  assert.match(hoja, /prefers-reduced-motion: reduce/);
});

test('los botones se pueden tocar con el dedo (44 px)', () => {
  const regla = hoja.match(/\.aalfb-side,\s*\.aalfb-btn \{([^}]*)\}/)?.[1] ?? '';
  assert.match(regla, /min-width: 44px/);
  assert.match(regla, /height: 44px/);
});
