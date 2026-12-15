// Pruebas del permiso de los audios (src/lib/audiosConPermiso.ts).
// Node 24 quita los tipos al importar un .ts sin dependencias.
// Uso: node --test scripts/probar-audios.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audiosConPermiso } from '../src/lib/audiosConPermiso.ts';

const CMS = 'https://cms.actualidadalmanzora.es';
const marca = (html) => audiosConPermiso(html, [CMS]);

test('un audio de cms se pide con permiso, para que el reproductor pueda medirlo y se oiga', () => {
  assert.equal(marca(`<audio controls src="${CMS}/wp-content/uploads/2026/11/a.mp3"></audio>`),
    `<audio crossorigin="anonymous" controls src="${CMS}/wp-content/uploads/2026/11/a.mp3"></audio>`);
});

test('un audio de la propia web (dirección relativa) también', () => {
  assert.equal(marca('<audio controls preload="none" src="/podcast-download/8/a.mp3"></audio>'),
    '<audio crossorigin="anonymous" controls preload="none" src="/podcast-download/8/a.mp3"></audio>');
});

test('un audio con la dirección en <source> se mira por esa dirección', () => {
  const html = `<audio controls><source src="${CMS}/a.ogg" type="audio/ogg"></audio>`;
  assert.match(marca(html), /^<audio crossorigin="anonymous" controls>/);
});

test('los audios de otros sitios se quedan como estaban: sin permiso no cargarían', () => {
  for (const html of [
    '<audio controls src="https://www.ivoox.com/a.mp3"></audio>',
    `<audio controls src="${CMS}.otro.example/a.mp3"></audio>`,
    '<audio controls src="http://cms.actualidadalmanzora.es/a.mp3"></audio>',
    '<audio controls src="//www.ivoox.com/a.mp3"></audio>',
    '<audio controls></audio>',
  ]) assert.equal(marca(html), html);
});

test('no se duplica el atributo ni se tocan los vídeos', () => {
  const ya = `<audio crossorigin="use-credentials" src="${CMS}/a.mp3"></audio>`;
  assert.equal(marca(ya), ya);
  const video = `<video controls src="${CMS}/a.mp4"></video>`;
  assert.equal(marca(video), video);
});

test('cada audio se decide por el suyo', () => {
  const html = `<p>uno</p><audio src="${CMS}/a.mp3"></audio><p>dos</p><audio src="https://www.ivoox.com/b.mp3"></audio>`;
  assert.equal(marca(html), `<p>uno</p><audio crossorigin="anonymous" src="${CMS}/a.mp3"></audio><p>dos</p><audio src="https://www.ivoox.com/b.mp3"></audio>`);
});
