// Pruebas de la pantalla «Estadísticas» del gestor (wordpress/estadisticas-panel/).
//
// La lógica se prueba tal cual. Los componentes se compilan con esbuild en
// memoria y se pintan con React en el servidor, con el `wp` del escritorio
// sustituido por React, como en probar-publicidad-panel.mjs.
// Uso: node --test scripts/probar-estadisticas-panel.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NOMBRE_DISPOSITIVO, anchoBarra, area, describirSerie, duracion, fechaCorta, fechaLarga, fraseHoras, horasPunta,
  lineaHoy, lineaPeriodo, maximoComun, moverIndice, numero, porcentaje, rango, trazado, variacion,
} from '../wordpress/estadisticas-panel/logica.js';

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
