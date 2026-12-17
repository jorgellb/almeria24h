// Pruebas de la pantalla «Estadísticas» del gestor (wordpress/estadisticas-panel/).
//
// La lógica se prueba tal cual. Los componentes se compilan con esbuild en
// memoria y se pintan con React en el servidor, con el `wp` del escritorio
// sustituido por React, como en probar-publicidad-panel.mjs.
// Uso: node --test scripts/probar-estadisticas-panel.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NOMBRE_DISPOSITIVO, anchoBarra, area, describirSerie, duracion, fechaCorta, fechaLarga, fraseHoras, horasPunta,
  lineaHoy, lineaPeriodo, maximoComun, moverIndice, nombreHueco, nombreIdioma, nombrePais, numero, porcentaje, rango, trazado, variacion,
} from '../wordpress/estadisticas-panel/logica.js';
import { informeEjemplo, informeVacio } from './fixtures/informe-estadisticas.mjs';

/* ---------- Lógica ---------- */

test('números con punto de miles siempre', () => {
  assert.equal(numero(4820), '4.820');
  assert.equal(numero(47012), '47.012');
  assert.equal(numero(999), '999');
  assert.equal(numero(2.456, 2), '2,46');
  assert.equal(numero(0), '0');
});

test('porcentajes con espacio duro', () => {
  assert.equal(porcentaje(0.6412), '64 %');
  assert.equal(porcentaje(0.1234, 1), '12,3 %');
  assert.equal(porcentaje(0), '0 %');
});

test('duraciones', () => {
  assert.equal(duracion(167), '2:47');
  assert.equal(duracion(3725), '1:02:05');
  assert.equal(duracion(0), '0:00');
  assert.equal(duracion(59.6), '1:00');
});

test('fechas', () => {
  assert.equal(fechaCorta('2026-12-07'), '7 dic');
  assert.equal(fechaCorta('2026-09-01'), '1 sep');
  assert.equal(fechaLarga('2026-12-06'), 'domingo 6 dic');
  assert.equal(rango('2026-11-15', '2026-12-14'), '15 nov – 14 dic');
  assert.equal(rango('2026-12-20', '2027-01-03'), '20 dic 2026 – 3 ene 2027');
});

test('variaciones', () => {
  assert.deepEqual(variacion(112.4, 100), { texto: '▲ 12,4 %', tono: 'bien' });
  assert.deepEqual(variacion(97, 100), { texto: '▼ 3,0 %', tono: 'mal' });
  assert.deepEqual(variacion(0.30, 0.35, { bajarEsBueno: true, puntos: true, escala: 100 }), { texto: '▼ 5 pts', tono: 'bien' });
  assert.deepEqual(variacion(0.40, 0.35, { bajarEsBueno: true, puntos: true, escala: 100 }), { texto: '▲ 5 pts', tono: 'mal' });
  assert.deepEqual(variacion(64, 62, { puntos: true }), { texto: '▲ 2 pts', tono: 'bien' });
  assert.deepEqual(variacion(100, 100), { texto: '=', tono: 'igual' });
  assert.deepEqual(variacion(100.01, 100), { texto: '=', tono: 'igual' });
  assert.deepEqual(variacion(5, 0), { texto: 'antes 0', tono: 'neutro' });
  assert.deepEqual(variacion(0, 0), { texto: '=', tono: 'igual' });
  assert.deepEqual(variacion(5, null), { texto: '', tono: 'neutro' });
  assert.deepEqual(variacion(5, undefined), { texto: '', tono: 'neutro' });
  assert.deepEqual(variacion(null, 62, { puntos: true }), { texto: '', tono: 'neutro' }, 'sin dato ahora no hay nada que comparar');
});

test('trazados con el eje en cero', () => {
  assert.equal(trazado([0, 5, 10], { ancho: 100, alto: 50, maximo: 10 }), 'M0,50 L50,25 L100,0');
  assert.equal(area([0, 5, 10], { ancho: 100, alto: 50, maximo: 10 }), 'M0,50 L50,25 L100,0 L100,50 L0,50 Z');
  assert.equal(trazado([0, 0], { ancho: 100, alto: 50, maximo: maximoComun([0, 0]) }), 'M0,50 L100,50');
  assert.equal(trazado([7], { ancho: 100, alto: 50, maximo: 7 }), 'M50,0');
  assert.equal(trazado([1, 2, 3], { ancho: 10, alto: 3, maximo: 3 }), 'M0,2 L5,1 L10,0');
  assert.equal(trazado([], { ancho: 100, alto: 50, maximo: 1 }), '');
});

