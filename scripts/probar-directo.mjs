// Pruebas del directo de la radio (src/lib/directo.ts): cuándo hay que volver a
// conectar para que lo que suena sea lo que se está emitiendo.
// Uso: node --test scripts/probar-directo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESPERA_MAXIMA_S, RETRASO_MAXIMO_S, debeReconectar, esperaReintento, retrasoS, urlDirecto } from '../src/lib/directo.ts';

test('cada vez que se da al play se abre una conexión nueva, con una dirección que no se repite', () => {
  assert.equal(urlDirecto('/radio/stream', 1765800000000), '/radio/stream?t=1765800000000');
  assert.equal(
    urlDirecto('https://radio.example/listen/a?x=1', 1765800000000),
    'https://radio.example/listen/a?x=1&t=1765800000000'
  );
  assert.notEqual(urlDirecto('/radio/stream', 1), urlDirecto('/radio/stream', 2));
});

test('el retraso es lo que ha pasado en el reloj menos lo que se ha oído', () => {
  // 60 s de reloj y 60 s oídos: al día.
  assert.equal(retrasoS({ desde: 0, ahora: 60_000, oido: 60 }), 0);
  // 60 s de reloj y 35 s oídos: 25 s por detrás del directo, por cortes de la red.
  assert.equal(retrasoS({ desde: 0, ahora: 60_000, oido: 35 }), 25);
  // Si va por delante (el arranque trae unos segundos de golpe) no hay retraso.
  assert.equal(retrasoS({ desde: 0, ahora: 10_000, oido: 14 }), 0);
});

test('se vuelve a conectar si va muy por detrás o si lleva demasiado esperando, y no por menos', () => {
  assert.equal(debeReconectar({ retraso: RETRASO_MAXIMO_S + 1, esperando: 0 }), true);
  assert.equal(debeReconectar({ retraso: 0, esperando: ESPERA_MAXIMA_S + 1 }), true);
  assert.equal(debeReconectar({ retraso: 5, esperando: 3 }), false);
  assert.ok(RETRASO_MAXIMO_S >= 15 && RETRASO_MAXIMO_S <= 30, 'unos segundos de arranque no cuentan');
  assert.ok(ESPERA_MAXIMA_S >= 5 && ESPERA_MAXIMA_S <= 15);
});

test('tras un fallo se reintenta con calma y, a la cuarta, se avisa en vez de insistir', () => {
  assert.equal(esperaReintento(0), 1000);
  assert.equal(esperaReintento(1), 3000);
  assert.equal(esperaReintento(2), 8000);
  assert.equal(esperaReintento(3), null);
});
