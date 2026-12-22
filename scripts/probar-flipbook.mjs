// Pruebas del libro de las ferias (flipbook): src/lib/flipbook/.
// Node 26 quita los tipos al importar un .ts.
// Uso: node --test scripts/probar-flipbook.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { librosConPdf, rutaDePdf, subidaDePdf, tieneLibro } from '../src/lib/flipbook/libros.ts';
import {
  ZOOM_MAXIMO, acercarEn, encuadrar, enlacesCompartir, escalaDeDibujo, grosorHojas, lugarDelLibro,
  paginasAPreparar, paginasVisibles, rotuloPaginas, rotulosAmpliar, siguienteZoom, textoLegible, ultimaPosicion,
} from '../src/lib/flipbook/logica.ts';
import { sanitizePagina } from '../src/lib/cms/sanitize.ts';

const CMS = 'https://cms.actualidadalmanzora.es';
const PDF = `${CMS}/wp-content/uploads/2026/11/fiestascuevas2026.pdf`;
const tarjeta = (href) => `<div class="wp-block-file almanzora-flipbook"><a href="${href}">Feria de Cuevas</a><a href="${href}" class="wp-block-file__button">Abrir el PDF</a></div>`;

test('el saneado de las páginas deja pasar la marca del libro', () => {
  assert.match(sanitizePagina(tarjeta(PDF)), /^<div class="wp-block-file almanzora-flipbook"><a href="https:\/\/cms[^"]+\.pdf"/);
  // Con otra clase cualquiera no: se podría vestir un trozo de página como si fuera del diario.
  assert.doesNotMatch(sanitizePagina('<div class="aalfb almanzora-flipbook-falso">x</div>'), /class=/);
});

test('un PDF subido a cms se pide por la propia web, que lo trae de cms', () => {
  assert.equal(rutaDePdf(PDF, CMS), '/pdf/2026/11/fiestascuevas2026.pdf');
  assert.equal(rutaDePdf(PDF, CMS + '/'), '/pdf/2026/11/fiestascuevas2026.pdf');
  assert.equal(rutaDePdf(`${CMS}/wp-content/uploads/2026/09/Feria-vera2026.PDF`, CMS), '/pdf/2026/09/Feria-vera2026.PDF');
  // Un nombre con tilde llega codificado y se deja codificado.
  assert.equal(rutaDePdf(`${CMS}/wp-content/uploads/2026/09/Huércal_ñ.pdf`, CMS), '/pdf/2026/09/Hu%C3%A9rcal_%C3%B1.pdf');
  assert.equal(rutaDePdf(`${CMS}/wp-content/uploads/2026/09/Hu%C3%A9rcal.pdf`, CMS), '/pdf/2026/09/Hu%C3%A9rcal.pdf');
});

test('lo que no es un PDF de la biblioteca de cms no pasa por la web', () => {
  for (const url of [
    'https://otro.example/wp-content/uploads/2026/11/a.pdf',
    `${CMS}.otro.example/wp-content/uploads/2026/11/a.pdf`,
    'http://cms.actualidadalmanzora.es/wp-content/uploads/2026/11/a.pdf',
    `${CMS}/wp-content/uploads/2026/11/a.php`,
    `${CMS}/wp-content/uploads/2026/11/../../../wp-config.pdf`,
    `${CMS}/wp-content/uploads/2026/11/sub/a.pdf`,
    `${CMS}/wp-content/plugins/x/a.pdf`,
    `${CMS}/wp-content/uploads/2026/11/.pdf`,
    `${CMS}/wp-content/uploads/2026/11/a.pdf?descarga=1`,
    '/wp-content/uploads/2026/11/a.pdf',
    'no es una dirección',
  ]) assert.equal(rutaDePdf(url, CMS), null, url);
});

test('la dirección de la web se traduce al fichero de cms solo si es un PDF de la biblioteca', () => {
  assert.equal(subidaDePdf('2026/11/fiestascuevas2026.pdf'), 'wp-content/uploads/2026/11/fiestascuevas2026.pdf');
  assert.equal(subidaDePdf('2026/09/Huércal.pdf'), 'wp-content/uploads/2026/09/Hu%C3%A9rcal.pdf');
  for (const ruta of ['2026/11/../../wp-config.pdf', '2026/11/a.php', '2026/11/sub/a.pdf', '../2026/11/a.pdf',
    '2026/1/a.pdf', 'x/11/a.pdf', '2026/11/.pdf', '2026/11/a.pdf/', '', undefined]) {
    assert.equal(subidaDePdf(ruta), null, String(ruta));
  }
});

test('la tarjeta del libro lleva la dirección propia del PDF para el visor', () => {
  assert.equal(librosConPdf(tarjeta(PDF), CMS),
    tarjeta(PDF).replace('almanzora-flipbook"', 'almanzora-flipbook" data-pdf="/pdf/2026/11/fiestascuevas2026.pdf"'));
});

