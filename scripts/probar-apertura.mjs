// La apertura de la portada, estilo «Contraste», con la columna de publicidad
// al lado. Uso: node --test scripts/probar-apertura.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const salida = new URL(
  '../node_modules/.cache/probar-apertura/PortadaApertura.mjs',
  import.meta.url,
);
await build({
  entryPoints: [new URL('../src/components/PortadaApertura.tsx', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  define: {
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
    'import.meta.env.SSR': 'true',
  },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty' },
  logLevel: 'silent',
});
const { PortadaApertura } = await import(`${salida.href}?${Date.now()}`);

const pieza = (n) => ({
  id: String(n),
  slug: `pieza-${n}`,
  title: 'El presidente de la Cámara pedirá al nuevo gobierno que «acelere» las obras pendientes',
  subtitle: 'Entradilla',
  category: 'comarca',
  categoryLabel: 'Comarca',
  author: 'Redacción',
  publishedAt: '2026-12-17T18:00:00Z',
  fechaCorta: '17 dic 2026',
  imageUrl: '/foto.jpg',
  tags: [],
});

const html = renderToStaticMarkup(
  React.createElement(PortadaApertura, {
    lead: pieza(0),
    support: [1, 2, 3, 4, 5, 6].map(pieza),
    estilo: 'contraste',
    contrasteColor: '#0a0a0a',
  }),
);

test('«Contraste»: el titular se mide por el ancho del panel, no por el de la pantalla', () => {
  // Con las columnas de publicidad (desde 1.280 y 1.600 px, 18-dic) el panel
  // mide unos 900 px en pantallas grandes. Con 48 px fijos desde los 768 de
  // pantalla, al titular le quedaban 300 px y entraba una palabra por línea:
  // «El / presidente / de la / Cámara…».
  const panel = html.match(/<a [^>]*class="[^"]*rounded-2xl[^"]*"/)?.[0] ?? '';
  assert.match(panel, /@container/, 'el panel no es contenedor');
  const h2 = html.match(/<h2 class="([^"]*)"/)?.[1] ?? '';
  assert.match(h2, /cqi/, 'el titular no usa el ancho del panel');
  assert.doesNotMatch(h2, /\bmd:text-5xl\b/, 'sigue con 48 px fijos por ancho de pantalla');
  // En móvil no cambia nada: una sola columna, 30 px y 36 px desde 640.
  assert.match(h2, /(^|\s)text-3xl(\s|$)/);
  assert.match(h2, /\bsm:text-4xl\b/);
});

test('«Contraste»: el margen grande del texto, sólo con panel ancho', () => {
  const texto = html.match(/<div class="([^"]*md:col-span-5[^"]*)"/)?.[1] ?? '';
  assert.doesNotMatch(texto, /\bmd:p-10\b/);
  assert.match(texto, /@5xl:p-10/);
});

test('la foto de la apertura baja la primera en todos los estilos, y solo ella (velocidad en móvil, 20-dic)', () => {
  // Medido el 20-dic en móvil con 4G lenta: la foto de apertura, que es lo que
  // mide el LCP, salía con prioridad baja y compartía la línea con las letras y
  // las fotos de más abajo: 5 s. Con prioridad alta, React además precarga la
  // foto con la misma prioridad desde la cabecera.
  for (const estilo of ['clasico', 'cartel', 'mosaico', 'tipografico', 'revista', 'cinta', 'contraste']) {
    const pagina = renderToStaticMarkup(
      React.createElement(PortadaApertura, {
        lead: { ...pieza(0), imageUrl: '/apertura.jpg' },
        support: [1, 2, 3, 4, 5, 6].map(pieza),
        estilo,
        contrasteColor: '#0a0a0a',
      }),
    );
    const altas = pagina.match(/<img [^>]*fetchPriority="high"[^>]*>/g) ?? [];
    assert.equal(altas.length, 1, `${estilo}: ${altas.length} fotos con prioridad alta`);
    assert.match(altas[0], /src="\/apertura\.jpg"/, `${estilo}: la prioritaria no es la de apertura`);
    assert.doesNotMatch(altas[0], /loading="lazy"/, estilo);
  }
});

/* ── Comercial Vera y el cierre (Jorge, 21-dic, 23:25) ─────────────────── */

const ESCAPARATE = React.createElement('aside', { 'data-prueba': 'escaparate' });
const conEscaparate = (estilo) =>
  renderToStaticMarkup(
    React.createElement(PortadaApertura, {
      lead: pieza(0),
      support: [1, 2, 3, 4, 5, 6].map(pieza),
      estilo,
      contrasteColor: '#0a0a0a',
      escaparate: ESCAPARATE,
    }),
  );
const posicion = (html, n) => html.indexOf(`href="/noticia/pieza-${n}"`);

test('«Contraste»: Comercial Vera va debajo de las dos grandes y encima de las cuatro pequeñas', () => {
  const pagina = conEscaparate('contraste');
  const vera = pagina.indexOf('data-prueba="escaparate"');
  assert.ok(vera > -1, 'no sale');
  assert.equal(pagina.split('data-prueba="escaparate"').length, 2, 'sale una sola vez');
  assert.ok(posicion(pagina, 1) > -1 && posicion(pagina, 2) < vera && posicion(pagina, 1) < vera, 'las dos grandes, antes');
  for (const n of [3, 4, 5, 6]) assert.ok(posicion(pagina, n) > vera, `la ${n}, después`);
});

test('en los demás estilos, Comercial Vera sale una vez, detrás de la apertura entera', () => {
  for (const estilo of ['clasico', 'cartel', 'mosaico', 'tipografico', 'revista', 'cinta']) {
    const pagina = conEscaparate(estilo);
    const vera = pagina.indexOf('data-prueba="escaparate"');
    assert.equal(pagina.split('data-prueba="escaparate"').length, 2, `${estilo}: una sola vez`);
    const ultima = Math.max(...[1, 2, 3, 4, 5, 6].map((n) => posicion(pagina, n)));
    assert.ok(vera > ultima, `${estilo}: detrás de todo`);
  }
});

test('la apertura ya no se cierra con una raya negra, en ningún estilo', () => {
  for (const estilo of ['clasico', 'cartel', 'mosaico', 'tipografico', 'revista', 'cinta', 'contraste']) {
    assert.doesNotMatch(conEscaparate(estilo), /border-b-2 border-zinc-900/, estilo);
  }
});
