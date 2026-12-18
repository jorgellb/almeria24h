// Fase 9 del plan SEO (18-dic): las páginas de tema.
// Uso: node --test scripts/probar-seo-temas.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const salida = new URL('../node_modules/.cache/probar-seo/temas.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/seo/temas.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const { presentacionDeTema, cronologiaPorAnios, resumenDeTema } = await import(`${salida.href}?${Date.now()}`);

test('la presentación: párrafos por línea en blanco, sin HTML', () => {
  assert.deepEqual(presentacionDeTema(''), []);
  assert.deepEqual(presentacionDeTema(null), []);
  assert.deepEqual(presentacionDeTema('Uno.\r\n\r\nDos,\nsigue.'), ['Uno.', 'Dos,<br>sigue.']);
  assert.deepEqual(presentacionDeTema('<script>x</script> & "y"'), ['&lt;script&gt;x&lt;/script&gt; &amp; &quot;y&quot;']);
});

test('la cronología va por años, lo último primero, con la hora de Madrid', () => {
  const grupos = cronologiaPorAnios([
    { slug: 'a', titulo: 'A', publicada: '2024-05-01T10:00:00Z' },
    { slug: 'b', titulo: 'B', publicada: '2025-12-31T23:30:00Z' },
    { slug: 'c', titulo: 'C', publicada: '2026-03-01T10:00:00Z' },
    { slug: 'd', titulo: 'D', publicada: null },
  ]);
  // «b» es del 31-dic a las 23:30 en UTC: en Madrid ya es 2026.
  assert.deepEqual(
    grupos.map((g) => [g.anio, g.piezas.map((p) => p.slug)]),
    [
      ['2026', ['c', 'b']],
      ['2024', ['a']],
      ['Sin fecha', ['d']],
    ]
  );
});

test('el resumen es el primer párrafo, recortado', () => {
  assert.equal(resumenDeTema('', 'Palomares'), 'Palomares: todas las noticias de Actualidad Almanzora, en orden.');
  assert.equal(resumenDeTema('Corto.\n\nOtro.', 'X'), 'Corto.');
  const largo = resumenDeTema(`${'palabra '.repeat(40)}fin`, 'X');
  assert.ok(largo.length <= 160 && largo.endsWith('…'), largo);
});
