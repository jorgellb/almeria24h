// El muro de vídeos de la portada (src/components/BloqueVideos.tsx), pintado en el
// servidor sin navegador. Revisión del 20-dic con un validador de HTML: cada tarjeta
// es un <button> y llevaba dos <div> dentro, que el HTML no permite (un botón solo
// admite contenido de frase: <span>, <img>…). Y un vídeo sin título dejaba el botón
// sin nombre para un lector de pantalla.
// Uso: node --test scripts/probar-muro-videos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const salida = new URL('../node_modules/.cache/probar-muro-videos/BloqueVideos.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/BloqueVideos.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
});
const { BloqueVideos } = await import(salida.href);

const videos = [
  { id: 1, youtube_id: 'fBcpK7hx4Dk', titulo: 'La feria de Vera, desde el aire', orden: 1, activo: true },
  { id: 2, youtube_id: 'wK_VdQ-4u5k', titulo: '', orden: 2, activo: true },
];
const html = renderToStaticMarkup(React.createElement(BloqueVideos, { videos }));
const botones = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ atributos: m[1], dentro: m[2] }));
const tarjetas = botones.filter((b) => b.dentro.includes('i.ytimg.com'));

test('el muro pinta una tarjeta por vídeo', () => {
  assert.equal(tarjetas.length, 2, html.slice(0, 300));
});

test('ningún botón del muro lleva un <div> dentro: solo contenido de frase', () => {
  for (const b of botones) assert.doesNotMatch(b.dentro, /<div\b/, b.dentro.slice(0, 200));
});

test('cada tarjeta tiene nombre, también la del vídeo sin título', () => {
  for (const t of tarjetas) {
    const texto = t.dentro.replace(/<[^>]+>/g, '').trim();
    const etiqueta = /aria-label="([^"]+)"/.exec(t.atributos)?.[1];
    assert.ok(texto || etiqueta, `tarjeta sin nombre: ${t.atributos}`);
  }
  assert.match(tarjetas[0].dentro, /La feria de Vera, desde el aire/);
});
