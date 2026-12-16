/**
 * Pruebas de lib/pueblosLevante.ts: de qué pueblo del Levante es una noticia.
 *
 *   node --test scripts/probar-pueblos.mjs
 *
 * La banda de la Mancomunidad en portada enciende en su mapa el término de
 * cada noticia, así que el pueblo tiene que salir bien o el mapa miente.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUEBLOS_LEVANTE, puebloDe, slugPueblo } from '../src/lib/pueblosLevante.ts';
import { TERMINOS, VISTA_SILUETA } from '../src/data/levanteSilueta.ts';
import { rondaDesde } from '../src/lib/rondaLevante.ts';

test('los catorce términos del mapa, cada uno con su dirección', () => {
  assert.equal(PUEBLOS_LEVANTE.length, 14);
  assert.equal(slugPueblo('Huércal-Overa'), 'huercal-overa');
  assert.equal(slugPueblo('Cuevas del Almanzora'), 'cuevas-del-almanzora');
  // Sorbas y Taberno no tienen categoría en WordPress: no hay página a la que llevar.
  const sinSeccion = PUEBLOS_LEVANTE.filter((p) => !p.conSeccion).map((p) => p.slug);
  assert.deepEqual(sinSeccion.sort(), ['sorbas', 'taberno']);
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

test('la silueta trae los mismos catorce, con su núcleo dentro del lienzo', () => {
  const slugs = TERMINOS.map((t) => t.slug).sort();
  assert.deepEqual(slugs, PUEBLOS_LEVANTE.map((p) => p.slug).sort());
  for (const t of TERMINOS) {
    assert.ok(t.d.startsWith('M'), t.slug);
    assert.ok(t.x > 0 && t.x < VISTA_SILUETA.ancho && t.y > 0 && t.y < VISTA_SILUETA.alto, t.slug);
  }
});

/*
  La ronda del mapa (16-dic, Jorge): recorre los catorce y no solo los de las
  noticias de la banda, porque en la sección hay muchas más; marcar unos pocos
  daba a entender que los demás no tenían.
*/
test('sin pueblo de apertura, la ronda recorre los catorce de norte a sur', () => {
  const ronda = rondaDesde(null);
  assert.equal(ronda.length, 14);
  assert.equal(new Set(ronda).size, 14);
  const alturas = ronda.map((slug) => TERMINOS.find((t) => t.slug === slug).y);
  assert.deepEqual(alturas, [...alturas].sort((a, b) => a - b));
});

test('con pueblo de apertura, la ronda empieza por él y sigue hacia el sur', () => {
  const norteSur = rondaDesde(null);
  const desde = norteSur.indexOf('turre');
  assert.deepEqual(rondaDesde('turre'), [...norteSur.slice(desde), ...norteSur.slice(0, desde)]);
});

test('un pueblo que no está en el mapa no cambia la ronda', () => {
  assert.deepEqual(rondaDesde('zurgena'), rondaDesde(null));
});
