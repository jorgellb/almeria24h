// Pruebas del logotipo (src/components/Logo.tsx) sin navegador: se compila en
// memoria con esbuild y se pinta con React en el servidor.
//
// El JPG original mide 2.008 px y pesa 85 KB, y se descargaba en todas las
// páginas para verse a 150-460 px. Ahora va en WebP a tres anchos y el
// navegador elige el suyo según la pantalla.
// Uso: node --test scripts/probar-logo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { statSync } from 'node:fs';
import sharp from 'sharp';

const salida = new URL('../node_modules/.cache/probar-logo/Logo.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/Logo.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
});
const { Logo } = await import(salida.href);

const pintar = (variante) => renderToStaticMarkup(React.createElement(Logo, { variante }));
const atributo = (html, nombre) => html.match(new RegExp(`${nombre}="([^"]*)"`, 'i'))?.[1] ?? null;
const publico = (ruta) => new URL(`../public${ruta}`, import.meta.url).pathname;

test('el logotipo se sirve en WebP a 480, 960 y 1.440 px, no el JPG de 2.008 px', () => {
  for (const variante of ['cabecera', 'pie', 'compacto']) {
    const html = pintar(variante);
    assert.match(atributo(html, 'src'), /^\/img\/logo\/actualidad-almanzora-960\.webp$/, variante);
    const candidatos = atributo(html, 'srcset').split(',').map((c) => c.trim());
    assert.deepEqual(candidatos, [
      '/img/logo/actualidad-almanzora-480.webp 480w',
      '/img/logo/actualidad-almanzora-960.webp 960w',
      '/img/logo/actualidad-almanzora-1440.webp 1440w',
    ]);
    assert.doesNotMatch(html, /Logo2\.jpg/);
  }
});

test('cada variante dice al navegador a qué ancho se ve, para que no baje de más', () => {
  assert.equal(atributo(pintar('cabecera'), 'sizes'), '(min-width: 640px) 460px, 240px');
  assert.equal(atributo(pintar('pie'), 'sizes'), '240px');
  assert.equal(atributo(pintar('compacto'), 'sizes'), '160px');
});

test('los tres ficheros existen, con su ancho, la proporción del original y poco peso', async () => {
  for (const ancho of [480, 960, 1440]) {
    const ruta = publico(`/img/logo/actualidad-almanzora-${ancho}.webp`);
    const { width, height, format } = await sharp(ruta).metadata();
    assert.equal(format, 'webp');
    assert.equal(width, ancho);
    assert.ok(Math.abs(width / height - 2008 / 442) < 0.02, `proporción de ${ancho}`);
    assert.ok(statSync(ruta).size < { 480: 15_000, 960: 30_000, 1440: 50_000 }[ancho], `peso de ${ancho}: ${statSync(ruta).size} B`);
  }
});

test('el logotipo conserva el alt y las medidas que reservan su hueco al cargar', () => {
  const html = pintar('cabecera');
  assert.equal(atributo(html, 'alt'), 'Actualidad Almanzora');
  assert.equal(atributo(html, 'height'), '62');
  assert.equal(atributo(html, 'width'), String(Math.round(62 * (2008 / 442))));
  assert.match(atributo(html, 'class'), /logo-marca logo-marca--cabecera/);
});
