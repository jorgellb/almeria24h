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
import {
  APARATOS, TEXTOS_ESTADO, TEXTOS_FORMATO, VISIBLES_DE_FABRICA, diasHasta, disposicion, hayCambios, medidasHueco, moverPieza, piezaNueva, piezasQueSeVen,
  piezasSinMovil, proporcionEncaja, resumenEmpresas, puedeGuardar, subirFicheros, tipoDeMedio, validarPieza, visiblesDe,
} from '../wordpress/publicidad-panel/logica.js';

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

test('un banner puede llevar a una página del propio periódico (Maraú, 16-dic)', () => {
  assert.deepEqual(validarPieza(pieza('pa00001', 'Uno', { destino: '/marau-9-aniversario' })), []);
  assert.deepEqual(validarPieza(pieza('pa00001', 'Uno', { destino: '/seccion/accidentes-trenes?desde=banner#inicio' })), []);
  // «//» o «/\» llevan a otro sitio aunque empiecen por barra; con espacios no es una dirección.
  for (const destino of ['//otro.example/x', '/\\otro.example', '/a b']) {
    assert.deepEqual(validarPieza(pieza('pa00001', 'Uno', { destino })).map((a) => a.mensaje), ['El enlace tiene que empezar por https://, http:// o por / si es una página de este periódico.'], destino);
  }
});

test('los avisos de una ficha son los del gestor', () => {
  assert.deepEqual(validarPieza(pieza('pa00001', '', { destino: 'javascript:x' })).map((a) => a.campo), ['empresa', 'destino']);
  assert.deepEqual(validarPieza(pieza('pa00001', 'Uno', { destino: '' })).map((a) => a.mensaje),
    ['Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».']);
  assert.deepEqual(validarPieza(pieza('pa00001', 'Uno', { tipo: 'youtube', url: 'https://youtu.be/x', destino: '' })), []);
  assert.deepEqual(validarPieza(pieza('pa00001', 'Uno', { destino: '', sinEnlace: true })), []);
  assert.deepEqual(validarPieza(pieza('pa00001', 'Uno', { inicio: '2026-12-20', fin: '2026-12-10' })).map((a) => a.campo), ['fechas']);
});

test('el tamaño de la imagen se compara con el del hueco', () => {
  assert.equal(proporcionEncaja(300, 250, 'centro', 'pequeno'), true);
  assert.equal(proporcionEncaja(728, 90, 'centro', 'pequeno'), false);
  assert.equal(proporcionEncaja(1160, 400, 'centro', 'ancho'), true);
  assert.equal(proporcionEncaja(300, 600, 'izq', null), true);
});

test('fechas, orden, tipo, piezas nuevas y cambios', () => {
  assert.equal(diasHasta('2026-12-20', '2026-12-15'), 5);
  assert.equal(diasHasta('', '2026-12-15'), null);
  const lista = ['a', 'b', 'c'];
  assert.deepEqual(moverPieza(lista, 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(lista, ['a', 'b', 'c']);
  assert.equal(tipoDeMedio('https://youtu.be/x'), 'youtube');
  assert.equal(tipoDeMedio('https://e.es/v.mp4'), 'video');
  assert.equal(tipoDeMedio('https://e.es/a.jpg'), 'image');
  const nueva = piezaNueva({ tipo: 'image', url: 'https://e.es/a.jpg' });
  assert.match(nueva.id, /^p[a-f0-9]{10}$/);
  assert.deepEqual({ ...nueva, id: '' }, { id: '', tipo: 'image', url: 'https://e.es/a.jpg', empresa: '', destino: '', sinEnlace: false,
    apertura: 'auto', inicio: '', fin: '', activa: true });
  assert.equal(hayCambios({ a: 1 }, { a: 1 }), false);
  assert.equal(hayCambios({ a: 1 }, { a: 2 }), true);
});

test('el editor enseña una ficha por imagen, con sus avisos y sus cifras', async () => {
  const App = await componente('App.jsx', 'App');
  const datos = datosDePrueba({
    'centro-5': {
      estado: 'marcha',
      campana: campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos', { destino: '' }), pieza('pa00003', 'Tres')], { formato: 'pequeno' }),
      cifras: { pa00001: { mes: { impresiones: 12, clics: 3 }, total: { impresiones: 40, clics: 5 } } },
    },
  });
  const html = renderToStaticMarkup(React.createElement(App, {
    datosIniciales: datos, elegidoInicial: 'centro-5', medidasIniciales: { pa00002: { ancho: 728, alto: 90 } },
  }));
  assert.ok(html.includes('Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».'));
  assert.ok(html.includes('La imagen mide 728×90 y el hueco es 300×250: se verá con bandas.'));
  assert.equal(html.match(/>Empresa</g)?.length, 3);
  assert.ok(html.includes('Este mes: 12 vistas · 3 clics'));
  assert.ok(html.includes('Desde que se puso: 40 vistas · 5 clics'));
  assert.ok(html.includes('Segundos por vuelta del carrusel'));
  assert.ok(html.includes('>Guardar<'));
  assert.ok(html.includes('Añadir imágenes'));
  assert.ok(html.includes('>Vista previa<'));
});

test('la vista previa usa la medida del hueco y solo lo que se ve hoy', () => {
  assert.deepEqual(medidasHueco('centro', 'ancho'), { ancho: 970, alto: 330 });
  assert.deepEqual(medidasHueco('der', null), { ancho: 300, alto: 600 });
  const c = campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos', { activa: false }), pieza('pa00003', 'Tres', { fin: '2026-12-14' }),
    pieza('pa00004', 'Cuatro', { inicio: '2026-12-16' })]);
  assert.deepEqual(piezasQueSeVen(c, '2026-12-15').map((p) => p.id), ['pa00001']);
  assert.deepEqual(piezasQueSeVen({ ...c, activo: false }, '2026-12-15'), []);
  assert.deepEqual(piezasQueSeVen(null, '2026-12-15'), []);
});

