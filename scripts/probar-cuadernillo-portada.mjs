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
  external: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react', '*/visor'],
  logLevel: 'silent',
});
const { CuadernilloPortada } = await import(`${salida.href}?${Date.now()}`);
const libro = { titulo: 'Especial Navidad 2026', pagina: '/especial-navidad-2026/', tapa: '/img/cuadernillo-navidad-2026/portada.webp' };
const pintar = (pdf) => renderToStaticMarkup(React.createElement(CuadernilloPortada, { ...libro, pdf }));
const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');

test('es el libro que se hojea, con su PDF y su página (Jorge, 22-dic)', () => {
  const html = pintar('/pdf/2026/12/navidad.pdf?v=1');
  assert.match(html, /class="almanzora-flipbook cp-espera" data-pdf="\/pdf\/2026\/12\/navidad\.pdf\?v=1" data-pagina="\/especial-navidad-2026\/"/);
  assert.match(html, /<a href="\/especial-navidad-2026\/"/, 'sin JavaScript queda la tapa con su enlace');
  assert.match(html, /<img[^>]+loading="lazy"/);
  assert.ok(existsSync(new URL('../public' + libro.tapa, import.meta.url)));
});

test('las visitas de Navidad: tres dibujos, mudos y sin imágenes nuevas (Jorge, 22-dic)', () => {
  const html = pintar('/pdf/2026/12/navidad.pdf');
  assert.equal(html.match(/class="cp-visita /g)?.length, 3);
  assert.match(html, /<span class="cp-visitas" data-escena="quieta" aria-hidden="true">/);
  assert.equal(html.match(/<img/g).length, 1);
});

test('sin PDF queda la tapa con su enlace, sin libro que montar', () => {
  const html = pintar(null);
  assert.doesNotMatch(html, /data-pdf/);
  assert.match(html, /<a href="\/especial-navidad-2026\/"/);
});

test('en la portada va justo encima de Comercial Vera', () => {
  assert.match(leer('src/components/NewsPortal.tsx'), /<CuadernilloPortada \{\.\.\.cuadernillo\} \/>\}\s*<EscaparateComercialVera \/>/);
});

test('en la portada el libro solo se carga al verlo', () => {
  assert.match(leer('src/lib/flipbook/montar.ts'), /dataset\.pagina \? '0px'/);
});