test('el máximo común es el mayor de todas las series y nunca 0', () => {
  assert.equal(maximoComun([1, 9, 3], [12, 0]), 12);
  assert.equal(maximoComun([0, 0], []), 1);
  assert.equal(maximoComun(), 1);
});

test('horas punta y su frase', () => {
  const h = Array(24).fill(0);
  h[21] = 90; h[8] = 70; h[9] = 70;
  assert.deepEqual(horasPunta(h), [21, 8, 9]);
  assert.deepEqual(horasPunta(h, 2), [21, 8]);
  assert.equal(fraseHoras(h), 'Más lectores a las 21 h y a las 8 h.');
  const una = Array(24).fill(0);
  una[1] = 4;
  assert.equal(fraseHoras(una), 'Más lectores a la 1 h.');
  assert.equal(fraseHoras(Array(24).fill(0)), null);
});

test('el teclado no se sale del gráfico', () => {
  assert.equal(moverIndice(0, 'ArrowLeft', 365), 0);
  assert.equal(moverIndice(364, 'ArrowRight', 365), 364);
  assert.equal(moverIndice(5, 'ArrowRight', 365), 6);
  assert.equal(moverIndice(5, 'End', 365), 364);
  // Marcado el último de 365 y pasado a 30 días: la flecha vuelve dentro del gráfico al primer toque.
  assert.equal(moverIndice(364, 'ArrowLeft', 30), 28);
  assert.equal(moverIndice(364, 'ArrowRight', 30), 29);
  assert.equal(moverIndice(5, 'Home', 365), 0);
  assert.equal(moverIndice(5, 'a', 365), 5);
  assert.equal(moverIndice(-1, 'ArrowRight', 7), 0);
});

test('anchos de barra', () => {
  assert.equal(anchoBarra(5, 10), 50);
  assert.equal(anchoBarra(1, 3), 33.3);
  assert.equal(anchoBarra(3, 0), 0);
  assert.equal(anchoBarra(12, 10), 100);
});

test('línea del periodo', () => {
  const base = { dias: 30, desde: '2026-11-15', hasta: '2026-12-14' };
  assert.equal(lineaPeriodo({ ...base, anterior: { comparable: true } }), '15 nov – 14 dic · frente a los 30 anteriores');
  assert.equal(lineaPeriodo({ ...base, anterior: { comparable: false } }), '15 nov – 14 dic · sin comparación todavía');
  assert.equal(lineaPeriodo({ dias: 365, desde: '2025-12-15', hasta: '2026-12-14', anterior: { comparable: false } }),
    '15 dic 2025 – 14 dic 2026 · sin comparación: los datos se guardan 400 días');
});

test('línea de hoy, con singulares', () => {
  assert.equal(lineaHoy({ generado: '21:40', hoy: { visitas: 1234, visitantes: 456, sesiones: 300 } }),
    'Hoy, hasta las 21:40: 1.234 páginas vistas · 456 visitantes · 300 sesiones');
  assert.equal(lineaHoy({ generado: '00:05', hoy: { visitas: 1, visitantes: 1, sesiones: 1 } }),
    'Hoy, hasta las 00:05: 1 página vista · 1 visitante · 1 sesión');
});

test('descripción de la serie para lectores de pantalla', () => {
  const informe = { desde: '2026-11-15', hasta: '2026-12-14', resumen: { visitas: 47012 }, pico: { fecha: '2026-12-06', visitas: 3060 } };
  assert.equal(describirSerie(informe), 'Del 15 nov al 14 dic, 47.012 páginas vistas. El día más alto, domingo 6 dic, con 3.060.');
  assert.equal(describirSerie({ ...informe, resumen: { visitas: 0 }, pico: null }), 'Del 15 nov al 14 dic, 0 páginas vistas.');
});

test('nombres de los dispositivos', () => {
  assert.deepEqual(NOMBRE_DISPOSITIVO, { 'Móvil': 'Móvil', Escritorio: 'Ordenador', Tablet: 'Tableta' });
});

test('nombres de países e idiomas en español', () => {
  assert.equal(nombrePais('ES'), 'España');
  assert.equal(nombrePais('FR'), 'Francia');
  assert.equal(nombrePais('Q!'), 'Q!');
  assert.equal(nombreIdioma('es-ES'), 'español de España');
  assert.equal(nombreIdioma('en'), 'inglés');
  assert.equal(nombreIdioma('x!'), 'x!');
  assert.equal(nombreHueco('izq-1'), 'Izquierda 1');
  assert.equal(nombreHueco('centro-6'), 'Centro 6');
  // El escaparate de Comercial Vera en la portada: publicidad a medida, fuera de los 22 huecos (16-dic).
  assert.equal(nombreHueco('escaparate'), 'Escaparate de portada');
  assert.equal(nombreHueco('raro'), 'raro');
});

