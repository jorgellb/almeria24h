// Las entradas llevan fecha, nunca «Hace 7 h» ni «Ayer» (Jorge, 18-dic).
// Uso: node --test scripts/probar-fechas.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

const compilar = async (fuente, nombre) => {
  const salida = new URL(`../node_modules/.cache/probar-fechas/${nombre}.mjs`, import.meta.url);
  await build({
    entryPoints: [new URL(`../src/${fuente}`, import.meta.url).pathname],
    outfile: salida.pathname,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}`);
};

const { fechaDeEntrada } = await compilar('lib/format.ts', 'format');
const { fechaCorta } = await compilar('lib/destacados.ts', 'destacados');

const RELATIVO = /Hace|Ayer|Ahora/;
const haceCinco = new Date(Date.now() - 5 * 60_000).toISOString();

test('las tarjetas y los listados: «17 dic 2026», en la hora de Almería', () => {
  assert.equal(fechaDeEntrada('2026-12-17T10:00:00Z'), '17 dic 2026');
  // El servidor va en UTC: lo publicado a las 23:30 UTC ya es el día siguiente aquí.
  assert.equal(fechaDeEntrada('2026-12-17T23:30:00Z'), '18 dic 2026');
  assert.equal(fechaDeEntrada(new Date('2026-06-06T08:00:00Z')), '06 jun 2026');
  assert.doesNotMatch(fechaDeEntrada(haceCinco), RELATIVO);
});

test('las bandas de la portada: «17 de diciembre», también para lo de hace cinco minutos', () => {
  assert.equal(fechaCorta('2026-12-17T10:00:00Z'), '17 de diciembre');
  assert.equal(fechaCorta('2026-12-17T23:30:00Z'), '18 de diciembre');
  assert.doesNotMatch(fechaCorta(haceCinco), RELATIVO);
  assert.equal(fechaCorta(null), '');
  assert.equal(fechaCorta('no es una fecha'), '');
});

test('ninguna entrada se fecha ya con tiempo relativo', async () => {
  const leer = (ruta) => readFile(new URL(`../src/${ruta}`, import.meta.url), 'utf8');
  const tipo = await leer('data/newsData.ts');
  assert.doesNotMatch(tipo, /\btimeAgo\b/, 'el campo «timeAgo» sigue en el tipo');
  for (const ruta of [
    'lib/format.ts',
    'lib/destacados.ts',
    'lib/cms/aArticulo.ts',
    'components/PortadaApertura.tsx',
    'components/TodasLasNoticias.tsx',
    'components/NewsPortal.tsx',
  ]) {
    const fuente = await leer(ruta);
    assert.doesNotMatch(fuente, /`Hace \$\{|'Ayer'|'Ahora mismo'|\btimeAgo\b/, ruta);
  }
});