test('un PDF cambiado con el mismo nombre tiene otra dirección (22-dic)', () => {
  assert.match(librosConPdf(tarjeta(PDF + '?v=1798048718'), CMS), /data-pdf="\/pdf\/2026\/11\/fiestascuevas2026\.pdf\?v=1798048718"/);
  // Solo la fecha: cualquier otra cosa detrás del nombre sigue sin pasar por la web.
  for (const cola of ['?v=x', '?v=1&a=2', '?descarga=1', '?v=1#a']) assert.doesNotMatch(librosConPdf(tarjeta(PDF + cola), CMS), /data-pdf/, cola);
});

test('un libro con el PDF fuera de cms se queda en tarjeta, y las demás tarjetas no se tocan', () => {
  const fuera = tarjeta('https://otro.example/a.pdf');
  assert.equal(librosConPdf(fuera, CMS), fuera);
  const normal = `<div class="wp-block-file"><a href="${PDF}">PDF</a></div>`;
  assert.equal(librosConPdf(normal, CMS), normal);
  const dos = tarjeta(PDF) + '<p>entre medias</p>' + tarjeta(`${CMS}/wp-content/uploads/2026/10/otro.pdf`);
  assert.deepEqual([...librosConPdf(dos, CMS).matchAll(/data-pdf="([^"]+)"/g)].map((m) => m[1]),
    ['/pdf/2026/11/fiestascuevas2026.pdf', '/pdf/2026/10/otro.pdf']);
});

test('una página con libro lo sabe, para no repetir la portada encima (16-dic)', () => {
  assert.equal(tieneLibro(librosConPdf(tarjeta(PDF), CMS)), true);
  // Sin PDF propio la tarjeta no se convierte en libro: ahí la portada sí ayuda.
  assert.equal(tieneLibro(librosConPdf(tarjeta('https://otro.example/fuera.pdf'), CMS)), false);
  assert.equal(tieneLibro('<p>Programa de fiestas</p><div class="wp-block-file"><a href="x.pdf">PDF</a></div>'), false);
  // El texto de la página no cuenta: solo la tarjeta que pinta el gestor.
  assert.equal(tieneLibro('<p>class="wp-block-file almanzora-flipbook" data-pdf="/pdf/2026/11/a.pdf"</p>'), false);
});

test('la portada y la contraportada van solas, y las demás de dos en dos, como en papel', () => {
  assert.deepEqual(paginasVisibles(0, 84, false), [0]);
  assert.deepEqual(paginasVisibles(1, 84, false), [1, 2]);
  assert.deepEqual(paginasVisibles(83, 84, false), [83]);
  assert.deepEqual(paginasVisibles(3, 5, false), [3, 4]);
  // En el móvil, siempre una.
  assert.deepEqual(paginasVisibles(1, 84, true), [1]);
  assert.deepEqual(paginasVisibles(0, 0, true), []);
});

test('se prepara primero lo que se ve, luego la hoja siguiente y luego la anterior', () => {
  assert.deepEqual(paginasAPreparar(0, 84, false), [0, 1, 2]);
  assert.deepEqual(paginasAPreparar(5, 84, false), [5, 6, 7, 8, 3, 4]);
  assert.deepEqual(paginasAPreparar(81, 84, false), [81, 82, 83, 79, 80]);
  assert.deepEqual(paginasAPreparar(83, 84, false), [83, 81, 82]);
  assert.deepEqual(paginasAPreparar(1, 84, false), [1, 2, 3, 4, 0]);
  assert.deepEqual(paginasAPreparar(5, 84, true), [5, 6, 4]);
  assert.deepEqual(paginasAPreparar(0, 1, false), [0]);
});

test('la flecha de avanzar se apaga en la última página o pareja', () => {
  assert.equal(ultimaPosicion(24, true), 23);
  assert.equal(ultimaPosicion(24, false), 23); // la contraportada, sola
  assert.equal(ultimaPosicion(5, false), 3);
  assert.equal(ultimaPosicion(2, false), 1);
  assert.equal(ultimaPosicion(1, false), 0);
});

test('el libro cerrado se centra: por delante, por detrás o abierto', () => {
  assert.equal(lugarDelLibro(0, 84, false), 'portada');
  assert.equal(lugarDelLibro(1, 84, false), 'abierto');
  assert.equal(lugarDelLibro(83, 84, false), 'contraportada');
  assert.equal(lugarDelLibro(3, 5, false), 'abierto');
  assert.equal(lugarDelLibro(0, 84, true), 'suelta');
});

test('las hojas de cada lado engordan y adelgazan al avanzar', () => {
  assert.deepEqual(grosorHojas(0, 84), { izquierda: 0, derecha: 10 });
  assert.deepEqual(grosorHojas(83, 84), { izquierda: 10, derecha: 0 });
  const medio = grosorHojas(41, 84);
  assert.ok(Math.abs(medio.izquierda - medio.derecha) <= 1);
  // Uno fino no parece un tomo.
  assert.ok(grosorHojas(0, 8).derecha <= 3);
  assert.deepEqual(grosorHojas(0, 1), { izquierda: 0, derecha: 0 });
});

