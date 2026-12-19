// Pruebas del anuncio de la web (src/components/AdCreative.tsx) sin navegador:
// se compila en memoria con esbuild y se pinta con React en el servidor.
// Uso: node --test scripts/probar-anuncios-web.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';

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

// El mismo carril en modo desarrollo: ahí los huecos vacíos se pintan con su
// identificador, y se ve qué hueco sale en qué carril sin campañas de verdad.
const salidaCarrilDev = new URL('../node_modules/.cache/probar-anuncios/AdRail-dev.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/AdRail.tsx', import.meta.url).pathname],
  outfile: salidaCarrilDev.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  define: { 'import.meta.env.DEV': 'true' },
  logLevel: 'silent',
});
const { AdRail: AdRailDev } = await import(`${salidaCarrilDev.href}?${Date.now()}`);

/* Las once plantillas con los dos carriles: la portada (isla de React) y las páginas. */
const PLANTILLAS_CON_CARRILES = [
  'components/MainApp.tsx', 'pages/agenda.astro', 'pages/autor/index.astro', 'pages/autor/[slug].astro',
  'pages/entrada/[slug].astro', 'pages/pagina/[slug].astro', 'pages/podcast/index.astro',
  'pages/podcast/[slug].astro', 'pages/seccion/[slug].astro', 'pages/tema/[slug].astro', 'pages/tiempo.astro',
];

