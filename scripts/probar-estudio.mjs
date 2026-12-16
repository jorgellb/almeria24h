// El estudio de la ficha de cada informativo y cada agenda (16-dic): el reloj y los VU de aguja.
// Uso: node --test scripts/probar-estudio.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEGMENTOS, segmentosDe, cifrasDelReloj, ledsEncendidos, reloj } from '../src/lib/radio/reloj.ts';
import {
  GIRO_AGUJA,
  fraccionDeVU,
  fraccionDeNivel,
  anguloDeAguja,
  moverAguja,
  enReposo,
} from '../src/lib/radio/vumetro.ts';

const cerca = (a, b, margen = 0.005) => Math.abs(a - b) <= margen;

test('reloj de estudio: cada cifra enciende sus segmentos y la pantalla tiene el formato de la emisión', () => {
  assert.deepEqual(SEGMENTOS, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.deepEqual(segmentosDe('8'), ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.deepEqual(segmentosDe('1'), ['b', 'c']);
  assert.deepEqual(segmentosDe(':'), []);
  assert.equal(cifrasDelReloj(1421, true), '0:23:41');
  assert.equal(cifrasDelReloj(307, false), '05:07');
  assert.equal(cifrasDelReloj(NaN, false), '00:00');
  assert.equal(cifrasDelReloj(99999, false), '59:59', 'no se sale de la pantalla');
  assert.equal(ledsEncendidos(0), 1);
  assert.equal(ledsEncendidos(59.9), 60);
  assert.equal(ledsEncendidos(NaN), 0);
});

test('reloj de estudio: el tiempo de emisión se lee como en la radio', () => {
  assert.equal(reloj(0), '0:00');
  assert.equal(reloj(65.9), '1:05');
  assert.equal(reloj(5349), '1:29:09');
  assert.equal(reloj(NaN), '0:00');
  assert.equal(reloj(-3), '0:00');
});

test('VU: la escala es la de un vúmetro de verdad, no lineal', () => {
  // 0 VU cae al 71 % del recorrido y +3 al final; −20 casi en el tope de la izquierda.
  assert.ok(cerca(fraccionDeVU(0), 0.708, 0.002));
  assert.equal(fraccionDeVU(3), 1);
  assert.equal(fraccionDeVU(9), 1, 'la aguja no pasa del tope');
  assert.ok(cerca(fraccionDeVU(-20), 0.0708, 0.002));
  assert.ok(fraccionDeVU(-10) < fraccionDeVU(-7) && fraccionDeVU(-7) < fraccionDeVU(-3));
});

// Los MP3 de la emisora salen muy comprimidos: con 0 VU a −18 dBFS la voz iba
// casi siempre en rojo (mediana +1,6 VU medida el 16-dic). A −14 se mueve por
// debajo de 0 y solo los golpes entran en la zona roja.
test('VU: el nivel del audio se mide con 0 VU a −14 dBFS, ajustado a la emisora', () => {
  assert.ok(cerca(fraccionDeNivel(10 ** (-14 / 20)), fraccionDeVU(0)));
  assert.ok(cerca(fraccionDeNivel(10 ** (-17 / 20)), fraccionDeVU(-3)));
  assert.equal(fraccionDeNivel(1), 1, 'a tope, en el tope');
  for (const nada of [0, -0.5, NaN, Infinity]) assert.equal(fraccionDeNivel(nada), 0, String(nada));
});

test('VU: el ángulo va de −48° (reposo) a +48° (+3 VU)', () => {
  assert.equal(GIRO_AGUJA, 48);
  assert.equal(anguloDeAguja(0), -48);
  assert.equal(anguloDeAguja(1), 48);
  assert.equal(anguloDeAguja(0.5), 0);
  assert.equal(anguloDeAguja(NaN), -48);
});

test('VU: la aguja llega al nivel en unos 300 ms, con poco rebote, y vuelve al reposo', () => {
  let aguja = { pos: 0, vel: 0 };
  let maximo = 0;
  for (let i = 0; i < 18; i++) {
    aguja = moverAguja(aguja, 0.7, 1 / 60);
    maximo = Math.max(maximo, aguja.pos);
  }
  assert.ok(cerca(aguja.pos, 0.7, 0.07), `a los 300 ms va por ${aguja.pos.toFixed(3)}`);
  for (let i = 0; i < 60; i++) {
    aguja = moverAguja(aguja, 0.7, 1 / 60);
    maximo = Math.max(maximo, aguja.pos);
  }
  assert.ok(maximo <= 0.7 * 1.06, `rebota hasta ${maximo.toFixed(3)}`);
  assert.ok(cerca(aguja.pos, 0.7, 0.01));
  for (let i = 0; i < 120; i++) aguja = moverAguja(aguja, 0, 1 / 60);
  assert.ok(enReposo(aguja));
});

test('VU: ni un salto largo entre fotogramas (pestaña en segundo plano) ni un golpe la sacan de sus topes', () => {
  let aguja = moverAguja({ pos: 0, vel: 0 }, 1, 2);
  assert.ok(Number.isFinite(aguja.pos) && aguja.pos >= 0 && aguja.pos <= 1.04, String(aguja.pos));
  aguja = { pos: 1, vel: 50 };
  aguja = moverAguja(aguja, 1, 1 / 60);
  assert.ok(aguja.pos <= 1.04, String(aguja.pos));
  aguja = moverAguja({ pos: 0, vel: -50 }, 0, 1 / 60);
  assert.ok(aguja.pos >= 0, String(aguja.pos));
  assert.ok(!enReposo({ pos: 0.3, vel: 0 }));
});
