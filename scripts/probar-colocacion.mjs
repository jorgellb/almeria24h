// Pruebas del reparto de la publicidad central en la portada (src/lib/adPlacement.ts).
// Uso: node --test scripts/probar-colocacion.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularPosiciones, posicionesDePortada, REGLAS_PORTADA } from '../src/lib/adPlacement.ts';

const deSiempre = (bloques, campanas) => calcularPosiciones(bloques, { ...REGLAS_PORTADA, maximo: campanas });

test('portada: con los ocho huecos del centro llenos y ocho bloques, salen los ocho', () => {
  // Pasó el 16-dic al copiar la publicidad de la web de siempre: entre ocho
  // bloques solo hay siete sitios y Sedesa, el octavo, no salía en ninguno.
  assert.deepEqual(posicionesDePortada(8, 8), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('portada: si caben entre bloques, el reparto es el de siempre y nada va detrás del último', () => {
  for (const campanas of [1, 3, 5, 7]) {
    assert.deepEqual(posicionesDePortada(8, campanas), deSiempre(8, campanas));
    assert.ok(!posicionesDePortada(8, campanas).includes(8), `${campanas} campañas`);
  }
});

test('portada: nunca más de un anuncio por sitio ni más sitios que bloques', () => {
  const posiciones = posicionesDePortada(8, 12);
  assert.equal(posiciones.length, 8);
  assert.equal(new Set(posiciones).size, posiciones.length);
  assert.deepEqual(posicionesDePortada(0, 8), []);
  assert.deepEqual(posicionesDePortada(8, 0), []);
});
