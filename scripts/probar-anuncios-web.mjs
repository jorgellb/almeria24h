// Pruebas del anuncio de la web (src/components/AdCreative.tsx) sin navegador:
// se compila en memoria con esbuild y se pinta con React en el servidor.
// Uso: node --test scripts/probar-anuncios-web.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// El compilado va a node_modules/.cache para que encuentre `react` como el resto del proyecto.
const salida = new URL('../node_modules/.cache/probar-anuncios/AdCreative.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/AdCreative.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
});
const { AdCreative } = await import(`${salida.href}?${Date.now()}`);

const hueco = {
  id: 'centro-5', label: 'Centro 5', formato: 'ancho', active: true, rotationMs: 6000, advertiser: 'Uno',
  media: [
    { id: 'paaaaaa', type: 'image', url: 'https://example.org/uno.jpg', href: 'https://uno.example/', destino: 'auto', advertiser: 'Uno' },
    { id: 'pbbbbbb', type: 'image', url: 'https://example.org/dos.jpg', advertiser: 'Dos' },
  ],
};

test('cada imagen lleva su propio enlace y su marca', () => {
  const html = renderToStaticMarkup(React.createElement(AdCreative, { slot: hueco }));
  assert.equal(html.match(/href="https:\/\/uno\.example\/"/g)?.length, 1);
  assert.equal(html.match(/href=/g)?.length, 1, 'la imagen de «Dos» no tiene enlace');
  assert.ok(html.includes('data-ad-pieza="paaaaaa"'));
  assert.ok(html.includes('data-ad-pieza="pbbbbbb"'));
  assert.ok(html.includes('aria-label="Publicidad: Uno"'));
  assert.ok(html.includes('alt="Dos"'));
  // La segunda no se ve al empezar: ni se enfoca ni se pulsa.
  assert.match(html.match(/<div[^>]*data-ad-pieza="pbbbbbb"[^>]*>/)?.[0] ?? '', /inert=""/);
  assert.doesNotMatch(html.match(/<div[^>]*data-ad-pieza="paaaaaa"[^>]*>/)?.[0] ?? '', /inert/);
});

test('un hueco de antes sigue con un solo enlace para todo', () => {
  const viejo = { ...hueco, href: 'https://cliente.example/', advertiser: 'Campaña', media: hueco.media.map(({ type, url }) => ({ type, url })) };
  const html = renderToStaticMarkup(React.createElement(AdCreative, { slot: viejo }));
  assert.equal(html.match(/href=/g)?.length, 1);
  assert.ok(html.includes('href="https://cliente.example/"'));
});

test('una pieza subida al gestor sale en WebP con el original de respaldo; la de fuera, tal cual', () => {
  const pieza = (url) => ({ id: 'centro-6', label: 'Centro 6', formato: 'ancho', active: true, advertiser: 'Tres', media: [{ id: 'pcccccc', type: 'image', url, advertiser: 'Tres' }] });
  const delGestor = renderToStaticMarkup(React.createElement(AdCreative, { slot: pieza('https://cms.actualidadalmanzora.es/wp-content/uploads/piezas/c7f7ed21fa500f86.gif') }));
  assert.match(delGestor, /<picture[^>]*><source type="image\/webp" srcSet="\/foto\/1600\/piezas\/c7f7ed21fa500f86\.gif"\/><img src="https:\/\/cms\.actualidadalmanzora\.es\/wp-content\/uploads\/piezas\/c7f7ed21fa500f86\.gif"/);
  const deFuera = renderToStaticMarkup(React.createElement(AdCreative, { slot: pieza('https://example.org/tres.gif') }));
  assert.doesNotMatch(deFuera, /<picture|\/foto\//);
  assert.match(deFuera, /<img src="https:\/\/example\.org\/tres\.gif"/);
});

// El carril lateral, compilado igual. Sin navegador no corre el efecto que pide la
// lista: es justo lo que pinta el servidor y lo que se ve mientras llega.
const salidaCarril = new URL('../node_modules/.cache/probar-anuncios/AdRail.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/AdRail.tsx', import.meta.url).pathname],
  outfile: salidaCarril.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  define: { 'import.meta.env.DEV': 'false' },
  logLevel: 'silent',
});
const { AdRail } = await import(`${salidaCarril.href}?${Date.now()}`);