/* ---------- Componentes ---------- */

const raiz = new URL('../wordpress/estadisticas-panel/', import.meta.url);

globalThis.wp = {
  element: React,
  apiFetch: () => {
    throw new Error('no se pide en la prueba');
  },
};

/** Un componente de la pantalla, compilado como lo compila el despliegue. */
async function componente(fichero, nombre) {
  const r = await build({
    entryPoints: [new URL(fichero, raiz).pathname],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    jsxFactory: 'wp.element.createElement',
    jsxFragment: 'wp.element.Fragment',
    loader: { '.css': 'empty' },
  });
  const modulo = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
  return modulo[nombre];
}

const Pantalla = await componente('Pantalla.jsx', 'Pantalla');
const pintar = (props) => renderToStaticMarkup(React.createElement(Pantalla, props));
const csv = { url: '/wp-admin/admin-post.php', nonce: 'n0nce', hoy: '2026-12-15' };

test('el informe de ejemplo enseña cabecera, cifras y bloques', () => {
  const html = pintar({ estado: 'listo', informe: informeEjemplo(), dias: 30, csv });
  for (const t of ['ACTUALIDAD ALMANZORA · AUDIENCIA', 'Los últimos 30 días', '15 nov – 14 dic · frente a los 30 anteriores',
    '47.012', '▲ 12,4 %', 'Se cuentan por día, sin cookies.', 'Visitas por día', 'Lo más leído', 'Secciones',
    'De dónde llegan', 'Webs que enlazan', 'Campañas', 'A qué hora se lee', 'Más lectores a las 21 h y a las 8 h.',
    'Dónde están', 'España', 'Huércal-Overa', 'Con qué leen', 'Publicidad', 'Descargar CSV de publicidad',
    'Hoy, hasta las 21:40', 'Accidente en la A-7 a la altura de Cuevas', 'Ferretería López']) {
    assert.ok(html.includes(t.replace(/&/g, '&amp;')), t);
  }
  assert.ok(!/NaN|Infinity|undefined/.test(html));
});

test('los gráficos llevan título y descripción para lectores de pantalla', () => {
  const html = pintar({ estado: 'listo', informe: informeEjemplo(), dias: 30, csv });
  const graficos = html.match(/<svg[^>]*role="img"/g) ?? [];
  assert.ok(graficos.length >= 2, 'días y horas');
  assert.ok(html.includes('<desc') && html.includes('El día más alto, domingo 6 dic, con 3.060.'));
});

test('lo más leído enseña diez y deja ver las 25', () => {
  const html = pintar({ estado: 'listo', informe: informeEjemplo(), dias: 30, csv });
  assert.ok(html.includes('Noticia de ejemplo número 10'));
  assert.ok(!html.includes('Noticia de ejemplo número 11'));
  assert.ok(html.includes('Ver las 25'));
});

test('sin comparación no hay flechas', () => {
  const html = pintar({
    estado: 'listo', dias: 30, csv,
    informe: informeEjemplo({ anterior: { desde: '2026-10-16', hasta: '2026-11-14', comparable: false }, resumenAnterior: null, serieAnterior: null }),
  });
  assert.ok(html.includes('sin comparación todavía'));
  assert.ok(!/[▲▼]/.test(html));
  assert.ok(!html.includes('periodo anterior'));
});

test('bajar las sesiones de una sola página se pinta como bueno', () => {
  const html = pintar({ estado: 'listo', informe: informeEjemplo(), dias: 30, csv });
  // rebote 0,4123 frente a 0,43: baja 2 puntos y es buena noticia.
  assert.match(html, /aa-est-bien[^>]*>▼ 2 pts/);
});

test('un periodo vacío dice «Todavía no hay datos» en cada bloque y explica el lugar y las campañas', () => {
  const html = pintar({ estado: 'listo', informe: informeVacio(), dias: 30, csv });
  assert.ok((html.match(/Todavía no hay datos/g) ?? []).length >= 8);
  assert.ok(html.includes('Todavía no hay datos de lugar: llegarán cuando la web esté detrás de Cloudflare.'));
  assert.ok(html.includes('Ninguna visita con etiquetas de campaña.'));
  assert.ok(!/NaN|Infinity|undefined/.test(html));
});

