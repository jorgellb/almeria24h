// Pruebas del espacio de Comercial Vera en la portada (src/components/EscaparateComercialVera.tsx),
// sin navegador: se compila en memoria con esbuild y se pinta con React en el servidor.
// Uso: node --test scripts/probar-escaparate.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const salida = new URL('../node_modules/.cache/probar-escaparate/Escaparate.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/EscaparateComercialVera.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react'],
  logLevel: 'silent',
});
const { EscaparateComercialVera, urlDelDocumental, AZULEJOS } = await import(`${salida.href}?${Date.now()}`);
const html = renderToStaticMarkup(React.createElement(EscaparateComercialVera));

test('se ve que es publicidad y de quién', () => {
  assert.match(html, /<section[^>]+aria-label="Publicidad: Comercial Vera"/);
  assert.match(html, />Publicidad</);
  assert.match(html, /<img[^>]+alt="Comercial Vera, cerámica y baño\. 50 aniversario"/);
});

test('el documental: su título, su duración y su cartel', () => {
  // El cartel ya lleva escrito «Dos generaciones, un mismo camino»: el rótulo de la ficha es el
  // titular que le dio el periódico, para no decir lo mismo dos veces una al lado de otra.
  const texto = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  assert.match(texto, /50 años construyendo historia en el Levante almeriense/);
  assert.match(html, /36 min/);
  assert.match(html, /<img[^>]+src="\/img\/comercial-vera\/documental\.jpg"/);
  // El cartel y el botón del texto arrancan el mismo vídeo y lo dicen igual.
  assert.equal(html.match(/aria-label="Ver el documental, 36 min: «Dos generaciones, un mismo camino»"/g)?.length, 2);
});

test('se reparte según su propio ancho, no el de la pantalla', () => {
  // Las dos columnas de anuncios aparecen a 1280 px y le quitan sitio: de 1280 a 1600 px de
  // pantalla el bloque tiene unos 880-895 px, y con reglas de pantalla la ficha se quedaba en 300.
  assert.match(html, /<section[^>]+class="[^"]*@container/);
  assert.doesNotMatch(html, /\b(lg|xl):(grid-cols|col-span)-/);
});

test('mide lo mismo que un banner central (Jorge, 22-dic)', () => {
  assert.match(html, /class="escaparate-cv [^"]*@2xl:aspect-\[970\/330\]/);
});

test('YouTube no se carga hasta que el lector pulsa', () => {
  assert.doesNotMatch(html, /<iframe/);
  assert.doesNotMatch(html, /youtube/i, 'ni el marco ni sus miniaturas: nada de YouTube al abrir la portada');
});

test('el reproductor: el dominio sin seguimiento, con sonido y sin vídeos ajenos al final', () => {
  const url = new URL(urlDelDocumental('Iu752Gin1lI', 'https://www.actualidadalmanzora.es'));
  assert.equal(url.origin + url.pathname, 'https://www.youtube-nocookie.com/embed/Iu752Gin1lI');
  assert.equal(url.searchParams.get('autoplay'), '1');
  assert.equal(url.searchParams.get('rel'), '0');
  assert.equal(url.searchParams.get('mute'), null, 'lo arranca el lector con un clic: va con sonido');
  // Sin esto no se podría pausar al encender la radio: sonarían los dos.
  assert.equal(url.searchParams.get('enablejsapi'), '1');
  assert.equal(url.searchParams.get('origin'), 'https://www.actualidadalmanzora.es');
});

test('la web del anunciante, en otra pestaña y marcada como patrocinada', () => {
  const enlace = html.match(/<a[^>]+href="https:\/\/comercial-vera\.es\/"[^>]*>/)?.[0];
  assert.ok(enlace, 'falta el enlace a comercial-vera.es');
  assert.match(enlace, /target="_blank"/);
  assert.match(enlace, /rel="[^"]*sponsored[^"]*"/);
  assert.match(enlace, /rel="[^"]*noopener[^"]*"/);
});

test('cincuenta azulejos, uno por año, de 1976 a 2026', () => {
  assert.equal(AZULEJOS, 50);
  assert.equal(html.match(/data-azulejo=/g)?.length, 50);
  assert.match(html.replace(/<!-- -->/g, ''), /Cincuenta años de Comercial Vera, de 1976 a 2026\./);
  // Sin JavaScript los azulejos se ven: la animación la pone el navegador después, si toca.
  assert.match(html, /data-tira="colocada"/);
});

test('las dos imágenes están en la propia web', () => {
  for (const ruta of ['documental.jpg', 'logo-50-aniversario.jpg']) {
    assert.ok(existsSync(new URL(`../public/img/comercial-vera/${ruta}`, import.meta.url)), ruta);
  }
});
