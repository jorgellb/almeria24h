// El informativo del día dentro de cada noticia (16-dic, Jorge: «hay que
// ponerlo más discreto y mejor diseñado»). La tira enseña la duración desde
// el principio, sin bajar el audio, con la que guarda WordPress.
// Uso: node --test scripts/probar-informativo.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segundosDeDuracion, relojDe, rotuloDelEpisodio, duracionLegible } from '../src/lib/informativoDelDia.ts';

test('la duración de WordPress pasa a segundos', () => {
  assert.equal(segundosDeDuracion('1:29:09'), 5349);
  assert.equal(segundosDeDuracion('6:42'), 402);
  assert.equal(segundosDeDuracion(' 12:05 '), 725);
});

test('una duración vacía o rara no inventa nada', () => {
  assert.equal(segundosDeDuracion(''), null);
  assert.equal(segundosDeDuracion(undefined), null);
  assert.equal(segundosDeDuracion('una hora'), null);
  assert.equal(segundosDeDuracion('0:00'), null);
  assert.equal(segundosDeDuracion('1:75'), null);
});

test('el reloj escribe minutos y, si hace falta, horas', () => {
  assert.equal(relojDe(402), '6:42');
  assert.equal(relojDe(5349), '1:29:09');
  assert.equal(relojDe(59.6), '0:59');
  assert.equal(relojDe(Number.NaN), '0:00');
});

test('el rótulo dice qué es el episodio', () => {
  assert.equal(rotuloDelEpisodio('Informativo 15/12/2026'), 'Informativo del día');
  assert.equal(rotuloDelEpisodio('AGENDA CULTURAL 12/12/2026'), 'Agenda cultural');
  assert.equal(rotuloDelEpisodio('Entrevista en el estudio'), 'Podcast del día');
});

test('antes de sonar, la duración se dice en palabras cortas', () => {
  assert.equal(duracionLegible(5349), '1 h 29 min');
  assert.equal(duracionLegible(3600), '1 h');
  assert.equal(duracionLegible(402), '7 min');
  assert.equal(duracionLegible(20), '1 min');
});