test('mientras llega la lista de anuncios, el carril ya ocupa su sitio', () => {
  // Si no lo ocupa, la columna de la noticia se estrecha y se corre de lado al
  // llegar los anuncios: era el salto de 0,59 en Opinión a 1.400 px (17-dic).
  for (const side of ['left', 'right']) {
    const html = renderToStaticMarkup(React.createElement(AdRail, { side }));
    assert.match(html, new RegExp(`<aside[^>]*data-ad-rail="${side}"`), side);
    assert.match(html, /width:300px/, side);
  }
});

test('el carril derecho se coloca al final aunque vaya antes en el HTML', () => {
  // Las páginas ponen los dos carriles ANTES de la columna: el HTML llega a
  // trozos y, si el derecho venía detrás, el navegador pintaba la columna a
  // todo lo ancho y la estrechaba al llegar el carril (salto de 0,155 en la
  // portada a 1.400 px, 17-dic). Con `order-last` se ve a la derecha igual.
  const derecho = renderToStaticMarkup(React.createElement(AdRail, { side: 'right' }));
  const izquierdo = renderToStaticMarkup(React.createElement(AdRail, { side: 'left' }));
  assert.match(derecho, /<aside class="[^"]*\border-last\b/);
  assert.doesNotMatch(izquierdo, /order-last/);
});

