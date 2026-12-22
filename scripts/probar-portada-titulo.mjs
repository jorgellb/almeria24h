// La portada tiene un título principal (h1) y solo uno.
// Uso: node --test scripts/probar-portada-titulo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const salida = new URL('../node_modules/.cache/probar-portada/MainApp.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/MainApp.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime', '*/visor'],
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.SSR': 'true' },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty' },
  logLevel: 'silent',
});
const { MainApp } = await import(`${salida.href}?${Date.now()}`);

test('la portada lleva un solo h1, con el nombre del diario', () => {
  const html = renderToStaticMarkup(React.createElement(MainApp, { articles: [], secciones: [], porSeccion: {}, destacados: [], videos: [] }));
  const h1 = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/g) ?? [];
  assert.equal(h1.length, 1, `h1 encontrados: ${h1.length}`);
  assert.match(h1[0], /Actualidad Almanzora/);
  // Oculto a la vista pero no a lectores de pantalla ni buscadores.
  assert.match(h1[0], /class="sr-only"/);
});
