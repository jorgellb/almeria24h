// Pruebas de la pantalla de publicidad del gestor (wordpress/publicidad-panel/).
//
// La lógica se prueba tal cual. Los componentes se compilan con esbuild en
// memoria y se pintan con React en el servidor, con el `wp` del escritorio
// sustituido por React: así se ve lo que enseñan sin abrir un navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TEXTOS_ESTADO, disposicion, resumenEmpresas } from '../wordpress/publicidad-panel/logica.js';

const raiz = new URL('../wordpress/publicidad-panel/', import.meta.url);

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

const pieza = (id, empresa, extra = {}) => ({
  id, tipo: 'image', url: `https://cms.actualidadalmanzora.es/${id}.jpg`, empresa, destino: 'https://e.example/',
  sinEnlace: false, apertura: 'auto', inicio: '', fin: '', activa: true, ...extra,
});

const campana = (piezas, extra = {}) => ({
  anunciante: '', formato: null, activo: true, html: '', rotacionMs: 6000, vueltaS: 40, modificado: 1, piezas, ...extra,
});

/** Los 22 huecos como los da GET almanzora/v1/publicidad. */
function datosDePrueba(cambios = {}) {
  const huecos = [];
  for (const [grupo, nombre, total] of [['izq', 'Izquierda', 7], ['der', 'Derecha', 7], ['centro', 'Centro', 8]]) {
    for (let i = 1; i <= total; i++) {
      const id = `${grupo}-${i}`;
      const formato = grupo !== 'centro' ? null : i === 1 ? 'ancho' : 'pequeno';
      huecos.push({
        id, nombre: `${nombre} ${i}`, grupo, formato, movimiento: formato === 'pequeno' ? 'carrusel' : 'fundido',
        estado: 'libre', campana: null, cifras: {}, ...cambios[id],
      });
    }
  }
  return { hoy: '2026-12-15', puedeHtml: true, huecos };
}

test('resumen de empresas de un hueco', () => {
  assert.equal(resumenEmpresas(null), '');
  assert.equal(resumenEmpresas(campana([])), '');
  assert.equal(resumenEmpresas(campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Uno'), pieza('pa00003', 'Uno')])), 'Uno');
  assert.equal(resumenEmpresas(campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos')])), '2 empresas');
  assert.equal(resumenEmpresas(campana([], { anunciante: 'Red', html: '<ins></ins>' })), 'Red');
  assert.equal(resumenEmpresas(campana([], { html: '<ins></ins>' })), 'Código de red');
});

test('los huecos se colocan como en la web', () => {
  const { izq, centro, der } = disposicion(datosDePrueba().huecos.reverse());
  assert.deepEqual([izq.length, centro.length, der.length], [7, 8, 7]);
  assert.deepEqual(centro.map((h) => h.id).slice(0, 3), ['centro-1', 'centro-2', 'centro-3']);
});

test('el mapa enseña los 22 huecos, sus empresas y la leyenda', async () => {
  const App = await componente('App.jsx', 'App');
  const datos = datosDePrueba({
    'centro-5': { estado: 'marcha', campana: campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos'), pieza('pa00003', 'Tres')], { formato: 'pequeno' }) },
  });
  const html = renderToStaticMarkup(React.createElement(App, { datosIniciales: datos }));
  assert.equal(html.match(/data-hueco="/g)?.length, 22);
  assert.ok(html.includes('Centro 5'));
  assert.ok(html.includes('3 empresas'));
  for (const texto of Object.values(TEXTOS_ESTADO)) assert.ok(html.includes(texto), `falta «${texto}» en la leyenda`);
});
