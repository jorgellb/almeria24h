/**
 * Pruebas de lib/pueblosLevante.ts: de qué pueblo del Levante es una noticia.
 *
 *   node --test scripts/probar-pueblos.mjs
 *
 * La banda de la Mancomunidad en portada encabeza cada noticia con el nombre
 * de su pueblo, así que tiene que salir bien o la banda miente.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUEBLOS_LEVANTE, puebloDe, slugPueblo } from '../src/lib/pueblosLevante.ts';
import { ESCALONES, nombreDeTerritorio, repartirBanda } from '../src/lib/mancomunidad.ts';

test('los catorce pueblos, cada uno con la dirección de su sección', () => {
  assert.equal(PUEBLOS_LEVANTE.length, 14);
  assert.equal(slugPueblo('Huércal-Overa'), 'huercal-overa');
  assert.equal(slugPueblo('Cuevas del Almanzora'), 'cuevas-del-almanzora');
});

test('manda la categoría del pueblo', () => {
  assert.equal(puebloDe('Hallado un dolmen de piedras enormes', ['cultura', 'turre']), 'turre');
});

test('con dos pueblos en categorías, el que sale antes en el titular', () => {
  assert.equal(puebloDe('Vecinos de Vera visitan el museo de Antas', ['antas', 'vera']), 'vera');
  // Si el titular no nombra ninguno, el primero de la lista.
  assert.equal(puebloDe('Jornada de patrimonio', ['antas', 'vera']), 'antas');
});

test('sin categoría de pueblo, el titular', () => {
  assert.equal(puebloDe('El mercado semanal de Vera cumple 223 años', ['mancomunidad']), 'vera');
  assert.equal(puebloDe('La Geoda de Pulpí, premiada'), 'pulpi');
  assert.equal(puebloDe('Huercal Overa estrena auditorio'), 'huercal-overa');
  assert.equal(puebloDe('Los Gallardos abre su feria'), 'los-gallardos');
});

test('pedanías conocidas cuentan por su municipio', () => {
  assert.equal(puebloDe('La catedral que no pudo ser. Un proyecto de Gaudí para Villaricos'), 'cuevas-del-almanzora');
});

test('una palabra corriente en minúscula no es un pueblo', () => {
  assert.equal(puebloDe('Un paseo a la vera del río'), null);
  assert.equal(puebloDe('La huella de Celia Viñas en el Levante almeriense'), null);
});

test('un pueblo de fuera del Levante no cuenta', () => {
  assert.equal(puebloDe('Feria de ganado', ['zurgena']), null);
});

/* La banda de portada: una abre, cuatro en los bancales y el resto al pie. */
test('la banda reparte ocho noticias en apertura, cuatro bancales y tres al pie', () => {
  const r = repartirBanda([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(r.abre, 1);
  assert.deepEqual(r.bancales, [2, 3, 4, 5]);
  assert.deepEqual(r.alPie, [6, 7, 8]);
});

test('con menos noticias no quedan huecos: primero los bancales, luego el pie', () => {
  assert.deepEqual(repartirBanda([1]), { abre: 1, bancales: [], alPie: [] });
  assert.deepEqual(repartirBanda([1, 2, 3]), { abre: 1, bancales: [2, 3], alPie: [] });
  assert.equal(repartirBanda([1, 2, 3, 4, 5, 6]).bancales.length, ESCALONES);
  assert.deepEqual(repartirBanda([1, 2, 3, 4, 5, 6]).alPie, [6]);
  // Nunca más de tres al pie, aunque lleguen más.
  assert.equal(repartirBanda(Array.from({ length: 20 }, (_, i) => i)).alPie.length, 3);
});

test('cada noticia dice su pueblo, y la que es de toda la comarca, «Levante»', () => {
  assert.equal(nombreDeTerritorio('pulpi'), 'Pulpí');
  assert.equal(nombreDeTerritorio(null), 'Levante');
  assert.equal(nombreDeTerritorio('zurgena'), 'Levante');
});
