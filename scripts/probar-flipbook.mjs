// Pruebas del libro de las ferias (flipbook): src/lib/flipbook/.
// Node 26 quita los tipos al importar un .ts.
// Uso: node --test scripts/probar-flipbook.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { librosConPdf, rutaDePdf, subidaDePdf, tieneLibro } from '../src/lib/flipbook/libros.ts';
import { enlacesCompartir, paginasCercanas, rotulosAmpliar, ultimaPosicion } from '../src/lib/flipbook/logica.ts';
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

test('se preparan la página visible y las de alrededor', () => {
  // En el móvil se ve una página; en el ordenador, dos.
  assert.deepEqual(paginasCercanas(0, 24, true, 3), [0, 1, 2, 3]);
  assert.deepEqual(paginasCercanas(10, 24, false, 2), [8, 9, 10, 11, 12, 13]);
  assert.deepEqual(paginasCercanas(22, 24, false, 3), [19, 20, 21, 22, 23]);
  assert.deepEqual(paginasCercanas(0, 1, false, 3), [0]);
  assert.deepEqual(paginasCercanas(0, 0, true, 3), []);
});

test('la flecha de avanzar se apaga en la última página o pareja', () => {
  assert.equal(ultimaPosicion(24, true), 23);
  assert.equal(ultimaPosicion(24, false), 22);
  assert.equal(ultimaPosicion(5, false), 4);
  assert.equal(ultimaPosicion(1, false), 0);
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
