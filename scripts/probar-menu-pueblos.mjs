// Pruebas del desplegable de «Noticias» en la barra de escritorio (22-dic): los catorce
// pueblos con su sección, cada uno con su forma en el mapa de la comarca, y la barra,
// el panel y el mapa pintados.
// Uso: node --test scripts/probar-menu-pueblos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PUEBLOS } from '../src/data/categorias.ts';
import { MUNICIPIOS_LEVANTE } from '../src/data/levante.ts';
import { cajaDelTrazo, enPorcentaje, ENCUADRE_MENU, formasDeLosPueblos } from '../src/lib/pueblosDelMenu.ts';

const ESPERADOS = ['antas', 'arboleas', 'bedar', 'carboneras', 'cuevas-del-almanzora', 'garrucha', 'huercal-overa',
  'los-gallardos', 'lubrin', 'mojacar', 'pulpi', 'turre', 'vera', 'zurgena'];

/* ── Las formas ────────────────────────────────────────────────────────── */

test('los catorce pueblos del menú son los de siempre, por orden alfabético', () => {
  assert.deepEqual(PUEBLOS.map((p) => p.slug), ESPERADOS);
});

test('la caja de un trazado: todos sus anillos, también con coordenadas negativas', () => {
  assert.deepEqual(cajaDelTrazo('M1,2 3,4 5,-6ZM10,10 11.5,11Z'), { x0: 1, y0: -6, x1: 11.5, y1: 11 });
  assert.equal(cajaDelTrazo(''), null);
});

test('cada pueblo con sección tiene su forma en el mapa, también Arboleas y Zurgena, que no son de los catorce del tiempo', () => {
  const formas = formasDeLosPueblos(PUEBLOS);
  assert.deepEqual([...formas.keys()], ESPERADOS);
  for (const [slug, f] of formas) {
    assert.ok(f.d.startsWith('M') && f.d.length > 200, `${slug}: trazado`);
    const caja = cajaDelTrazo(f.d);
    assert.ok(f.cx > caja.x0 && f.cx < caja.x1 && f.cy > caja.y0 && f.cy < caja.y1, `${slug}: su punto cae dentro de su caja`);
  }
  // Huércal-Overa se escribe con guion en el mapa y sin él en el gestor: es el mismo.
  assert.equal(formas.get('huercal-overa').d, MUNICIPIOS_LEVANTE.find((m) => m.nombre === 'Huércal-Overa').d);
  // Sorbas y Taberno están en el mapa pero no tienen sección: no se iluminan.
  assert.equal(formas.has('sorbas'), false);
  assert.equal(formas.has('taberno'), false);
});

test('el encuadre del mapa del menú abarca entero cada pueblo con sección, con aire alrededor', () => {
  const { x, y, ancho, alto } = ENCUADRE_MENU;
  for (const [slug, f] of formasDeLosPueblos(PUEBLOS)) {
    const c = cajaDelTrazo(f.d);
    assert.ok(c.x0 >= x + 8 && c.y0 >= y + 8 && c.x1 <= x + ancho - 8 && c.y1 <= y + alto - 8, `${slug} cabe`);
  }
  // Retrato, como la comarca: más alto que ancho, pero no un palillo.
  assert.ok(alto > ancho && alto / ancho < 1.8, `${ancho}×${alto}`);
});

test('el rótulo de un pueblo se coloca en tanto por ciento del encuadre', () => {
  const { x, y, ancho, alto } = ENCUADRE_MENU;
  assert.deepEqual(enPorcentaje(x, y), { left: 0, top: 0 });
  assert.deepEqual(enPorcentaje(x + ancho / 2, y + alto), { left: 50, top: 100 });
});

/* ── Lo pintado ────────────────────────────────────────────────────────── */

async function empaquetar(nombre) {
  const salida = new URL(`../node_modules/.cache/probar-menu-pueblos/${nombre}.mjs`, import.meta.url);
  await build({
    entryPoints: [new URL(`../src/components/${nombre}.tsx`, import.meta.url).pathname],
    outfile: salida.pathname,
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.SSR': 'true' },
    loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty' },
    logLevel: 'silent',
  });
  return import(`${salida.href}?${Date.now()}`);
}

const [{ Header }, { PanelPueblos }, { MapaPueblosMenu }] = await Promise.all([
  empaquetar('Header'),
  empaquetar('PueblosDesplegable'),
  empaquetar('MapaPueblosMenu'),
]);

const MENU = [
  { id: 'noticias', label: 'NOTICIAS', href: '/seccion/noticias' },
  { id: 'agricultura', label: 'AGRICULTURA', href: '/seccion/agricultura' },
  { id: 'turismo', label: 'TURISMO', href: '/seccion/turismo' },
];
const cabecera = (secciones, rutaActual = '/') => renderToStaticMarkup(React.createElement(Header, { secciones, rutaActual }));
const veces = (html, trozo) => html.split(trozo).length - 1;

test('en la barra, «Noticias» sigue siendo un enlace a su sección y lleva al lado el botón de los pueblos, cerrado', () => {
  const html = cabecera(MENU);
  const noticias = html.match(/<div[^>]*data-noticias[^>]*>[\s\S]*?<\/button>/)?.[0];
  assert.ok(noticias, 'el grupo de Noticias');
  assert.match(noticias, /<a[^>]*href="\/seccion\/noticias"[^>]*>NOTICIAS<\/a>/);
  assert.match(noticias, /<button[^>]*aria-expanded="false"/);
  assert.match(noticias, /<button[^>]*aria-label="Noticias por pueblo"/);
  // Una sola vez en la barra: no se repite dentro del carril de las demás.
  assert.equal(veces(html, 'href="/seccion/noticias"'), 1);
  assert.equal(veces(html, 'href="/seccion/agricultura"'), 1);
  // El panel no viaja en cada página: se monta al abrirlo (los pueblos ya van en el pie).
  assert.doesNotMatch(html, /data-menu-pueblos/);
  assert.doesNotMatch(html, /href="\/seccion\/vera"/);
});

