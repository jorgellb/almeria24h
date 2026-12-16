// El redactor de guardia: la escala de letra y cómo se presenta lo que contesta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CLAVE_TAMANO,
  ROTULO_TAMANO,
  TAMANOS,
  TAMANO_POR_DEFECTO,
  moverTamano,
  tamanoGuardado,
} from '../src/lib/tamanoLectura.ts';
import { enParrafos, frasear } from '../src/lib/asistente/presentar.ts';

test('el tamaño de letra arranca en medio de la escala, con dos pasos a cada lado', () => {
  assert.equal(TAMANOS.length, 5);
  assert.equal(TAMANOS.indexOf(TAMANO_POR_DEFECTO), 2);
  assert.equal(TAMANO_POR_DEFECTO, 'normal');
  for (const t of TAMANOS) assert.ok(ROTULO_TAMANO[t], `sin rótulo: ${t}`);
});

test('lo que ya eligió un lector se respeta; lo desconocido vuelve al de en medio', () => {
  for (const t of ['normal', 'grande', 'enorme', 'pequena', 'menuda']) assert.equal(tamanoGuardado(t), t);
  assert.equal(tamanoGuardado(null), 'normal');
  assert.equal(tamanoGuardado('gigante'), 'normal');
  assert.equal(tamanoGuardado(''), 'normal');
});

test('subir y bajar la letra no se sale de la escala', () => {
  assert.equal(moverTamano('normal', 'mas'), 'grande');
  assert.equal(moverTamano('normal', 'menos'), 'pequena');
  assert.equal(moverTamano('enorme', 'mas'), 'enorme');
  assert.equal(moverTamano('menuda', 'menos'), 'menuda');
});

test('cada tamaño menos el de en medio tiene su regla, y se aplica antes de pintar', () => {
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  for (const t of TAMANOS.filter((t) => t !== TAMANO_POR_DEFECTO)) {
    assert.match(css, new RegExp(`:root\\[data-tamano-lectura='${t}'\\] \\.cuerpo-lectura`), `falta la regla de ${t}`);
  }
  // El guion del tema, que corre antes de pintar, también pone la letra guardada.
  const layout = readFileSync(new URL('../src/layouts/Layout.astro', import.meta.url), 'utf8');
  const guion = layout.slice(layout.indexOf('<script is:inline>'), layout.indexOf('</script>', layout.indexOf('<script is:inline>')));
  assert.ok(guion.includes(`'${CLAVE_TAMANO}'`), 'el guion temprano no lee el tamaño');
  assert.ok(guion.includes('dataset.tamanoLectura'), 'el guion temprano no aplica el tamaño');
});

test('una traducción se parte en titular y párrafos, no en un bloque', () => {
  assert.deepEqual(enParrafos('Two new boats\n\nFirst paragraph.\nSecond paragraph.\n\n\n  Third.  '), [
    'Two new boats',
    'First paragraph.',
    'Second paragraph.',
    'Third.',
  ]);
  assert.deepEqual(enParrafos(''), []);
});

test('cada frase se queda con la fuente que cita', () => {
  assert.deepEqual(frasear('Llegaron dos pateras [1]. Ya son 85 [2], [3]. Sin cita.'), [
    { texto: 'Llegaron dos pateras.', fuente: 1 },
    { texto: 'Ya son 85.', fuente: 2 },
    { texto: 'Sin cita.', fuente: null },
  ]);
});

test('una cita puesta detrás del punto es de la frase que acaba, no de la siguiente', () => {
  assert.deepEqual(frasear('Ya son 85 este mes. [1] En noviembre reforzaron la vigilancia. [2], [3] Sin cita.'), [
    { texto: 'Ya son 85 este mes.', fuente: 1 },
    { texto: 'En noviembre reforzaron la vigilancia.', fuente: 2 },
    { texto: 'Sin cita.', fuente: null },
  ]);
});