test('lo que no se midió no se enseña como un 0 %', () => {
  // Las visitas traídas de la web antigua no saben hasta dónde se leyó.
  const base = informeEjemplo();
  const noticia = { ruta: '/a/', titulo: 'Una', seccion: 'Sucesos', visitas: 3, segundosMedia: 10, profundidadMedia: null };
  const html = pintar({
    estado: 'listo', dias: 30, csv,
    informe: { ...base, resumen: { ...base.resumen, profundidad: null }, paginas: [noticia] },
  });
  assert.match(html, /Leído hasta<\/p><p class="aa-est-cifra-valor">—<\/p><\/div>/);
  assert.ok(html.includes('Sucesos · 0:10'));
  assert.ok(!html.includes('leído hasta'));
  const anterior = pintar({
    estado: 'listo', dias: 30, csv,
    informe: { ...base, resumenAnterior: { ...base.resumenAnterior, profundidad: null } },
  });
  assert.match(anterior, /Leído hasta<\/p><p class="aa-est-cifra-valor">64\s%<\/p><\/div>/, 'sin dato antes no hay variación');
});

test('los textos ajenos salen escapados', () => {
  const largo = '<b>' + 'x'.repeat(300);
  const html = pintar({
    estado: 'listo', dias: 30, csv,
    informe: informeEjemplo({
      paginas: [{ ruta: '/a/', titulo: largo, seccion: 'Sucesos', visitas: 3, segundosMedia: 10, profundidadMedia: 50 }],
      anunciantes: [{ anunciante: '<i>"Uno"</i>', impresiones: 3, clics: 1, ctr: 0.3333 }],
    }),
  });
  assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(!html.includes('<b>x'));
  assert.ok(!html.includes('<i>"Uno"'));
});

test('error con botón para reintentar, y cargando', () => {
  assert.ok(pintar({ estado: 'error', dias: 30, csv }).includes('Volver a intentarlo'));
  assert.ok(pintar({ estado: 'cargando', dias: 30, csv }).includes('Cargando las estadísticas'));
});

test('el selector marca el periodo elegido', () => {
  const html = pintar({ estado: 'listo', informe: informeEjemplo({ dias: 7 }), dias: 7, csv });
  assert.match(html, /aria-pressed="true"[^>]*>7 días/);
  assert.ok(html.includes('Los últimos 7 días'));
});

test('el CSV lleva su acción, su nonce y sus fechas', () => {
  const html = pintar({ estado: 'listo', informe: informeEjemplo(), dias: 30, csv });
  for (const t of ['action="/wp-admin/admin-post.php"', 'value="almanzora_csv_publicidad"', 'name="_wpnonce" value="n0nce"',
    'name="desde" value="2026-11-15"', 'name="hasta" value="2026-12-15"']) {
    assert.ok(html.includes(t), t);
  }
});

test('móvil, ordenador y tableta con sus nombres y porcentajes', () => {
  const html = pintar({
    estado: 'listo', dias: 30, csv,
    informe: informeEjemplo({ dispositivos: { total: 100, sinDato: 0, filas: [{ etiqueta: 'Móvil', valor: 71 }, { etiqueta: 'Escritorio', valor: 24 }, { etiqueta: 'Tablet', valor: 5 }] } }),
  });
  for (const t of ['Móvil', 'Ordenador', 'Tableta', '71 %', '24 %', '5 %']) assert.ok(html.includes(t), t);
});

test('un reparto dice cuántas no tienen dato', () => {
  const html = pintar({ estado: 'listo', informe: informeEjemplo(), dias: 30, csv });
  assert.ok(html.includes('894 sin dato'));
});

/* ---------- Compilación ---------- */

test('la compilación no pide nada fuera de cms', async () => {
  const { execFileSync } = await import('node:child_process');
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  execFileSync(process.execPath, [new URL('./compilar-estadisticas.mjs', import.meta.url).pathname], { stdio: 'pipe' });
  const build = new URL('../wordpress/almanzora-astro/build/', import.meta.url);
  const js = readFileSync(new URL('estadisticas.js', build), 'utf8');
  const css = readFileSync(new URL('estadisticas.css', build), 'utf8');
  assert.ok(!/https?:\/\//.test(js), 'el JS no pide nada fuera');
  assert.ok(!/https?:\/\//.test(css), 'el CSS no pide nada fuera');
  const fuentes = new URL('../wordpress/almanzora-astro/fuentes/', import.meta.url);
  const ficheros = readdirSync(fuentes).filter((f) => f.endsWith('.woff2'));
  assert.ok(ficheros.length >= 4, 'Playfair, Inter e IBM Plex Mono');
  for (const f of ficheros) assert.ok(css.includes(`url(../fuentes/${f})`) || css.includes(`url("../fuentes/${f}")`), f);
  for (const [, f] of css.matchAll(/url\("?\.\.\/fuentes\/([^")]+)"?\)/g)) assert.ok(existsSync(new URL(f, fuentes)), f);
  assert.ok(readdirSync(fuentes).some((f) => f.startsWith('OFL')), 'la licencia va con las fuentes');
  assert.match(css, /\.aa-est\b/);
});
