// Pruebas del anuncio de la web (src/components/AdCreative.tsx) sin navegador:
// se compila en memoria con esbuild y se pinta con React en el servidor.
// Uso: node --test scripts/probar-anuncios-web.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// El compilado va a node_modules/.cache para que encuentre `react` como el resto del proyecto.
const salida = new URL('../node_modules/.cache/probar-anuncios/AdCreative.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/AdCreative.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
});
const { AdCreative } = await import(`${salida.href}?${Date.now()}`);

const hueco = {
  id: 'centro-5', label: 'Centro 5', formato: 'ancho', active: true, rotationMs: 6000, advertiser: 'Uno',
  media: [
    { id: 'paaaaaa', type: 'image', url: 'https://example.org/uno.jpg', href: 'https://uno.example/', destino: 'auto', advertiser: 'Uno' },
    { id: 'pbbbbbb', type: 'image', url: 'https://example.org/dos.jpg', advertiser: 'Dos' },
  ],
};

test('cada imagen lleva su propio enlace y su marca', () => {
  const html = renderToStaticMarkup(React.createElement(AdCreative, { slot: hueco }));
  assert.equal(html.match(/href="https:\/\/uno\.example\/"/g)?.length, 1);
  assert.equal(html.match(/href=/g)?.length, 1, 'la imagen de «Dos» no tiene enlace');
  assert.ok(html.includes('data-ad-pieza="paaaaaa"'));
  assert.ok(html.includes('data-ad-pieza="pbbbbbb"'));
  assert.ok(html.includes('aria-label="Publicidad: Uno"'));
  assert.ok(html.includes('alt="Dos"'));
  // La segunda no se ve al empezar: ni se enfoca ni se pulsa.
  assert.match(html.match(/<div[^>]*data-ad-pieza="pbbbbbb"[^>]*>/)?.[0] ?? '', /inert=""/);
  assert.doesNotMatch(html.match(/<div[^>]*data-ad-pieza="paaaaaa"[^>]*>/)?.[0] ?? '', /inert/);
});

test('un hueco de antes sigue con un solo enlace para todo', () => {
  const viejo = { ...hueco, href: 'https://cliente.example/', advertiser: 'Campaña', media: hueco.media.map(({ type, url }) => ({ type, url })) };
  const html = renderToStaticMarkup(React.createElement(AdCreative, { slot: viejo }));
  assert.equal(html.match(/href=/g)?.length, 1);
  assert.ok(html.includes('href="https://cliente.example/"'));
});
