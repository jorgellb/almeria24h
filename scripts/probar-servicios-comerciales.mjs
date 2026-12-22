/*
  Lo que la página de contacto ofrece a un anunciante (src/lib/comercial/servicios.ts).

  22-dic (Jorge): fuera «Producción y cobertura» —cobertura de eventos,
  retransmisión en directo, vídeo y fotografía—: el medio no da esos servicios.
  Ni en los bloques de /contacto, ni en el formulario, ni en lo que el asistente
  comercial sabe del catálogo, ni en la descripción de la página.
*/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

/* servicios.ts importa sin extensión (como lo pide Astro): se empaqueta para node. */
const salida = new URL('../node_modules/.cache/probar-servicios-comerciales/servicios.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/comercial/servicios.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const { FAMILIAS, SERVICIOS, esServicio, nombreDeServicio, catalogoParaElModelo } = await import(`${salida.href}?${Date.now()}`);

const RETIRADOS = ['cobertura', 'directo', 'audiovisual'];

test('contacto ofrece diario, radio y contenido de marca; ya no producción y cobertura', () => {
  assert.deepEqual(
    FAMILIAS.map((f) => f.id),
    ['web', 'radio', 'contenido']
  );
  assert.deepEqual(SERVICIOS.filter((s) => RETIRADOS.includes(s.id)).map((s) => s.id), []);
});

test('el formulario y la API no aceptan los servicios retirados', () => {
  for (const id of RETIRADOS) assert.equal(esServicio(id), false, id);
});

test('el asistente comercial no conoce la cobertura, la retransmisión ni el vídeo', () => {
  const catalogo = catalogoParaElModelo();
  assert.doesNotMatch(catalogo, /cobertura|retransmisi|v[ií]deo y fotograf|producci[oó]n/i);
});

test('las peticiones antiguas de un servicio retirado se siguen leyendo en el panel', () => {
  assert.equal(nombreDeServicio('cobertura'), 'Cobertura de evento');
  assert.equal(nombreDeServicio('directo'), 'Retransmisión en directo');
  assert.equal(nombreDeServicio('audiovisual'), 'Vídeo y fotografía');
  assert.equal(nombreDeServicio('no-existe'), null);
});

test('la descripción de /contacto no promete cobertura de eventos', () => {
  const pagina = readFileSync(new URL('../src/pages/contacto.astro', import.meta.url), 'utf8');
  assert.doesNotMatch(pagina, /cobertura de eventos|retransmisi/i);
});
