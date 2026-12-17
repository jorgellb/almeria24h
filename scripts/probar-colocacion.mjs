// Pruebas del reparto de la publicidad central en la portada (src/lib/adPlacement.ts).
// Uso: node --test scripts/probar-colocacion.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularPosiciones, posicionesDeNoticia, posicionesDePortada, REGLAS_ARTICULO, REGLAS_PORTADA, unidadDelHueco,
} from '../src/lib/adPlacement.ts';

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

test('noticia: un anuncio cada tres bloques, el primero tras el segundo y nunca tras el último', () => {
  // 17-dic, Jorge: «en las noticias vamos a poner la publicidad cada 3 párrafos».
  // El primero sigue tras el segundo para que la noticia de tres o cuatro
  // párrafos no se quede sin ninguno.
  const enNoticia = (bloques) => calcularPosiciones(bloques, { ...REGLAS_ARTICULO, maximo: bloques });
  const esperado = { 2: [], 3: [2], 4: [2], 5: [2], 6: [2, 5], 7: [2, 5], 8: [2, 5], 9: [2, 5, 8], 10: [2, 5, 8], 14: [2, 5, 8, 11] };
  for (const [bloques, posiciones] of Object.entries(esperado)) {
    assert.deepEqual(enNoticia(Number(bloques)), posiciones, `${bloques} bloques`);
  }
});

test('noticia: el anuncio no separa un ladillo de su texto, va delante de él', () => {
  // La redacción escribe los ladillos como un párrafo corto en negrita
  // («EL CONTEXTO: LAS ENMIENDAS RECHAZADAS»), y a veces como título.
  const p = (n) => `<p>Párrafo ${n} de la noticia, con su texto corriente.</p>`;
  const enNegrita = '<p><strong>EL CONTEXTO: LAS ENMIENDAS RECHAZADAS</strong></p>';
  // Sin ladillos, cada tres bloques: 7 bloques → [2, 5].
  assert.deepEqual(posicionesDeNoticia([p(0), p(1), p(2), p(3), p(4), p(5), p(6)]), [2, 5]);
  // El quinto bloque (posición 5 = detrás del bloque 4) es un ladillo en negrita: el anuncio va delante.
  assert.deepEqual(posicionesDeNoticia([p(0), p(1), p(2), p(3), enNegrita, p(5), p(6)]), [2, 4]);
  // Lo mismo con un título de verdad, que antes se quedaba sin anuncio.
  assert.deepEqual(posicionesDeNoticia([p(0), '<h3>Un ladillo</h3>', p(2), p(3), p(4), p(5), p(6)]), [1, 5]);
});

test('noticia: un párrafo largo en negrita no es un ladillo', () => {
  const p = (n) => `<p>Párrafo ${n}.</p>`;
  const entradilla = `<p><strong>${'Una entradilla destacada que se alarga bastante más que un ladillo. '.repeat(3)}</strong></p>`;
  assert.deepEqual(posicionesDeNoticia([p(0), entradilla, p(2), p(3)]), [2]);
});

test('sin giro, los huecos llevan las campañas en su orden y vuelven a empezar', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map((h) => unidadDelHueco(h, 7)), [0, 1, 2, 3, 4, 5, 6, 0, 1]);
  assert.equal(unidadDelHueco(0, 0), -1);
});

test('con giro, la página empieza por otra campaña y no repite hasta haberlas dado todas', () => {
  // 17-dic, Jorge: «si, cámbialo». Cada visita a una noticia arranca por una campaña distinta.
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((h) => unidadDelHueco(h, 7, 5)), [5, 6, 0, 1, 2, 3, 4]);
  // Un giro mayor que el número de campañas vale lo mismo que su resto.
  assert.equal(unidadDelHueco(0, 7, 12), 5);
});

test('con giro, en una noticia de dos anuncios las siete campañas salen lo mismo', () => {
  // Sin giro, la séptima no salía nunca en una noticia de dos anuncios.
  const veces = Array(7).fill(0);
  for (let giro = 0; giro < 7 * 100; giro++) {
    for (const hueco of [0, 1]) veces[unidadDelHueco(hueco, 7, giro)]++;
  }
  assert.deepEqual(veces, Array(7).fill(200));
});
