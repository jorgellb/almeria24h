// El icono de la pestaña es el de la casa, no el de Astro.
// Uso: node --test scripts/probar-favicon.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const raiz = new URL('../', import.meta.url);
const leer = (ruta) => readFile(new URL(ruta, raiz));
const existe = (ruta) =>
  access(new URL(ruta, raiz)).then(
    () => true,
    () => false,
  );

/** Ancho y alto de un PNG, de su cabecera IHDR. */
const medidaPng = (datos) => {
  assert.equal(datos.subarray(1, 4).toString('latin1'), 'PNG');
  return [datos.readUInt32BE(16), datos.readUInt32BE(20)];
};

test('el favicon.svg de Astro ya no está ni se enlaza', async () => {
  // Chrome prefiere el SVG a cualquier PNG, vaya donde vaya en la cabecera:
  // por eso la pestaña enseñaba la «A» de Astro (Jorge, 18-dic).
  assert.equal(await existe('public/favicon.svg'), false);
  const layout = (await leer('src/layouts/Layout.astro')).toString();
  assert.doesNotMatch(layout, /favicon\.svg/);
});

test('favicon.ico lleva el icono de la casa en 16, 32 y 48 px', async () => {
  // Es el que piden por su cuenta los navegadores, los marcadores y Google
  // (que quiere un múltiplo de 48). El de Astro era un PNG de 32 renombrado.
  const ico = await leer('public/favicon.ico');
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1, 'no es un .ico');
  const cuantas = ico.readUInt16LE(4);
  const medidas = [];
  for (let i = 0; i < cuantas; i++) medidas.push(ico.readUInt8(6 + i * 16) || 256);
  assert.deepEqual(
    medidas.sort((a, b) => a - b),
    [16, 32, 48],
  );
});

test('los iconos grandes existen, miden lo que dicen y se enlazan', async () => {
  const layout = (await leer('src/layouts/Layout.astro')).toString();
  assert.deepEqual(medidaPng(await leer('public/apple-touch-icon.png')), [180, 180]);
  assert.deepEqual(medidaPng(await leer('public/icono-192.png')), [192, 192]);
  assert.match(layout, /<link rel="icon" href="\/favicon\.ico" sizes="48x48" \/>/);
  assert.match(
    layout,
    /<link rel="icon" type="image\/png" sizes="192x192" href="\/icono-192\.png" \/>/,
  );
  assert.match(layout, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" \/>/);
});

test('el icono de 192 px está comprimido: el móvil lo pide al abrir la web', async () => {
  // Pesaba 19 KB. Con paleta de 256 colores y sin tramado (un mapa de dos azules)
  // no se distingue del original ampliado al doble, y se queda en 10.
  const datos = await leer('public/icono-192.png');
  assert.deepEqual(medidaPng(datos), [192, 192]);
  assert.ok(datos.length < 12 * 1024, `pesa ${datos.length} bytes`);
});
