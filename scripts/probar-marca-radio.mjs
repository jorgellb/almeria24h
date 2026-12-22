// La marca de Radio Actualidad (22-dic): Jorge quitó el 105.6 FM de todas partes;
// la emisora se dice por su nombre, con una cabecera hermana de la del diario —«RADIO»
// entre dos rayas sobre «Actualidad»— cuyas rayas son la señal: lisas con la radio
// apagada y una onda que corre mientras suena.
// Uso: node --test scripts/probar-marca-radio.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ALTO_SENAL, LARGO_SENAL, PERIODO_SENAL, trazoDeLaSenal } from '../src/lib/radio/senal.ts';
import { llevaEnAntena } from '../src/lib/radio/enAntena.ts';

const raiz = new URL('../', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8');

/* ── Ni rastro de la frecuencia ───────────────────────────────────────── */

/*
  Los dibujos de los mapas son miles de coordenadas: «105.6» puede ser un punto
  de un trazado. Se saltan esos ficheros de datos y las fuentes del plugin.
*/
const DIBUJOS = /^src\/data\/(mapa|levante)|\/fuentes\/|\/build\//;
const TEXTO = /\.(astro|tsx?|css|mjs|php|js)$/;

function ficheros(carpeta) {
  const fuera = [];
  for (const nombre of readdirSync(new URL(carpeta, raiz))) {
    const ruta = `${carpeta}${nombre}`;
    if (statSync(new URL(ruta, raiz)).isDirectory()) fuera.push(...ficheros(`${ruta}/`));
    else if (TEXTO.test(nombre) && !DIBUJOS.test(ruta)) fuera.push(ruta);
  }
  return fuera;
}

test('ningún texto de la web ni del gestor da la frecuencia: ni 105.6, ni FM, ni el ajuste', () => {
  const encontrados = [];
  for (const ruta of [...ficheros('src/'), ...ficheros('wordpress/almanzora-astro/')]) {
    leer(ruta)
      .split('\n')
      .forEach((linea, i) => {
        if (/\b105[.,]6\b|\bFM\b|radioFrecuencia|radio_frecuencia|RADIO_STATION_INFO\.frequency/.test(linea)) {
          encontrados.push(`${ruta}:${i + 1} ${linea.trim().slice(0, 80)}`);
        }
      });
  }
  assert.deepEqual(encontrados, []);
});

test('el gestor ya no ofrece «Frecuencia de radio» en sus ajustes', () => {
  assert.doesNotMatch(leer('wordpress/almanzora-astro/inc/portal.php'), /Frecuencia de radio/);
  assert.doesNotMatch(leer('src/lib/cms/ajustesTipos.ts'), /[Ff]recuencia/);
});

/* ── La señal ─────────────────────────────────────────────────────────── */

test('la onda de la señal arranca un periodo antes del borde y pasa del largo de la raya', () => {
  const d = trazoDeLaSenal();
  assert.ok(d.startsWith(`M${-PERIODO_SENAL} ${ALTO_SENAL / 2} q`), d.slice(0, 30));
  // Media onda por tramo: la primera con q y las demás con t.
  const tramos = d.match(/[qt]/g).length;
  const hasta = -PERIODO_SENAL + (tramos * PERIODO_SENAL) / 2;
  assert.ok(hasta >= LARGO_SENAL, `la onda llega a ${hasta} y la raya mide ${LARGO_SENAL}`);
  assert.ok(hasta < LARGO_SENAL + PERIODO_SENAL, 'sin tramos de sobra');
  // Cresta y valle dentro del dibujo: la onda no se corta por arriba ni por abajo.
  const [, sube] = d.match(/q[\d.]+ (-[\d.]+)/);
  assert.ok(-Number(sube) / 2 < ALTO_SENAL / 2, 'la cresta cabe en el alto');
});

test('la onda empalma: lo que corre la animación en cada vuelta es justo un periodo', () => {
  const css = leer('src/styles/marca-radio.css');
  const viaje = css.match(/@keyframes senal-corre\s*{\s*to\s*{\s*transform: translateX\((-?[\d.]+)px\)/);
  assert.ok(viaje, 'hay animación de la onda');
  assert.equal(Number(viaje[1]), -PERIODO_SENAL);
  // Con «reducir movimiento», la onda se queda quieta pero se ve.
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)\s*{[^}]*senal-corre/);
});

/* ── La marca pintada ─────────────────────────────────────────────────── */

async function empaquetar(nombre) {
  const salida = new URL(`../node_modules/.cache/probar-marca-radio/${nombre}.mjs`, import.meta.url);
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

const { MarcaRadio } = await empaquetar('MarcaRadio');
const pintar = (props) => renderToStaticMarkup(React.createElement(MarcaRadio, props));
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('la marca se lee «Radio Actualidad»: RADIO entre dos rayas, encima de Actualidad', () => {
  const html = pintar({ variante: 'tarjeta' });
  assert.equal(texto(html), 'Radio Actualidad');
  const linea = html.match(/class="marca-radio__linea">(.*?)<\/span><span class="marca-radio__nombre"/)[1];
  assert.match(linea, /^<svg[^>]*aria-hidden="true".*<span class="marca-radio__radio">Radio<\/span><svg[^>]*aria-hidden="true"/);
  assert.equal(html.split(`d="${trazoDeLaSenal()}"`).length - 1, 2, 'las dos rayas son la onda de la señal');
  assert.match(html, /class="marca-radio marca-radio--tarjeta"/);
});

test('apagada, la marca no dice que suena; sonando y al sintonizar, sí', () => {
  assert.doesNotMatch(pintar({ variante: 'oreja' }), /data-sonando|data-sintonizando/);
  assert.match(pintar({ variante: 'oreja', sonando: true }), /data-sonando/);
  assert.match(pintar({ variante: 'oreja', sonando: true, sintonizando: true }), /data-sintonizando/);
});

test('la marca de la cabecera lleva su seña para las pruebas y no repite atributos', () => {
  const html = pintar({ variante: 'oreja', 'data-indicativo-radio': '', className: 'indicativo-radio' });
  assert.match(html, /^<span data-marca-radio="" class="marca-radio marca-radio--oreja indicativo-radio" data-indicativo-radio="">/);
});

test('la marca no lleva el atributo style: la política de seguridad no lo deja pintar', () => {
  for (const variante of ['oreja', 'tarjeta', 'menu', 'pie']) assert.doesNotMatch(pintar({ variante, sonando: true }), /style=/);
});

/* ── Cuánto lleva en antena ───────────────────────────────────────────── */

test('cuánto lleva en antena: minutos la primera hora, horas hasta dos días y luego días', () => {
  const ahora = Date.parse('2026-12-22T12:00:00Z');
  const hace = (ms) => new Date(ahora - ms).toISOString();
  assert.equal(llevaEnAntena(hace(20 * 60_000), ahora), '20 min sin cortar');
  assert.equal(llevaEnAntena(hace(10_000), ahora), '1 min sin cortar');
  assert.equal(llevaEnAntena(hace(5 * 3_600_000), ahora), '5 h sin cortar');
  assert.equal(llevaEnAntena(hace(60 * 3_600_000), ahora), '2 días sin cortar');
  assert.equal(llevaEnAntena(null, ahora), null);
  assert.equal(llevaEnAntena('no es una fecha', ahora), null);
  assert.equal(llevaEnAntena(new Date(ahora + 60_000).toISOString(), ahora), null, 'una hora del futuro no se pinta');
});
