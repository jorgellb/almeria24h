// Las fuentes de letra se sirven desde la propia web, no desde Google.
// Uso: node --test scripts/probar-fuentes.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const config = (await import('../astro.config.mjs')).default;
const fuente = (ruta) => readFile(new URL(`../${ruta}`, import.meta.url), 'utf8');

/*
  Las quince caras que cargaba Google el 17-dic, medidas en 21 páginas con el
  navegador (document.fonts): todas se usan en alguna. Se conservan tal cual
  para que la letra se vea igual; una cara de más es un fichero más, y una de
  menos haría que el navegador la imitase engordando o inclinando otra.
*/
const CARAS = [
  'IBM Plex Mono 400 normal', 'IBM Plex Mono 500 normal',
  'Inter 400 normal', 'Inter 500 normal', 'Inter 600 normal', 'Inter 700 normal', 'Inter 800 normal',
  'Merriweather 300 normal', 'Merriweather 400 normal', 'Merriweather 700 normal', 'Merriweather 300 italic',
  'Playfair Display 700 normal', 'Playfair Display 800 normal', 'Playfair Display 900 normal', 'Playfair Display 700 italic',
  // Las finas de la banda de la Mancomunidad (17-dic). Las rectas van en el fichero variable que
  // ya se bajaba; la cursiva, con dos grosores en vez de uno, pasa de 23 a 39 KB.
  'Playfair Display 400 normal', 'Playfair Display 500 normal', 'Playfair Display 400 italic',
];

test('la configuración declara exactamente estas caras', () => {
  const caras = [];
  for (const f of config.fonts ?? []) {
    for (const peso of f.weights ?? [400]) for (const estilo of f.styles ?? ['normal', 'italic']) caras.push(`${f.name} ${peso} ${estilo}`);
  }
  assert.deepEqual([...new Set(caras)].sort(), [...CARAS].sort());
});

test('solo el juego de caracteres latino, que lleva tildes, eñes, ¿, ¡ y €', () => {
  for (const f of config.fonts ?? []) assert.deepEqual(f.subsets, ['latin'], f.name);
});

test('cada familia tiene una letra de reserva genérica, para ajustar sus medidas', () => {
  const genericas = new Set(['serif', 'sans-serif', 'monospace']);
  for (const f of config.fonts ?? []) assert.ok(f.fallbacks?.some((x) => genericas.has(x)), f.name);
});

test('la cabecera ya no pide nada a Google', async () => {
  const layout = await fuente('src/layouts/Layout.astro');
  assert.doesNotMatch(layout, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
  assert.match(layout, /<Font\b/);
});

test('la política de seguridad no deja cargar letras ni estilos de Google', async () => {
  const csp = config.security?.csp;
  const texto = JSON.stringify(csp);
  assert.doesNotMatch(texto, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
});

test('se precargan las letras rectas de titulares, cuerpo e interfaz, por estilo', async () => {
  // Por grosor no vale: Astro apunta cada fichero con su primer grosor (17-dic,
  // la precarga del 400 de Merriweather no salía porque el fichero era «300»).
  const layout = await fuente('src/layouts/Layout.astro');
  for (const v of ['--fuente-titulares', '--fuente-cuerpo', '--fuente-interfaz']) {
    assert.match(layout, new RegExp(`<Font cssVariable="${v}" preload={\\[{ style: 'normal' }\\]} />`), v);
  }
  assert.match(layout, /<Font cssVariable="--fuente-rotulos" \/>/);
});