test('el rótulo dice qué páginas se ven', () => {
  assert.deepEqual(rotuloPaginas([0], 84), { corto: '1 / 84', largo: 'Portada, página 1 de 84' });
  assert.deepEqual(rotuloPaginas([5, 6], 84), { corto: '6–7 / 84', largo: 'Páginas 6 y 7 de 84' });
  assert.deepEqual(rotuloPaginas([83], 84), { corto: '84 / 84', largo: 'Contraportada, página 84 de 84' });
  assert.deepEqual(rotuloPaginas([4], 84), { corto: '5 / 84', largo: 'Página 5 de 84' });
});

test('el zoom sube y baja por escalones, sin pasarse', () => {
  assert.equal(siguienteZoom(1, 1), 1.5);
  assert.equal(siguienteZoom(1, -1), 1);
  assert.equal(siguienteZoom(1.7, 1), 2);
  assert.equal(siguienteZoom(1.7, -1), 1.5);
  assert.equal(siguienteZoom(ZOOM_MAXIMO, 1), ZOOM_MAXIMO);
  assert.ok(ZOOM_MAXIMO >= 5);
});

test('al acercar, el punto señalado no se mueve', () => {
  const antes = { zoom: 1, x: 0, y: 0 };
  const despues = acercarEn(antes, 3, { x: 200, y: 100 });
  // El punto del libro que estaba bajo el dedo sigue bajo el dedo.
  assert.equal((200 - despues.x) / despues.zoom, 200);
  assert.equal((100 - despues.y) / despues.zoom, 100);
  assert.equal(acercarEn(antes, 99, { x: 0, y: 0 }).zoom, ZOOM_MAXIMO);
});

test('ampliado no se puede perder el libro fuera del marco', () => {
  // Un eje: lo que mide el marco, dónde empieza el libro y el trozo que ocupa.
  const eje = { marco: 1000, origen: 50, desde: 0, hasta: 900, margen: 10 };
  assert.equal(encuadrar(0, 1, eje), 0); // cabe: centrado
  assert.equal(encuadrar(500, 2, eje), -40); // tope por la izquierda: 10 de margen
  assert.equal(encuadrar(-5000, 2, eje), -860); // tope por la derecha: 1000 - 10 - 1800 - 50
  assert.equal(encuadrar(-300, 2, eje), -300);
  // La portada sola ocupa el centro: si cabe, se centra aunque el libro abierto no quepa.
  assert.equal(encuadrar(0, 2, { ...eje, desde: 225, hasta: 675 }), -450);
});

test('la nitidez crece con el zoom, con tope de memoria', () => {
  assert.equal(escalaDeDibujo({ ancho: 400, alto: 566, dpr: 2, zoom: 1, maxPixeles: 12e6 }), 2);
  assert.equal(escalaDeDibujo({ ancho: 400, alto: 566, dpr: 2, zoom: 3, maxPixeles: 12e6 }), 6);
  const tope = escalaDeDibujo({ ancho: 700, alto: 990, dpr: 2, zoom: 6, maxPixeles: 12e6 });
  assert.ok(700 * tope * 990 * tope <= 12e6 * 1.001 && tope > 4);
});

test('a quien no ve se le lee el texto de la página solo si se entiende', () => {
  assert.equal(textoLegible(['Lo mejor de la', ' ', 'Feria es desconectar']), 'Lo mejor de la Feria es desconectar');
  // Los anuncios con letras sueltas (visto en el de Navidad) no se leen: serían ruido.
  assert.equal(textoLegible(['M', 'L', 'V', 'Y', 'P', 'R', 'N', 'Feliz', 'K', 'C']), '');
  assert.equal(textoLegible([]), '');
});

test('compartir lleva a la página de la feria', () => {
  const e = enlacesCompartir('https://www.actualidadalmanzora.es/feria-de-cuevas/', 'Feria & más');
  assert.equal(e.facebook, 'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fwww.actualidadalmanzora.es%2Fferia-de-cuevas%2F');
  assert.equal(e.x, 'https://twitter.com/intent/tweet?url=https%3A%2F%2Fwww.actualidadalmanzora.es%2Fferia-de-cuevas%2F&text=Feria%20%26%20m%C3%A1s%20%E2%80%94%20%C2%A1No%20te%20lo%20pierdas!');
  assert.equal(e.whatsapp, 'https://wa.me/?text=Feria%20%26%20m%C3%A1s%20%E2%80%94%20%C2%A1No%20te%20lo%20pierdas!%20https%3A%2F%2Fwww.actualidadalmanzora.es%2Fferia-de-cuevas%2F');
});

test('el botón de pantalla completa se llama empezando por lo que pone (accesibilidad, 20-dic)', () => {
  for (const activa of [false, true]) {
    const { texto, nombre } = rotulosAmpliar(activa);
    // Quien maneja la web con la voz dice lo que ve: «Ampliar», «Salir».
    assert.ok(nombre.startsWith(texto), `«${nombre}» empieza por «${texto}»`);
    assert.match(nombre, /pantalla completa/);
  }
  assert.equal(rotulosAmpliar(false).texto, 'Ampliar');
  assert.equal(rotulosAmpliar(true).texto, 'Salir');
});