test('mientras llega la lista de anuncios, el carril ya ocupa su sitio', () => {
  // Si no lo ocupa, la columna de la noticia se estrecha y se corre de lado al
  // llegar los anuncios: era el salto de 0,59 en Opinión a 1.400 px (17-dic).
  for (const side of ['left', 'right']) {
    const html = renderToStaticMarkup(React.createElement(AdRail, { side }));
    assert.match(html, new RegExp(`<aside[^>]*data-ad-rail="${side}"`), side);
    // El ancho lo da la clase (global.css), no un atributo `style`: un atributo
    // no admite consultas de pantalla, y la banda se estrecha en los portátiles.
    assert.match(html, /<aside class="[^"]*\bbanda-anuncios\b/, side);
    assert.doesNotMatch(html, /style=/, side);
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

test('los dos carriles aparecen a 1.280 px y nada sale dos veces', async () => {
  // Jorge, 18-dic: «los portátiles de 13 y 14 pulgadas se tienen que ver las dos
  // bandas laterales». Ven la web entre 1.280 y 1.536 px: antes el izquierdo no
  // aparecía hasta 1.600 y sus anuncios los acogía el derecho. Ahora salen los
  // dos desde 1.280, más estrechos (ver la prueba de global.css). El corte es el
  // mismo que el del intercalado: si no coincidieran, habría anchos sin anuncio
  // o con el anuncio dos veces.
  const { readFile } = await import('node:fs/promises');
  const fuente = await readFile(new URL('../src/components/AdRail.tsx', import.meta.url), 'utf8');
  const derecho = renderToStaticMarkup(React.createElement(AdRail, { side: 'right' }));
  const izquierdo = renderToStaticMarkup(React.createElement(AdRail, { side: 'left' }));
  assert.match(derecho, /<aside class="hidden min-\[1280px\]:block\b/);
  assert.match(izquierdo, /<aside class="hidden min-\[1280px\]:block\b/);
  assert.doesNotMatch(fuente, /min-\[1600px\]|min-\[1800px\]|acogidos/);
  assert.match(fuente, /const INLINE_VISIBILITY = 'min-\[1280px\]:hidden';/);

  // Cada hueco, en su carril y solo en el suyo.
  const derechoDev = renderToStaticMarkup(React.createElement(AdRailDev, { side: 'right' }));
  const izquierdoDev = renderToStaticMarkup(React.createElement(AdRailDev, { side: 'left' }));
  assert.match(derechoDev, /data-ad-slot="der-1"/);
  assert.doesNotMatch(derechoDev, /data-ad-slot="izq-/);
  assert.match(izquierdoDev, /data-ad-slot="izq-1"/);
  assert.doesNotMatch(izquierdoDev, /data-ad-slot="der-/);

  // El gestor le dice a quien vende la publicidad desde qué ancho sale cada banda.
  const panel = await readFile(new URL('../src/components/admin/PanelPublicidad.tsx', import.meta.url), 'utf8');
  assert.match(panel, /titulo="Raíl izquierdo" nota="Visible a partir de 1280px/);
  assert.match(panel, /titulo="Raíl derecho" nota="Visible a partir de 1280px/);
  assert.doesNotMatch(panel, /1600px/);

  for (const p of PLANTILLAS_CON_CARRILES) {
    const pagina = await readFile(new URL(`../src/${p}`, import.meta.url), 'utf8');
    assert.match(pagina, /\bcon-bandas\b/, `${p}: el contenedor no usa la clase común`);
    assert.doesNotMatch(pagina, /justify-center gap-6 px-0 min-\[1280px\]:px-6/, `${p}: queda el contenedor viejo`);
    assert.doesNotMatch(pagina, /min-\[1400px\]/, `${p}: queda un corte a 1.400`);
  }
});

test('la banda se estrecha entre 1.280 y 1.599 y vuelve a 300 desde 1.600', async () => {
  // A 1.280 (un 14" Full HD con Windows al 150 %) cada banda mide unos 160 px y
  // la columna de la noticia unos 880-895, lo mismo que ya aguantaba con una
  // sola banda. A 1.600 vuelven los 300 px de siempre.
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  // El margen y el hueco entre columnas se dicen una vez y el cálculo los usa: cambiar uno no lo descuadra.
  assert.match(css, /--banda: clamp\(160px, calc\(\(100vw - 15px - 2 \* var\(--margen-bandas\) - 2 \* var\(--hueco-bandas\) - 880px\) \/ 2\), 300px\);/);
  assert.match(css, /\.con-bandas \{[^}]*gap: var\(--hueco-bandas\);[^}]*padding-inline: var\(--margen-bandas\);/);
  assert.match(css, /@media \(min-width: 1280px\) \{\s*\.con-bandas \{[^}]*--hueco-bandas: 1rem;[^}]*--margen-bandas: 1rem;/);
  assert.match(css, /@media \(min-width: 1600px\) \{\s*\.con-bandas \{[^}]*--banda: 300px;/);
  assert.doesNotMatch(css, /2rem - 2rem/);
  // Fuera de .con-bandas, la banda vale lo de siempre en vez de quedarse sin ancho.
  assert.match(css, /\.banda-anuncios \{\s*width: var\(--banda, 300px\);/);
  assert.match(css, /\.banda-anuncios \.hueco-anuncio \{\s*width: var\(--banda, 300px\);\s*height: calc\(var\(--banda, 300px\) \* 2\);/);
  // Fuera de una banda (el intercalado, por debajo de 1.280), el hueco sigue a 300×600; en un móvil
  // de 320 px, con el margen de la página, encoge a lo que quede con la misma proporción.
  // Con la ventana y no con un porcentaje: el contenedor de la página toma el ancho de lo que lleva dentro.
  assert.match(css, /\.hueco-anuncio \{\s*width: min\(300px, 100vw - 2rem\);\s*aspect-ratio: 1 \/ 2;/);
  const unidad = renderToStaticMarkup(React.createElement(AdRailDev, { side: 'right' }));
  assert.match(unidad, /<div class="shrink-0 hueco-anuncio" data-ad-slot="der-1"/);
  // El rótulo del hueco vacío (solo en desarrollo) no promete 300×600 en una banda que mide menos.
  assert.match(unidad, /hasta 300 × 600/);
});

test('un lado sin campañas no se reserva: lo dice el servidor y la columna no salta al llegar la lista', async () => {
  const { bandasSinCampana } = await import('../src/data/ads.ts');
  const lleno = (id) => ({ id, label: id, active: true, media: [{ type: 'image', url: 'https://example.org/a.jpg' }] });
  const vacio = (id) => ({ id, label: id, active: true, media: [] });
  assert.deepEqual(bandasSinCampana([lleno('izq-1'), vacio('der-1'), lleno('centro-1')]), ['right']);
  assert.deepEqual(bandasSinCampana([vacio('izq-1'), { ...lleno('der-2'), active: false }]), ['left', 'right']);
  assert.deepEqual(bandasSinCampana([lleno('izq-3'), { id: 'der-1', label: 'der-1', active: true, media: [], html: '<p>red</p>' }]), []);

  const layout = readFileSync(new URL('../src/layouts/Layout.astro', import.meta.url), 'utf8');
  assert.match(layout, /data-sin-banda-izquierda=/);
  assert.match(layout, /data-sin-banda-derecha=/);
  // Fuera de las capas: así gana a la utilidad de Tailwind que enseña la banda desde 1.280.
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const sinCapas = css.replace(/@layer[^{]*\{(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}/g, '');
  assert.match(sinCapas, /body\[data-sin-banda-izquierda\] \[data-ad-rail='left'\],\s*body\[data-sin-banda-derecha\] \[data-ad-rail='right'\] \{\s*display: none;/);
});

test('el código de una red de anuncios no se sale de su hueco aunque la banda sea estrecha', () => {
  // Entre 1.280 y 1.599 la banda mide de 160 a 300 px: un código de 300 px fijos se recorta, no tapa la columna.
  const html = renderToStaticMarkup(React.createElement(AdCreative, { slot: { id: 'der-1', label: 'Der 1', active: true, media: [], html: '<div style="width:300px">red</div>' } }));
  assert.match(html, /^<div class="w-full h-full overflow-hidden">/);
});

test('en todas las páginas, los dos carriles van antes de la columna', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const p of PLANTILLAS_CON_CARRILES) {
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

// La publicidad por aparato (19-dic): la imagen de móvil de los anchos y cuántas se ven a la vez en los pequeños.
const salidaCentral = new URL('../node_modules/.cache/probar-anuncios/AdCentral.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/components/AdCentral.tsx', import.meta.url).pathname],
  outfile: salidaCentral.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  define: { 'import.meta.env.DEV': 'false' },
  logLevel: 'silent',
});
const { BannerAncho, Marquesina } = await import(`${salidaCentral.href}?${Date.now()}`);

test('una pieza con imagen de móvil la ofrece por debajo de 768 px, antes que la de escritorio', () => {
  const slot = { ...hueco, media: [{ ...hueco.media[0], urlMovil: 'https://example.org/uno-movil.jpg' }] };
  const html = renderToStaticMarkup(React.createElement(AdCreative, { slot }));
  const movil = html.indexOf('<source media="(max-width: 767.98px)" srcSet="https://example.org/uno-movil.jpg"');
  assert.ok(movil >= 0, 'falta la fuente de móvil');
  assert.ok(movil < html.indexOf('<img'), 'la de móvil va antes que la imagen de escritorio');
  const delGestor = { ...hueco, media: [{ ...hueco.media[0], url: 'https://cms.actualidadalmanzora.es/wp-content/uploads/piezas/aaaa.jpg',
    urlMovil: 'https://cms.actualidadalmanzora.es/wp-content/uploads/piezas/bbbb.jpg' }] };
  assert.match(renderToStaticMarkup(React.createElement(AdCreative, { slot: delGestor })),
    /<source media="\(max-width: 767\.98px\)" type="image\/webp" srcSet="\/foto\/1600\/piezas\/bbbb\.jpg"\/><source media="\(max-width: 767\.98px\)" srcSet="https:\/\/cms\.actualidadalmanzora\.es\/wp-content\/uploads\/piezas\/bbbb\.jpg"\/><source type="image\/webp" srcSet="\/foto\/1600\/piezas\/aaaa\.jpg"\/>/);
});

test('la caja del banner ancho pasa a 6:5 en el móvil si alguna pieza del hueco tiene imagen de móvil, y no cambia al rotar', () => {
  const mixto = { ...hueco, media: [{ ...hueco.media[0], urlMovil: 'https://example.org/m.jpg' }, hueco.media[1]] };
  assert.match(renderToStaticMarkup(React.createElement(BannerAncho, { slot: mixto })), /banner-ancho--con-movil/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(BannerAncho, { slot: hueco })), /banner-ancho--con-movil/);
  // Con código de red se ve el código, no las piezas: la caja sigue siendo la ancha.
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(BannerAncho, { slot: { ...mixto, html: '<div>red</div>' } })), /banner-ancho--con-movil/);
});

test('la tira dice cuántas se ven en cada aparato y dónde se queda quieta', () => {
  const tres = { ...hueco, formato: 'pequeno', marquesinaS: 10, visibles: { escritorio: 3, tableta: 3, movil: 1 },
    media: [hueco.media[0], hueco.media[1], { ...hueco.media[1], id: 'pcccccc' }] };
  const html = renderToStaticMarkup(React.createElement(Marquesina, { slot: tres }));
  assert.match(html, /--v-escritorio:3;--v-tableta:3;--v-movil:1/);
  assert.match(html, /data-quieta-escritorio="true"/);
  assert.match(html, /data-quieta-tableta="true"/);
  assert.doesNotMatch(html, /data-quieta-movil/);
  assert.equal(html.match(/class="marquesina__pieza/g)?.length, 6, 'la tira va dos veces');
  const deFabrica = renderToStaticMarkup(React.createElement(Marquesina, { slot: { ...tres, visibles: undefined } }));
  assert.match(deFabrica, /--v-escritorio:3;--v-tableta:3;--v-movil:1/);
});

test('el CSS elige el número por aparato, mide con cqi y respeta el movimiento reducido', () => {
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  assert.match(css, /\.marquesina\s*\{[^}]*container-type:\s*inline-size/);
  assert.match(css, /@media \(max-width: 767\.98px\)[^{]*\{[^@]*--visibles:\s*var\(--v-movil/);
  assert.match(css, /@media \(min-width: 768px\) and \(max-width: 1279\.98px\)[^{]*\{[^@]*--visibles:\s*var\(--v-tableta/);
  assert.match(css, /@media \(min-width: 1280px\)[^{]*\{[^@]*--visibles:\s*var\(--v-escritorio/);
  // 300px para todos; el ancho medido con cqi, solo donde se entiende (con var() no se descartaría).
  assert.match(css, /\.marquesina__pieza\s*\{[^}]*width:\s*300px;/);
  assert.match(css, /@supports \(width: 1cqi\)\s*\{\s*\.marquesina__pieza\s*\{\s*width:\s*calc\(\(100cqi/);
  assert.match(css, /\.banner-ancho--con-movil\s*\{[^}]*aspect-ratio:\s*6 \/ 5;[^}]*max-width:\s*360px/);
  assert.match(css, /prefers-reduced-motion[\s\S]*\.marquesina__grupo:last-child\s*\{\s*display:\s*none/);
  // Sin bucle no hace falta el hueco del final: con él, la última pieza quedaba cortada 24 px al llegar al final.
  assert.match(css, /prefers-reduced-motion[^{]*\{[^@]*\.marquesina__grupo\s*\{\s*padding-right:\s*0/);
});

test('los cortes por aparato no dejan huecos con zoom: 767,5 px es móvil y 1.279,5 tableta', () => {
  /*
    Con zoom, el ancho de la ventana puede tener decimales: entre «max-width: 767px»
    y «min-width: 768px» quedaba medio píxel sin ninguna regla (3 a la vez en el
    móvil, la imagen de escritorio). Los máximos van a .98, como hace Bootstrap.
  */
  for (const ruta of ['src/styles/global.css', 'src/components/AdCreative.tsx']) {
    const texto = readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
    assert.doesNotMatch(texto, /max-width:\s*(767|1279)px/, ruta);
  }
});

test('la tira solo se queda quieta donde el navegador sabe medir con cqi', () => {
  /*
    Un Firefox anterior al 110 no entiende cqi: cada pieza se queda en 300 px y,
    quieta, las que no caben salían cortadas. Sin cqi sigue moviéndose, como antes.
  */
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const fuera = css.replace(/@supports \(width: 1cqi\)\s*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, '');
  assert.match(css, /@supports \(width: 1cqi\)/);
  assert.doesNotMatch(fuera, /data-quieta-(movil|tableta|escritorio)/);
});

test('el servidor cuenta los anuncios con campaña de cada banda, para reservar su alto desde el principio', async () => {
  const { anunciosPorBanda } = await import('../src/data/ads.ts');
  const lleno = (id) => ({ id, label: id, active: true, media: [{ type: 'image', url: 'https://example.org/a.jpg' }] });
  const vacio = (id) => ({ id, label: id, active: true, media: [] });
  assert.deepEqual(anunciosPorBanda([lleno('izq-1'), lleno('izq-2'), vacio('izq-3'), lleno('der-1'), lleno('centro-1')]), { left: 2, right: 1 });
  assert.deepEqual(anunciosPorBanda([{ ...lleno('izq-1'), active: false }, vacio('der-1')]), { left: 0, right: 0 });
  assert.deepEqual(anunciosPorBanda([]), { left: 0, right: 0 });

  const layout = readFileSync(new URL('../src/layouts/Layout.astro', import.meta.url), 'utf8');
  assert.match(layout, /--anuncios-izquierda:\$\{porBanda\.left\};--anuncios-derecha:\$\{porBanda\.right\}/);
});
