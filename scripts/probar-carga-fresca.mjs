// Pruebas de la carga con caducidad (src/lib/cargaFresca.ts), la que usa la
// lista de anuncios del navegador (src/lib/adsClient.ts): una sola petición a la
// vez, y otra nueva cuando la guardada ya tiene más de un minuto.
// Uso: node --test scripts/probar-carga-fresca.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargaFresca } from '../src/lib/cargaFresca.ts';

/** Un reloj que se mueve a mano y una carga que cuenta las veces que se pide. */
function preparar(respuesta = () => Promise.resolve('lista')) {
  let ahora = 1_000_000;
  let pedidas = 0;
  const cargar = cargaFresca(() => {
    pedidas += 1;
    return respuesta(pedidas);
  }, 60_000, () => ahora);
  return {
    cargar,
    pedidas: () => pedidas,
    avanzar: (ms) => {
      ahora += ms;
    },
  };
}

test('varias a la vez comparten la misma petición', async () => {
  const p = preparar();
  const [a, b, c] = await Promise.all([p.cargar(), p.cargar(), p.cargar()]);
  assert.deepEqual([a, b, c], ['lista', 'lista', 'lista']);
  assert.equal(p.pedidas(), 1);
});

test('dentro del minuto se reutiliza lo pedido', async () => {
  const p = preparar();
  await p.cargar();
  p.avanzar(59_999);
  await p.cargar();
  assert.equal(p.pedidas(), 1);
});

test('pasado el minuto se vuelve a pedir: una campaña retirada deja de salir', async () => {
  const p = preparar((n) => Promise.resolve(n === 1 ? 'con campaña' : 'sin campaña'));
  assert.equal(await p.cargar(), 'con campaña');
  p.avanzar(60_000);
  assert.equal(await p.cargar(), 'sin campaña');
  assert.equal(p.pedidas(), 2);
});

test('si falla, la siguiente vez se vuelve a intentar aunque no haya pasado el minuto', async () => {
  const p = preparar((n) => (n === 1 ? Promise.reject(new Error('HTTP 502')) : Promise.resolve('lista')));
  await assert.rejects(p.cargar(), /HTTP 502/);
  assert.equal(await p.cargar(), 'lista');
  assert.equal(p.pedidas(), 2);
});

test('un fallo de una petición vieja no borra la nueva', async () => {
  let fallarVieja;
  const p = preparar((n) =>
    n === 1
      ? new Promise((_, rechazar) => {
          fallarVieja = () => rechazar(new Error('tarde'));
        })
      : Promise.resolve('nueva')
  );
  const vieja = p.cargar();
  p.avanzar(60_000);
  assert.equal(await p.cargar(), 'nueva');
  fallarVieja();
  await assert.rejects(vieja, /tarde/);
  // La nueva sigue guardada: no se pide una tercera.
  assert.equal(await p.cargar(), 'nueva');
  assert.equal(p.pedidas(), 2);
});