test('estando en Noticias, la pestaña se marca como la página actual', () => {
  const html = cabecera(MENU, '/seccion/noticias');
  assert.match(html, /<a[^>]*aria-current="page"[^>]*href="\/seccion\/noticias"|<a[^>]*href="\/seccion\/noticias"[^>]*aria-current="page"/);
});

test('si el gestor quita Noticias o no la pone primera, la barra queda como antes, sin botón de pueblos', () => {
  for (const menu of [MENU.slice(1), [MENU[1], MENU[0], MENU[2]]]) {
    const html = cabecera(menu);
    assert.doesNotMatch(html, /Noticias por pueblo/);
    assert.doesNotMatch(html, /data-noticias/);
    for (const s of menu) assert.equal(veces(html, `href="${s.href}"`), 1, s.href);
  }
});

const panel = (props = {}) =>
  renderToStaticMarkup(
    React.createElement(PanelPueblos, {
      id: 'menu-pueblos',
      todas: '/seccion/noticias',
      rutaActual: '/',
      resaltado: null,
      onResaltar: () => {},
      onElegir: () => {},
      conMapa: false,
      ...props,
    })
  );

test('el panel: los catorce pueblos en orden, cada uno a su sección, y «Toda la actualidad» a Noticias', () => {
  const html = panel();
  assert.match(html, /<div[^>]*id="menu-pueblos"[^>]*>|<div[^>]*data-menu-pueblos[^>]*id="menu-pueblos"/);
  assert.match(html, /data-menu-pueblos/);
  const enlaces = [...html.matchAll(/<a[^>]*href="\/seccion\/([^"]+)"[^>]*data-pueblo/g)].map((m) => m[1]);
  assert.deepEqual(enlaces, ESPERADOS);
  for (const p of PUEBLOS) assert.match(html, new RegExp(`>${p.nombre}<`), p.nombre);
  assert.match(html, /<a[^>]*href="\/seccion\/noticias"[^>]*>[\s\S]*?Toda la actualidad/);
  assert.match(html, />Noticias por pueblo</);
  // La lista lleva su nombre para el lector de pantalla.
  assert.match(html, /<ul[^>]*aria-labelledby="menu-pueblos-titulo"/);
});

test('el pueblo en el que se está va marcado, y el señalado se nota en la lista', () => {
  const html = panel({ rutaActual: '/seccion/vera', resaltado: 'garrucha' });
  assert.match(html, /<a[^>]*href="\/seccion\/vera"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="\/seccion\/vera"/);
  assert.equal(veces(html, 'aria-current="page"'), 1);
  assert.match(html, /<a[^>]*href="\/seccion\/garrucha"[^>]*data-resaltado="si"/);
  assert.equal(veces(html, 'data-resaltado="si"'), 1);
});

const mapa = (props = {}) =>
  renderToStaticMarkup(React.createElement(MapaPueblosMenu, { resaltado: null, actual: null, onResaltar: () => {}, onElegir: () => {}, ...props }));

test('el mapa: oculto al lector (la lista hace lo mismo), una forma por pueblo con sección y Sorbas sin ella', () => {
  const html = mapa();
  assert.match(html, /^<div[^>]*aria-hidden="true"/);
  assert.equal(veces(html, 'data-pueblo="'), 14);
  for (const slug of ESPERADOS) assert.match(html, new RegExp(`data-pueblo="${slug}"`), slug);
  assert.doesNotMatch(html, /data-pueblo="sorbas"/);
  assert.doesNotMatch(html, /<a /, 'ni enlaces que el tabulador recorra dos veces');
  assert.match(html, /viewBox="[\d.]+ [\d.]+ [\d.]+ [\d.]+"/);
});

test('el pueblo señalado se ilumina y dice su nombre; el de la página actual queda marcado', () => {
  const html = mapa({ resaltado: 'vera', actual: 'garrucha' });
  assert.match(html, /<use[^>]*class="[^"]*\bresaltado\b[^"]*"[^>]*data-pueblo="vera"|<use[^>]*data-pueblo="vera"[^>]*class="[^"]*\bresaltado\b/);
  assert.match(html, /data-pueblo="garrucha"[^>]*class="[^"]*\bactual\b|class="[^"]*\bactual\b[^"]*"[^>]*data-pueblo="garrucha"/);
  assert.match(html, /data-rotulo[^>]*>Vera</);
  assert.equal(veces(html, 'data-rotulo'), 1);
  assert.doesNotMatch(mapa(), /data-rotulo/, 'sin señalar, ningún rótulo');
});

test('el hueco que espera al mapa tiene su misma proporción: al llegar, nada salta', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/styles/menu-pueblos.css', import.meta.url), 'utf8');
  const [, ancho, alto] = css.match(/\.mapa-pueblos--esperando\s*\{\s*aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/) ?? [];
  assert.deepEqual([Number(ancho), Number(alto)], [ENCUADRE_MENU.ancho, ENCUADRE_MENU.alto]);
});
