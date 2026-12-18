// Fase 8 del plan SEO (18-dic): las páginas de autor.
// Uso: node --test scripts/probar-seo-autores.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const salida = new URL('../node_modules/.cache/probar-seo/autores.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/seo/autores.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const { esPersona, nombreLegible, direccionDeAutor, indiceDeAutores, resolverAutor, slugDeAutor } = await import(
  `${salida.href}?${Date.now()}`
);

test('la redacción y las cuentas del gestor no son personas', () => {
  for (const firma of ['Editor Actualidad Almanzora', 'Actualidad Almanzora', 'Redacción', 'ramon', 'Jorge', '', null]) {
    assert.equal(esPersona(firma), false, String(firma));
  }
  assert.equal(esPersona('Clemente Flores Montoya'), true);
  assert.equal(direccionDeAutor('JOSE Mª MARTÍNEZ DE HARO'), '/autor/jose-ma-martinez-de-haro');
  assert.equal(direccionDeAutor('Editor Actualidad Almanzora'), null);
});

test('los nombres en mayúsculas se leen bien; los demás no se tocan', () => {
  assert.equal(nombreLegible('JOSE Mª MARTÍNEZ DE HARO'), 'Jose Mª Martínez de Haro');
  assert.equal(nombreLegible('JUAN LUIS PÉREZ TORNELL'), 'Juan Luis Pérez Tornell');
  assert.equal(nombreLegible('Lenox Napier'), 'Lenox Napier');
  assert.equal(nombreLegible('JESUS CAICEDO BERNABÉ*'), 'Jesus Caicedo Bernabé');
  assert.equal(direccionDeAutor('JESUS CAICEDO BERNABÉ*'), '/autor/jesus-caicedo-bernabe');
  assert.equal(slugDeAutor('Andrés Sánchez Bonillo'), 'andres-sanchez-bonillo');
});

test('agrupa las formas de un nombre y ordena lo firmado', () => {
  const indice = indiceDeAutores(
    [
      { slug: 'a', titulo: 'Columna vieja', publicada: '2024-01-01T10:00:00Z', firma: 'Clemente Flores', esColumna: true, quienEs: 'Vecino de Vera' },
      { slug: 'b', titulo: 'Noticia', publicada: '2025-06-01T10:00:00Z', firma: 'CLEMENTE FLORES MONTOYA', esColumna: false },
      { slug: 'c', titulo: 'Columna nueva', publicada: '2026-01-01T10:00:00Z', firma: 'Clemente Flores Montoya', esColumna: true, quienEs: 'Cronista de Vera', retrato: '/r.jpg' },
      { slug: 'd', titulo: 'De la redacción', publicada: '2026-02-01T10:00:00Z', firma: 'Editor Actualidad Almanzora', esColumna: false },
    ],
    [['clemente-flores', 'CLEMENTE FLORES'], ['editoractualidad', 'Editor Actualidad Almanzora']]
  );
  assert.deepEqual([...indice.autores.keys()], ['clemente-flores-montoya']);
  const autor = indice.autores.get('clemente-flores-montoya');
  assert.equal(autor.nombre, 'Clemente Flores Montoya');
  assert.deepEqual(autor.piezas.map((p) => p.slug), ['c', 'b', 'a']);
  assert.equal(autor.quienEs, 'Cronista de Vera');
  assert.equal(autor.retrato, '/r.jpg');
  assert.deepEqual(resolverAutor(indice, 'clemente-flores'), { redirigir: '/autor/clemente-flores-montoya' });
  assert.equal(resolverAutor(indice, 'editoractualidad'), null);
  assert.equal(resolverAutor(indice, 'clemente-flores-montoya').autor.slug, 'clemente-flores-montoya');
});
