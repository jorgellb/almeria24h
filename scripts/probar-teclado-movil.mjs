// El teclado del iPhone tapa lo que está pegado abajo y la página no se entera: solo
// lo dice visualViewport. Aquí, las cuentas de dónde cabe el redactor (23-dic).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const salida = new URL('../node_modules/.cache/probar-teclado-movil/teclado.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/tecladoMovil.ts', import.meta.url).pathname],
  outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent',
});
const { huecoSobreElTeclado } = await import(`${salida.href}?${Date.now()}`);

test('sin teclado no toca nada', () => {
  assert.equal(huecoSobreElTeclado(659, { height: 659, offsetTop: 0, scale: 1 }), null);
  // La barra de atajos del iPad con teclado de verdad, o las barras de Safari al deslizar.
  assert.equal(huecoSobreElTeclado(1074, { height: 1005, offsetTop: 0, scale: 1 }), null);
});

test('con teclado, el panel cabe en lo que se ve, con un margen', () => {
  assert.deepEqual(huecoSobreElTeclado(659, { height: 380, offsetTop: 0, scale: 1 }), { fondo: 372, alto: 364, justo: false });
});

test('si Safari ha desplazado la vista, el panel va con ella', () => {
  assert.deepEqual(huecoSobreElTeclado(659, { height: 380, offsetTop: 200, scale: 1 }), { fondo: 572, alto: 364, justo: false });
});

test('tumbado queda muy poco: solo la caja de escribir', () => {
  assert.equal(huecoSobreElTeclado(343, { height: 150, offsetTop: 40, scale: 1 }).justo, true);
});

test('iOS 26 deja el desplazamiento atascado al cerrar el teclado: sin teclado no se le hace caso', () => {
  assert.equal(huecoSobreElTeclado(659, { height: 659, offsetTop: 180, scale: 1 }), null);
});

test('si el lector ha ampliado la página con los dedos, tampoco se toca', () => {
  assert.equal(huecoSobreElTeclado(659, { height: 330, offsetTop: 100, scale: 2 }), null);
});
