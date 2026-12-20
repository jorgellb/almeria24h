// Pruebas del vigía de pausas de la radio (src/lib/pausaRadio.ts): distinguir
// la pausa que hace el propio reproductor de la que llega de fuera de la página
// (pantalla de bloqueo, auriculares, Bluetooth, una llamada en el iPhone).
// Uso: node --test scripts/probar-pausa-radio.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearVigiaDePausas } from '../src/lib/pausaRadio.ts';

const PAUSADO = { pausado: true, terminado: false, conError: false };

test('una pausa que nadie de la página ha pedido es del oyente', () => {
  const vigia = crearVigiaDePausas();
  assert.equal(vigia.alPausar(PAUSADO), true);
});

test('la pausa que hace el propio reproductor no cuenta como del oyente', () => {
  const vigia = crearVigiaDePausas();
  vigia.antesDePausar(true);
  assert.equal(vigia.alPausar(PAUSADO), false);
  // Gastada la suya, la siguiente ya es de fuera.
  assert.equal(vigia.alPausar(PAUSADO), true);
});

test('pausar lo que ya estaba parado no deja apuntada una pausa propia', () => {
  // Sin sonar, pause() no lanza evento: si se apuntara, se tragaría la siguiente de fuera.
  const vigia = crearVigiaDePausas();
  vigia.antesDePausar(false);
  assert.equal(vigia.alPausar(PAUSADO), true);
});

test('al acabar el audio o con error no es una pausa del oyente', () => {
  const vigia = crearVigiaDePausas();
  assert.equal(vigia.alPausar({ ...PAUSADO, terminado: true }), false);
  assert.equal(vigia.alPausar({ ...PAUSADO, conError: true }), false);
});

test('si cuando llega el aviso ya vuelve a sonar, no se para nada', () => {
  const vigia = crearVigiaDePausas();
  assert.equal(vigia.alPausar({ ...PAUSADO, pausado: false }), false);
});

test('cuando vuelve a sonar se olvidan las pausas propias que no llegaron', () => {
  const vigia = crearVigiaDePausas();
  vigia.antesDePausar(true);
  vigia.antesDePausar(true);
  vigia.alSonar();
  assert.equal(vigia.alPausar(PAUSADO), true);
});
