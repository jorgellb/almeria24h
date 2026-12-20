// Pruebas de la hoja del libro de las ferias (src/styles/flipbook.css).
// Uso: node --test scripts/probar-flipbook-estilos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const hoja = readFileSync(new URL('../src/styles/flipbook.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Las listas de selectores de cada regla (lo que va antes de cada «{» que no es una @regla). */
const listas = [...hoja.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith('@'));
const selectores = new Set(listas.flatMap((l) => l.split(',').map((s) => s.trim())));

/*
  Un selector que el navegador no entiende tira la regla ENTERA, con todos los
  de su lista. Firefox no conoce `:-webkit-full-screen`: junto a `:fullscreen`
  y a la pantalla completa simulada, se quedaba sin ninguna de las tres. Y un
  Safari anterior a la 16.4 no conoce `:fullscreen`: la simulada, que es la del
  iPhone, tampoco puede ir con ella.
*/
test('cada forma de pantalla completa va en reglas aparte, sin arrastrar a las demás', () => {
  for (const pseudo of [':-webkit-full-screen', ':fullscreen']) {
    const mezcladas = listas.filter((l) => {
      const partes = l.split(',');
      const conEsta = partes.filter((s) => s.includes(pseudo));
      return conEsta.length > 0 && conEsta.length < partes.length;
    });
    assert.deepEqual(mezcladas, [], pseudo);
  }
});

test('cada regla con prefijo tiene su gemela con :fullscreen y con la simulada', () => {
  const conPrefijo = [...selectores].filter((s) => s.includes(':-webkit-full-screen'));
  assert.ok(conPrefijo.length > 0);
  for (const s of conPrefijo) {
    assert.ok(selectores.has(s.replace(':-webkit-full-screen', ':fullscreen')), s);
    assert.ok(selectores.has(s.replace(':-webkit-full-screen', '.aalfb-fake-fullscreen')), s);
  }
});
