// El bloque de noticias de la portada, pintado (Jorge, 21-dic, 23:25): sin la cabecera
// «NOTICIAS» ni su raya negra con «Ver todo», en patrones periodísticos que cambian de diseño,
// con el anuncio central detrás de cada patrón y el intercalado del móvil en medio.
// Uso: node --test scripts/probar-bloque-noticias.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const salida = new URL('../node_modules/.cache/probar-bloque-noticias/BloqueNoticias.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/BloqueNoticias.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.SSR': 'true' },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty' },
  logLevel: 'silent',
});
const { BloqueNoticias } = await import(`${salida.href}?${Date.now()}`);

const pieza = (n) => ({
  id: `n${n}`,
  slug: `n${n}`,
  href: `/n${n}/`,
  title: `Titular número ${n} de una noticia del Levante almeriense con bastantes palabras`,
  subtitle: `Entradilla de la noticia ${n}.`,
  category: n === 7 ? 'mancomunidad' : 'sucesos',
  categoryLabel: n === 7 ? 'Mancomunidad' : 'Sucesos',
  author: 'Redacción',
  publishedAt: '2026-12-17T18:00:00Z',
  fechaCorta: '17 dic 2026',
  imageUrl: `/foto-${n}.jpg`,
  tags: [],
});
const marca = (que, n) => React.createElement('aside', { 'data-prueba': `${que}-${n}` });
const PIEZAS = Array.from({ length: 23 }, (_, n) => pieza(n));
const html = renderToStaticMarkup(
  React.createElement(BloqueNoticias, {
    piezas: PIEZAS,
    medio: [1, 2, 3, 4].map((n) => marca('medio', n)),
    trasPatron: [1, 2, 3, 4].map((n) => marca('tras', n)),
  }),
);
const en = (texto) => html.indexOf(texto);
const de = (n) => en(`href="/n${n}/"`);

test('sin la cabecera «NOTICIAS» a la vista ni «Ver todo», y sin rayas negras', () => {
  assert.doesNotMatch(html, /Ver todo/);
  // El borde oscuro del botón al pasar el ratón no es una raya.
  assert.doesNotMatch(html, /(?<!hover:)border-zinc-900/);
  // El título sigue para los lectores de pantalla y los buscadores, pero no se ve.
  const titulo = html.match(/<h2[^>]*>Noticias<\/h2>/)?.[0] ?? '';
  assert.match(titulo, /sr-only/, `el h2 «Noticias» debe ser invisible: ${titulo}`);
});

test('cuatro patrones a la vista, cada uno con su diseño y cinco noticias, en orden de fecha', () => {
  const disenos = [...html.matchAll(/data-diseno="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(disenos, ['abridor', 'columnas', 'doble', 'rio']);
  for (let n = 0; n < 20; n++) assert.ok(de(n) > -1, `falta la ${n}`);
  for (let n = 1; n < 20; n++) assert.ok(de(n) > de(n - 1), `la ${n} va detrás de la ${n - 1}`);
  assert.equal(de(20), -1, 'la 21.ª espera a «Mostrar más»');
  assert.match(html, /Mostrar más noticias/);
  assert.match(html, />3</, 'quedan tres');
});

test('el anuncio del móvil va en medio de cada patrón y el central, detrás', () => {
  for (let p = 1; p <= 4; p++) {
    const primera = de((p - 1) * 5);
    const ultima = de(p * 5 - 1);
    const medio = en(`data-prueba="medio-${p}"`);
    const tras = en(`data-prueba="tras-${p}"`);
    assert.ok(medio > primera && medio < ultima, `patrón ${p}: el del móvil, dentro`);
    assert.ok(tras > ultima, `patrón ${p}: el central, detrás`);
    if (p < 4) assert.ok(tras < de(p * 5), `patrón ${p}: el central, antes del siguiente`);
  }
});

test('lo periodístico: entradilla en las grandes, sección y fecha en todas, y el sello de la Mancomunidad', () => {
  assert.match(html, /Entradilla de la noticia 0\./, 'la grande del primer patrón lleva entradilla');
  assert.equal((html.match(/17 dic 2026/g) ?? []).length, 20, 'cada noticia con su fecha');
  assert.ok((html.match(/>Sucesos</g) ?? []).length >= 19, 'cada noticia con su sección');
  assert.match(html, /Mancomunidad/);
});

test('con pocas noticias, un solo patrón corto y sin botón', () => {
  const corto = renderToStaticMarkup(
    React.createElement(BloqueNoticias, { piezas: PIEZAS.slice(0, 3), medio: [], trasPatron: [] }),
  );
  assert.deepEqual([...corto.matchAll(/data-diseno="([a-z]+)"/g)].map((m) => m[1]), ['rio']);
  assert.doesNotMatch(corto, /Mostrar más noticias/);
  assert.equal(renderToStaticMarkup(React.createElement(BloqueNoticias, { piezas: [], medio: [], trasPatron: [] })), '');
});

test('las entradillas recortadas no llevan además `block` ni `flex`, que anulan el recorte', () => {
  // `line-clamp` recorta con su propio `display`; un `block` a cualquier ancho lo pisa y la
  // entradilla sale entera, como pasó en las tres columnas (21-dic).
  const conRecorte = [...html.matchAll(/class="([^"]*line-clamp-\d[^"]*)"/g)].map((m) => m[1]);
  assert.ok(conRecorte.length >= 10, `pocas entradillas: ${conRecorte.length}`);
  for (const clases of conRecorte) {
    assert.doesNotMatch(clases, /(^|\s)([\w@-]+:)?(block|flex|grid|inline)(\s|$)/, clases);
  }
});
