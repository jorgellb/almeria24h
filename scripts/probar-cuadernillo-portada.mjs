// Pruebas del cuadernillo de la portada (src/components/CuadernilloPortada.tsx), sin navegador:
// se compila en memoria con esbuild y se pinta con React en el servidor.
// Uso: node --test scripts/probar-cuadernillo-portada.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const salida = new URL('../node_modules/.cache/probar-cuadernillo-portada/Cuadernillo.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/CuadernilloPortada.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react'],
  logLevel: 'silent',
});
const { CuadernilloPortada } = await import(`${salida.href}?${Date.now()}`);
const html = renderToStaticMarkup(React.createElement(CuadernilloPortada));

test('es un solo enlace a la página del cuadernillo, con su nombre', () => {
  assert.equal(html.match(/<a /g)?.length, 1);
  assert.match(html, /<a href="\/especial-navidad-2026\/"/);
  assert.match(html, /Especial Navidad 2026/);
  assert.match(html, /Abrir el cuadernillo/);
});

test('la portada no baja el PDF ni monta el visor', () => {
  assert.doesNotMatch(html, /\.pdf|data-pdf|almanzora-flipbook/);
});

test('mide lo mismo que un banner central', () => {
  assert.match(html, /@2xl:aspect-\[970\/330\]/);
});

test('sus imágenes están en la propia web y no frenan la apertura', () => {
  const imagenes = [...html.matchAll(/<img[^>]+>/g)].map(([img]) => img);
  assert.equal(imagenes.length, 4);
  for (const img of imagenes) {
    assert.match(img, /loading="lazy"/);
    const ruta = img.match(/src="([^"]+)"/)[1];
    assert.ok(existsSync(new URL(`../public${ruta}`, import.meta.url)), ruta);
  }
});

test('en la portada va justo encima de Comercial Vera', () => {
  const portal = readFileSync(new URL('../src/components/NewsPortal.tsx', import.meta.url), 'utf8');
  assert.match(portal, /<CuadernilloPortada \/>\s*<EscaparateComercialVera \/>/);
});

test('las visitas de Navidad: tres dibujos detrás de la tapa, mudos y sin imágenes nuevas (22-dic)', () => {
  assert.equal(html.match(/class="cp-visita /g)?.length, 3);
  assert.ok(html.indexOf('cp-visitas') < html.indexOf('class="cp-tapa"'), 'la tapa va encima y las esconde');
  assert.match(html, /<span aria-hidden="true" class="cp-libro/);
  // Sin JavaScript o con «Reducir movimiento», el reno se ve asomado y quieto.
  assert.match(html, /data-escena="quieta"/);
});