test('el carril derecho aparece a 1.280 px, el izquierdo a 1.600, y nada sale dos veces', async () => {
  // A 1.280 px de ancho llegan los portátiles de 1.366×768 y los Full HD con el
  // escalado de Windows al 150 %: sin carril, no veían ningún anuncio sin bajar
  // (Jorge, 18-dic). El corte es el mismo para el carril y para el intercalado:
  // si no coincidieran, entre los dos habría anchos sin anuncio o con el anuncio
  // dos veces.
  const { readFile } = await import('node:fs/promises');
  const fuente = await readFile(new URL('../src/components/AdRail.tsx', import.meta.url), 'utf8');
  const derecho = renderToStaticMarkup(React.createElement(AdRail, { side: 'right' }));
  const izquierdo = renderToStaticMarkup(React.createElement(AdRail, { side: 'left' }));
  assert.match(derecho, /<aside class="hidden min-\[1280px\]:block\b/);
  // El izquierdo, desde 1.600: con los dos, a la noticia le queda el mismo ancho
  // que a 1.280 con uno (Jorge, 18-dic). Hasta entonces sus anuncios van en el
  // derecho y se retiran de ahí justo cuando aparece el suyo.
  assert.match(izquierdo, /<aside class="hidden min-\[1600px\]:block\b/);
  assert.match(fuente, /<div key=\{slot\.id\} className="min-\[1600px\]:hidden">/);
  assert.doesNotMatch(fuente, /min-\[1800px\]/);
  assert.match(fuente, /const INLINE_VISIBILITY = 'min-\[1280px\]:hidden';/);
  const paginas = ['components/MainApp.tsx', 'pages/seccion/[slug].astro', 'pages/entrada/[slug].astro', 'pages/pagina/[slug].astro', 'pages/podcast/[slug].astro', 'pages/podcast/index.astro', 'pages/tiempo.astro', 'pages/agenda.astro'];
  for (const p of paginas) {
    const pagina = await readFile(new URL(`../src/${p}`, import.meta.url), 'utf8');
    assert.match(pagina, /justify-center gap-6 px-0 min-\[1280px\]:px-6/, `${p}: el margen de los carriles no cambia a 1.280`);
    assert.doesNotMatch(pagina, /min-\[1400px\]/, `${p}: queda un corte a 1.400`);
  }
});

test('en todas las páginas, los dos carriles van antes de la columna', async () => {
  const { readFile } = await import('node:fs/promises');
  const paginas = ['components/MainApp.tsx', 'pages/seccion/[slug].astro', 'pages/entrada/[slug].astro', 'pages/pagina/[slug].astro', 'pages/podcast/[slug].astro', 'pages/podcast/index.astro', 'pages/tiempo.astro', 'pages/agenda.astro'];
  for (const p of paginas) {
    const fuente = await readFile(new URL(`../src/${p}`, import.meta.url), 'utf8');
    const izq = fuente.indexOf('<AdRail side="left"');
    const der = fuente.indexOf('<AdRail side="right"');
    const columna = fuente.indexOf('min-w-0 flex-1', izq);
    assert.ok(izq > -1 && der > -1 && columna > -1, `${p}: no encuentro carriles y columna`);
    assert.ok(der < columna, `${p}: el carril derecho va detrás de la columna`);
  }
});

const PAGINAS_ASTRO_CON_CARRILES = ['pages/seccion/[slug].astro', 'pages/entrada/[slug].astro', 'pages/pagina/[slug].astro', 'pages/podcast/[slug].astro', 'pages/podcast/index.astro', 'pages/tiempo.astro', 'pages/agenda.astro'];

test('las páginas con anuncios precargan la lista desde la cabecera', async () => {
  // Sin esto la lista se pedía al activarse el carril, 2,3-3,6 s después de
  // abrir una noticia en escritorio, y el anuncio del carril era el LCP (17-dic).
  // `crossorigin` hace falta para que el fetch de adsClient.ts use la precarga.
  const { readFile } = await import('node:fs/promises');
  const layout = await readFile(new URL('../src/layouts/Layout.astro', import.meta.url), 'utf8');
  assert.match(layout, /\{anuncios && <link rel="preload" href="\/api\/ads\.json" as="fetch" crossorigin="anonymous" \/>\}/);
  for (const p of ['pages/index.astro', ...PAGINAS_ASTRO_CON_CARRILES]) {
    const fuente = await readFile(new URL(`../src/${p}`, import.meta.url), 'utf8');
    assert.match(fuente, /<Layout\b[^>]*\banuncios\b/, `${p}: no pide la precarga de la lista`);
  }
});

test('los carriles se activan al cargar, sin esperar a que el navegador esté ocioso', async () => {
  // En escritorio el carril se ve nada más abrir; con `client:idle` esperaba
  // 0,1-1,4 s después de leerse la página. Los anuncios de dentro del texto
  // quedan por debajo de la pantalla y siguen esperando (`client:idle`).
  const { readFile } = await import('node:fs/promises');
  for (const p of PAGINAS_ASTRO_CON_CARRILES) {
    const fuente = await readFile(new URL(`../src/${p}`, import.meta.url), 'utf8');
    const carriles = fuente.match(/<AdRail side="(left|right)"[^>]*\/>/g) ?? [];
    assert.equal(carriles.length, 2, `${p}: carriles encontrados ${carriles.length}`);
    for (const c of carriles) assert.match(c, /client:load/, `${p}: ${c}`);
  }
});

test('la lista sigue fresca cuando el carril usa la precarga', async () => {
  // Con `max-age=0`, el navegador daba por caducada la respuesta precargada al
  // usarla (el carril se activa 1-3 s después) y, por `stale-while-revalidate`,
  // volvía a pedirla en segundo plano: dos peticiones por visita (17-dic).
  // Pocos segundos bastan; más alargaría lo que tarda en verse un cambio del panel.
  const { readFile } = await import('node:fs/promises');
  const fuente = await readFile(new URL('../src/pages/api/ads.json.ts', import.meta.url), 'utf8');
  const cabecera = /'Cache-Control': '(public[^']*)'/.exec(fuente)?.[1] ?? '';
  const maxAge = Number(/(?:^|[ ,])max-age=(\d+)/.exec(cabecera)?.[1]);
  assert.ok(maxAge >= 10 && maxAge <= 30, `max-age=${maxAge} en «${cabecera}»`);
});
