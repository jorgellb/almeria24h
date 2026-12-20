// Los ficheros de la biblioteca de cms que la web sirve como suyos (src/lib/subidas.ts):
// los PDF de los libros por /pdf/ y, desde el 20-dic, los audios del texto de las noticias
// por /audio/. Los audios iban directos a cms: con el bloqueo de LaLiga a las IP de
// Cloudflare, la web se sirve sin él y abre, pero cms sigue detrás y sus audios no sonaban.
// Uso: node --test scripts/probar-subidas.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rutaPropia, subidaDe } from '../src/lib/subidas.ts';
import { audiosDeLaWeb } from '../src/lib/audiosDeLaWeb.ts';

const CMS = 'https://cms.actualidadalmanzora.es';
const SUBIDAS = `${CMS}/wp-content/uploads`;

test('un audio de la biblioteca de cms tiene dirección propia en /audio/', () => {
  assert.equal(rutaPropia(`${SUBIDAS}/2026/12/WhatsApp-Audio-2026-12-16-at-11.55.26.mp3`, CMS, 'audio'), '/audio/2026/12/WhatsApp-Audio-2026-12-16-at-11.55.26.mp3');
  assert.equal(rutaPropia(`${SUBIDAS}/2026/12/corte-1.ogg`, CMS + '/', 'audio'), '/audio/2026/12/corte-1.ogg');
  for (const ext of ['m4a', 'oga', 'opus', 'wav', 'aac', 'MP3']) {
    assert.equal(rutaPropia(`${SUBIDAS}/2026/12/a.${ext}`, CMS, 'audio'), `/audio/2026/12/a.${ext}`, ext);
  }
  assert.equal(rutaPropia(`${SUBIDAS}/2026/12/Declaración_ñ.mp3`, CMS, 'audio'), '/audio/2026/12/Declaraci%C3%B3n_%C3%B1.mp3');
});

test('lo que no es un audio de la biblioteca de cms no tiene dirección propia', () => {
  for (const url of [
    'https://otro.example/wp-content/uploads/2026/12/a.mp3',
    `${CMS}.otro.example/wp-content/uploads/2026/12/a.mp3`,
    'http://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/a.mp3',
    `${SUBIDAS}/2026/12/../../../wp-config.mp3`,
    `${SUBIDAS}/2026/12/sub/a.mp3`,
    `${CMS}/wp-content/plugins/x/a.mp3`,
    `${SUBIDAS}/2026/12/.mp3`,
    `${SUBIDAS}/2026/12/a.mp3?descarga=1`,
    `${SUBIDAS}/2026/12/a.pdf`,
    `${SUBIDAS}/2026/12/a.php`,
    `${SUBIDAS}/2026/12/a.mp4`,
    '/wp-content/uploads/2026/12/a.mp3',
    'no es una dirección',
  ]) assert.equal(rutaPropia(url, CMS, 'audio'), null, url);
});

test('los PDF siguen igual: /pdf/ y solo PDF', () => {
  assert.equal(rutaPropia(`${SUBIDAS}/2026/11/fiestascuevas2026.pdf`, CMS, 'pdf'), '/pdf/2026/11/fiestascuevas2026.pdf');
  assert.equal(rutaPropia(`${SUBIDAS}/2026/11/a.mp3`, CMS, 'pdf'), null);
});

test('la dirección propia se traduce al fichero de cms solo si es de su clase', () => {
  assert.equal(subidaDe('2026/12/a.mp3', 'audio'), 'wp-content/uploads/2026/12/a.mp3');
  assert.equal(subidaDe('2026/12/Declaraci%C3%B3n.ogg', 'audio'), 'wp-content/uploads/2026/12/Declaraci%C3%B3n.ogg');
  assert.equal(subidaDe('2026/12/Declaración.ogg', 'audio'), 'wp-content/uploads/2026/12/Declaraci%C3%B3n.ogg');
  for (const ruta of ['2026/12/a.pdf', '2026/12/a.php', '2026/12/../a.mp3', '2026/12/sub/a.mp3', '2026/12/%2e%2e%2fa.mp3', '', undefined, '2026/12/a.mp3/x']) {
    assert.equal(subidaDe(ruta, 'audio'), null, String(ruta));
  }
  assert.equal(subidaDe('2026/11/libro.pdf', 'pdf'), 'wp-content/uploads/2026/11/libro.pdf');
});

test('en el texto de la noticia, los audios de cms pasan a la dirección propia', () => {
  assert.equal(audiosDeLaWeb(`<audio controls src="${SUBIDAS}/2026/12/a.mp3"></audio>`, CMS), '<audio controls src="/audio/2026/12/a.mp3"></audio>');
  assert.equal(
    audiosDeLaWeb(`<audio controls><source src="${SUBIDAS}/2026/12/a.ogg" type="audio/ogg"></audio>`, CMS),
    '<audio controls><source src="/audio/2026/12/a.ogg" type="audio/ogg"></audio>',
  );
  // Con &amp; escapado tal y como sale del saneado, y con la dirección en cualquier posición.
  assert.equal(audiosDeLaWeb(`<audio src="${SUBIDAS}/2026/12/a.mp3" preload="none" controls></audio>`, CMS), '<audio src="/audio/2026/12/a.mp3" preload="none" controls></audio>');
});

test('en el texto, lo demás se queda como estaba', () => {
  for (const html of [
    '<audio controls src="https://www.ivoox.com/a.mp3"></audio>',
    `<audio controls src="${SUBIDAS}/2026/12/a.mp3?x=1"></audio>`,
    `<video controls src="${SUBIDAS}/2026/12/a.mp4"></video>`,
    `<p><a href="${SUBIDAS}/2026/12/a.mp3">Descargar</a></p>`,
    `<img src="${SUBIDAS}/2026/12/a.jpg" alt="">`,
    '<audio controls src="/podcast-download/8/a.mp3"></audio>',
  ]) assert.equal(audiosDeLaWeb(html, CMS), html, html);
});
