/**
 * Pruebas de lib/mancomunidad.ts: qué etiqueta enseña una noticia de la
 * Mancomunidad y cómo reparte las suyas la banda de portada.
 *
 *   node --test scripts/probar-mancomunidad.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { categoriasALaVista, proporcionDeCuadro, repartirBanda } from '../src/lib/mancomunidad.ts';
import { PRIORIDAD_CATEGORIAS } from '../src/data/categorias.ts';

const de = (...slugs) => slugs.map((slug) => ({ slug, nombre: slug }));
const fuente = (ruta) => readFile(new URL(`../src/${ruta}`, import.meta.url), 'utf8');

/* Jorge, 17-dic: «debe poner siempre como etiqueta mancomunidad, aunque se etiqueten en varias categorías». */
test('una noticia de la Mancomunidad solo enseña esa categoría', () => {
  assert.deepEqual(categoriasALaVista(de('noticias', 'cultura', 'antas', 'mancomunidad')), de('mancomunidad'));
  assert.deepEqual(categoriasALaVista(de('entrevistas', 'mancomunidad')), de('mancomunidad'));
});

test('las demás enseñan las suyas, en su orden', () => {
  assert.deepEqual(categoriasALaVista(de('sucesos', 'vera')), de('sucesos', 'vera'));
  assert.deepEqual(categoriasALaVista([]), []);
});

test('donde solo cabe una etiqueta, la Mancomunidad va la primera', () => {
  assert.equal(PRIORIDAD_CATEGORIAS[0], 'mancomunidad');
});

test('ni la banda ni la sección conocen los pueblos', async () => {
  for (const ruta of ['components/BandaMancomunidad.tsx', 'components/SeccionMancomunidad.tsx']) {
    assert.doesNotMatch(await fuente(ruta), /puebloDe|nombreDeTerritorio|municipios\b/, ruta);
  }
});

/* La banda de portada: una abre, tres con su foto y el resto en texto. */
test('la banda reparte ocho noticias: una abre, tres con foto y cuatro en texto', () => {
  assert.deepEqual(repartirBanda([1, 2, 3, 4, 5, 6, 7, 8]), { abre: 1, conFoto: [2, 3, 4], enTexto: [5, 6, 7, 8] });
});

test('con menos noticias no quedan huecos, y nunca hay más de cuatro en texto', () => {
  assert.deepEqual(repartirBanda([1]), { abre: 1, conFoto: [], enTexto: [] });
  assert.deepEqual(repartirBanda([1, 2, 3]), { abre: 1, conFoto: [2, 3], enTexto: [] });
  assert.equal(repartirBanda(Array.from({ length: 20 }, (_, i) => i)).enTexto.length, 4);
  assert.equal(repartirBanda([]).abre, undefined);
});

test('las fotos se cuelgan enteras, en su proporción', () => {
  assert.equal(proporcionDeCuadro(1.5), 1.5);
  assert.equal(proporcionDeCuadro(0.77), 0.77);
});

test('una panorámica o una tira muy alta se recortan, y sin medidas va a 3:2', () => {
  assert.equal(proporcionDeCuadro(3.1), 1.9);
  assert.equal(proporcionDeCuadro(0.3), 0.72);
  for (const nada of [null, undefined, 0, NaN, Infinity]) assert.equal(proporcionDeCuadro(nada), 1.5);
});