test('la vista previa mueve el carrusel y funde lo ancho', async () => {
  const VistaPrevia = await componente('VistaPrevia.jsx', 'VistaPrevia');
  const pinta = (props) => renderToStaticMarkup(React.createElement(VistaPrevia, { hoy: '2026-12-15', ...props }));
  const carrusel = pinta({
    grupo: 'centro', formato: 'pequeno',
    campana: campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos'), pieza('pa00003', 'Tres'), pieza('pa00004', 'Cuatro')], { formato: 'pequeno', vueltaS: 30 }),
  });
  // Cuatro imágenes cuando en el escritorio se ven tres: se mueve (19-dic: con tres o menos se queda quieta).
  assert.ok(carrusel.includes('animation-duration:30s'));
  // Las cuatro y su copia oculta, que es la que deja el bucle sin salto (como en la web).
  assert.equal(carrusel.match(/<img /g)?.length, 8);
  assert.equal(carrusel.match(/aria-hidden="true"/g)?.length, 1);
  const fundido = pinta({ grupo: 'centro', formato: 'ancho', campana: campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos')], { formato: 'ancho' }) });
  assert.ok(fundido.includes('data-fundido="6000"'));
  assert.equal(fundido.match(/<img /g)?.length, 2);
  const vacia = pinta({ grupo: 'izq', formato: null, campana: campana([pieza('pa00001', 'Uno', { activa: false })]) });
  assert.ok(vacia.includes('Ahora mismo este hueco no enseña nada.'));
});

test('con código de red, el mapa y el editor dicen que se ve el código', async () => {
  const conRed = campana([pieza('pa00001', 'Foto')], { html: '<ins></ins>', anunciante: 'Red X' });
  assert.equal(resumenEmpresas(conRed), 'Red X');
  const App = await componente('App.jsx', 'App');
  const html = renderToStaticMarkup(React.createElement(App, {
    datosIniciales: datosDePrueba({ 'der-2': { estado: 'marcha', campana: conRed } }), elegidoInicial: 'der-2',
  }));
  assert.ok(html.includes('Con código de red, la web enseña el código y no las imágenes.'));
});

test('un hueco libre no se guarda sin imágenes ni código', () => {
  const vacia = campana([]);
  assert.equal(puedeGuardar(vacia, true), false);
  assert.equal(puedeGuardar(vacia, false), true, 'vaciar un hueco ocupado sí se guarda: lo deja libre');
  assert.equal(puedeGuardar(campana([pieza('pa00001', 'Uno')]), true), true);
  assert.equal(puedeGuardar(campana([], { html: '<ins></ins>' }), true), true);
});

test('la pantalla compilada usa el React de WordPress (wp.element), no el del proyecto', async () => {
  // WordPress trae su propio React (18 en cms); si el script lleva dentro la forma de crear
  // elementos del React del proyecto (19), WordPress no los entiende y la pantalla se queda
  // en «Cargando la publicidad…».
  const { execFileSync } = await import('node:child_process');
  const { readFileSync } = await import('node:fs');
  execFileSync(process.execPath, [new URL('./compilar-publicidad.mjs', import.meta.url).pathname], { stdio: 'pipe' });
  const js = readFileSync(new URL('../wordpress/almanzora-astro/build/publicidad.js', import.meta.url), 'utf8');
  assert.ok(js.includes('wp.element.createElement'), 'los elementos se crean con wp.element.createElement');
  assert.ok(!js.includes('react.transitional.element') && !js.includes('react.element'), 'no lleva dentro ningún React propio');
});

test('al subir varios ficheros se juntan todos los motivos de rechazo, no solo el último', async () => {
  const fichero = (name, type) => ({ name, type });
  const subirUno = async (f) => {
    if (f.name !== 'bien.jpg') throw new Error('Ese archivo es demasiado grande.');
    return { source_url: 'https://cms.example/bien.jpg', mime_type: 'image/jpeg' };
  };
  const { piezas, avisos } = await subirFicheros([fichero('bien.jpg', 'image/jpeg'), fichero('notas.txt', 'text/plain'),
    fichero('enorme.jpg', 'image/jpeg'), fichero('otra.png', 'image/png')], subirUno);
  assert.deepEqual(piezas.map((p) => [p.tipo, p.url]), [['image', 'https://cms.example/bien.jpg']]);
  assert.deepEqual(avisos, ['Solo se pueden añadir imágenes y vídeos.', 'enorme.jpg: Ese archivo es demasiado grande.',
    'otra.png: Ese archivo es demasiado grande.']);
});

test('en el mapa los huecos centrales van todos a lo ancho, en su orden y con su formato dentro', async () => {
  // Jorge (15-dic): el tamaño no es del hueco; dentro de cada hueco se elige si son
  // varias pequeñas en carrusel o una o más grandes con fundido.
  const App = await componente('App.jsx', 'App');
  const datos = datosDePrueba({
    'centro-2': { estado: 'marcha', formato: 'ancho', campana: campana([pieza('pa00001', 'Uno')], { formato: 'ancho' }) },
    'centro-5': { estado: 'marcha', campana: campana([pieza('pa00002', 'Dos'), pieza('pa00003', 'Tres')], { formato: 'pequeno' }) },
  });
  const html = renderToStaticMarkup(React.createElement(App, { datosIniciales: datos }));
  assert.doesNotMatch(html, /aa-pequenos/, 'ningún hueco central va aparte en una rejilla de cajitas');
  const centro = html.slice(html.indexOf('aa-centro'), html.lastIndexOf('aa-riel'));
  assert.deepEqual([...centro.matchAll(/data-hueco="([^"]+)"/g)].map((m) => m[1]),
    ['centro-1', 'centro-2', 'centro-3', 'centro-4', 'centro-5', 'centro-6', 'centro-7', 'centro-8']);
  const caja = (id) => html.match(new RegExp(`data-hueco="${id}"[^>]*>(.*?)</button>`))[1];
  assert.match(caja('centro-2'), new RegExp(TEXTOS_FORMATO.ancho));
  assert.match(caja('centro-5'), new RegExp(TEXTOS_FORMATO.pequeno));
  assert.doesNotMatch(caja('centro-7'), new RegExp(`${TEXTOS_FORMATO.ancho}|${TEXTOS_FORMATO.pequeno}`), 'un hueco libre no dice formato: se elige al llenarlo');
  assert.doesNotMatch(caja('izq-1'), new RegExp(`${TEXTOS_FORMATO.ancho}|${TEXTOS_FORMATO.pequeno}`));
});

test('dentro de un hueco central se elige entre varias pequeñas en carrusel o una o más grandes', async () => {
  const App = await componente('App.jsx', 'App');
  const html = renderToStaticMarkup(React.createElement(App, { datosIniciales: datosDePrueba(), elegidoInicial: 'centro-7' }));
  const opciones = [...html.matchAll(/<option value="(ancho|pequeno)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(opciones.map(([valor]) => valor), ['pequeno', 'ancho']);
  const texto = Object.fromEntries(opciones);
  assert.match(texto.pequeno, /^Pequeñas en carrusel: varias en fila de 300 × 250/);
  assert.match(texto.ancho, /^Grandes con fundido: una o varias de 970 × 330/);
  assert.match(html, /Tamaño de las imágenes/);
  const lateral = renderToStaticMarkup(React.createElement(App, { datosIniciales: datosDePrueba(), elegidoInicial: 'izq-1' }));
  assert.doesNotMatch(lateral, /Tamaño de las imágenes/, 'los laterales tienen un solo tamaño');
});

// Publicidad por aparato (19-dic): cuántas se ven en cada aparato y la imagen de móvil de los anchos.
test('cuántas se ven por aparato: de fábrica, acotado y con lo que falte', () => {
  assert.deepEqual(VISIBLES_DE_FABRICA, { escritorio: 3, tableta: 3, movil: 1 });
  assert.deepEqual(visiblesDe(undefined), { escritorio: 3, tableta: 3, movil: 1 });
  assert.deepEqual(visiblesDe({ escritorio: 9, tableta: 0, movil: 'dos' }), { escritorio: 5, tableta: 1, movil: 1 });
  assert.deepEqual(APARATOS.map(([id, , ancho]) => [id, ancho]), [['escritorio', 970], ['tableta', 736], ['movil', 358]]);
});

test('la imagen de móvil se valida como en el gestor y se cuentan las que faltan', () => {
  const base = { ...piezaNueva({ tipo: 'image', url: 'https://cms.example/a.jpg' }), empresa: 'E', sinEnlace: true };
  assert.deepEqual(validarPieza({ ...base, urlMovil: 'javascript:alert(1)' }).map((a) => [a.campo, a.mensaje]),
    [['urlMovil', 'La dirección de la imagen de móvil no es válida.']]);
  assert.deepEqual(validarPieza({ ...base, urlMovil: '' }), []);
  const hoy = '2026-12-19';
  assert.equal(piezasSinMovil({ piezas: [base, { ...base, id: 'p2' }] }, hoy), null);
  assert.deepEqual(piezasSinMovil({ piezas: [{ ...base, urlMovil: 'https://cms.example/m.jpg' }, { ...base, id: 'p2' }] }, hoy), { sin: 1, total: 2 });
  // Un vídeo o un YouTube no tienen imagen de móvil: en un hueco que cambia de forma, también salen con bandas.
  const video = { ...piezaNueva({ tipo: 'video', url: 'https://cms.example/v.mp4' }), id: 'p3', empresa: 'E', sinEnlace: true };
  const youtube = { ...piezaNueva({ tipo: 'youtube', url: 'https://youtu.be/abcdefghijk' }), id: 'p4', empresa: 'E', sinEnlace: true };
  assert.deepEqual(piezasSinMovil({ piezas: [{ ...base, urlMovil: 'https://cms.example/m.jpg' }, video, youtube] }, hoy), { sin: 2, total: 3 });
});

test('el editor de un hueco pequeño pide cuántas se ven en cada aparato', async () => {
  const App = await componente('App.jsx', 'App');
  const datos = datosDePrueba({
    'centro-5': { estado: 'marcha', campana: campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos')], { formato: 'pequeno' }) },
  });
  const html = renderToStaticMarkup(React.createElement(App, { datosIniciales: datos, elegidoInicial: 'centro-5' }));
  assert.ok(html.includes('Imágenes a la vez'));
  /*
    Un desplegable y no una casilla numérica: la casilla controlada no dejaba
    vaciarla con Retroceso, y al escribir 2 se quedaba en «12» (revisión del 19-dic).
  */
  assert.doesNotMatch(html, /<input[^>]*data-aparato=/);
  const lista = (aparato) => html.match(new RegExp(`<select[^>]*data-aparato="${aparato}"[^>]*>([\\s\\S]*?)</select>`))?.[1] ?? '';
  const valores = ['escritorio', 'tableta', 'movil'].map((aparato) => [
    lista(aparato).match(/<option value="(\d+)" selected="">/)?.[1],
    (lista(aparato).match(/<option /g) ?? []).length,
  ]);
  assert.deepEqual(valores, [['3', 5], ['3', 4], ['1', 3]]);
  for (const rotulo of ['>Escritorio<', '>Tableta<', '>Móvil<']) assert.ok(html.includes(rotulo), rotulo);
  assert.doesNotMatch(html, /no tienen imagen de móvil/);
});

test('un hueco ancho avisa de las piezas sin imagen de móvil', async () => {
  const App = await componente('App.jsx', 'App');
  const datos = datosDePrueba({
    'centro-1': {
      estado: 'marcha',
      campana: campana([pieza('pa00001', 'Uno', { urlMovil: 'https://cms.actualidadalmanzora.es/m.jpg' }), pieza('pa00002', 'Dos')], { formato: 'ancho' }),
    },
  });
  const html = renderToStaticMarkup(React.createElement(App, { datosIniciales: datos, elegidoInicial: 'centro-1' }));
  assert.ok(html.includes('En el móvil, 1 de 2 piezas no tienen imagen de móvil: saldrán con bandas.'));
  assert.doesNotMatch(html, /Imágenes a la vez/, 'los anchos no tienen carrusel');
  // Con código de red la web enseña el código, no las imágenes: el aviso de bandas no toca.
  const conRed = datosDePrueba({
    'centro-1': {
      estado: 'marcha',
      campana: campana([pieza('pa00001', 'Uno', { urlMovil: 'https://cms.actualidadalmanzora.es/m.jpg' }), pieza('pa00002', 'Dos')],
        { formato: 'ancho', html: '<div>red</div>' }),
    },
  });
  const deRed = renderToStaticMarkup(React.createElement(App, { datosIniciales: conRed, elegidoInicial: 'centro-1' }));
  assert.doesNotMatch(deRed, /no tienen imagen de móvil/);
});

test('la ficha de una imagen en un hueco ancho ofrece la imagen de móvil; en uno pequeño, no', async () => {
  const FichaPieza = await componente('FichaPieza.jsx', 'FichaPieza');
  const nada = () => {};
  const pinta = (formato, extra = {}, medidaMovil) => renderToStaticMarkup(React.createElement(FichaPieza, {
    pieza: pieza('pa00001', 'Uno', extra), indice: 0, total: 1, hoy: '2026-12-19', grupo: 'centro', formato, erroresServidor: [],
    medidaMovil, cambiar: nada, mover: nada, quitar: nada, arrastre: { empezar: nada, terminar: nada, encima: nada, soltar: nada },
  }));
  const ancho = pinta('ancho');
  assert.ok(ancho.includes('Imagen para el móvil (300 × 250)'));
  assert.ok(ancho.includes('Elegir imagen'));
  const conMovil = pinta('ancho', { urlMovil: 'https://cms.actualidadalmanzora.es/m.jpg' }, { ancho: 970, alto: 330 });
  assert.ok(conMovil.includes('src="https://cms.actualidadalmanzora.es/m.jpg"'), 'falta la miniatura');
  assert.ok(conMovil.includes('La imagen de móvil mide 970×330 y el hueco del móvil es 300×250: se verá con bandas.'));
  const pequeno = pinta('pequeno', { urlMovil: 'https://cms.actualidadalmanzora.es/m.jpg' });
  assert.doesNotMatch(pequeno, /Imagen para el móvil|Elegir imagen/);
  assert.doesNotMatch(pinta('ancho', { tipo: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' }), /Imagen para el móvil/, 'solo las imágenes');
});

test('la vista previa cambia de aparato y aplica las reglas de la web', async () => {
  const VistaPrevia = await componente('VistaPrevia.jsx', 'VistaPrevia');
  const pinta = (props) => renderToStaticMarkup(React.createElement(VistaPrevia, { hoy: '2026-12-15', ...props }));
  const tres = campana([pieza('pa00001', 'Uno'), pieza('pa00002', 'Dos'), pieza('pa00003', 'Tres')], { formato: 'pequeno', visibles: { escritorio: 3, tableta: 3, movil: 1 } });
  const html = pinta({ grupo: 'centro', formato: 'pequeno', campana: tres });
  const botones = [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([^<]*)<\/button>/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(botones, [['Escritorio', 'true'], ['Tableta', 'false'], ['Móvil', 'false']]);
  assert.match(html, /--aa-ancho:970/);
  assert.match(html, /aa-vp-quieta/);
  // En el móvil se ve una a la vez: la tira se mueve.
  const movil = pinta({ grupo: 'centro', formato: 'pequeno', campana: tres, aparatoInicial: 'movil' });
  assert.match(movil, /--aa-ancho:358/);
  assert.doesNotMatch(movil, /aa-vp-quieta/);
  // Un ancho con imagen de móvil en una pieza: en el móvil, caja de 6:5 y esa imagen.
  const ancho = campana([pieza('pa00001', 'Uno', { urlMovil: 'https://cms.actualidadalmanzora.es/m.jpg' }), pieza('pa00002', 'Dos')], { formato: 'ancho' });
  const anchoMovil = pinta({ grupo: 'centro', formato: 'ancho', campana: ancho, aparatoInicial: 'movil' });
  assert.match(anchoMovil, /--aa-ancho:358;--aa-alto:298/);
  assert.deepEqual([...anchoMovil.matchAll(/<img[^>]*src="([^"]+)"/g)].map((m) => m[1]),
    ['https://cms.actualidadalmanzora.es/m.jpg', 'https://cms.actualidadalmanzora.es/pa00002.jpg']);
  assert.match(pinta({ grupo: 'centro', formato: 'ancho', campana: ancho }), /--aa-ancho:970;--aa-alto:330/);
  // Los laterales solo salen en el escritorio: sin botones de aparato.
  assert.doesNotMatch(pinta({ grupo: 'izq', formato: null, campana: campana([pieza('pa00001', 'Uno')]) }), /aria-pressed/);
});
