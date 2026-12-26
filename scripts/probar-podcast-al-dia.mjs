// El archivo del podcast al día (18-dic, Jorge: «al modificar el nombre de un
// podcast no se cambia en la web»). La web guardaba la lista entera 5 minutos
// en memoria: un título corregido, o el informativo recién subido (y su audio),
// no aparecían hasta que caducaba. Ahora pregunta cada poco por un sello barato
// —cuántos hay y cuál se tocó el último— y solo relee la lista si ha cambiado.
// Uso: node --test scripts/probar-podcast-al-dia.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conSello } from '../src/lib/wordpress/conSello.ts';

/** Un gestor de mentira: un sello y una lista que la prueba cambia a mano. */
function gestorDePrueba() {
  const g = {
    sello: '697|24142|2026-12-18T19:34:27',
    lista: ['Agenda Cultural'],
    sellosPedidos: 0,
    listasPedidas: 0,
    selloRoto: false,
    listaRota: false,
    ahora: 0,
  };
  g.leerSello = async () => {
    g.sellosPedidos += 1;
    if (g.selloRoto) throw new Error('gestor caído');
    return g.sello;
  };
  g.cargar = async () => {
    g.listasPedidas += 1;
    if (g.listaRota) throw new Error('gestor caído');
    return [...g.lista];
  };
  g.reloj = () => g.ahora;
  return g;
}

test('un título corregido se ve en cuanto toca mirar el sello', async () => {
  const g = gestorDePrueba();
  const episodios = conSello(g.leerSello, g.cargar, { segundos: 30, reloj: g.reloj });
  assert.deepEqual(await episodios(), ['Agenda Cultural']);

  // La redacción corrige el título: cambia la fecha de modificación.
  g.lista = ['Agenda Cultural 18/12/2026'];
  g.sello = '697|24142|2026-12-18T19:40:00';
  g.ahora = 31_000;
  assert.deepEqual(await episodios(), ['Agenda Cultural 18/12/2026']);
});

test('un episodio nuevo cuenta aunque el último tocado sea otro', async () => {
  const g = gestorDePrueba();
  const episodios = conSello(g.leerSello, g.cargar, { segundos: 30, reloj: g.reloj });
  await episodios();
  g.lista = ['Informativo 18/12/2026', 'Agenda Cultural'];
  g.sello = '698|24144|2026-12-18T19:34:03';
  g.ahora = 30_000;
  assert.deepEqual(await episodios(), ['Informativo 18/12/2026', 'Agenda Cultural']);
});

test('si nada cambia, la lista entera no se vuelve a pedir', async () => {
  const g = gestorDePrueba();
  const episodios = conSello(g.leerSello, g.cargar, { segundos: 30, reloj: g.reloj });
  for (let t = 0; t <= 600_000; t += 10_000) {
    g.ahora = t;
    await episodios();
  }
  assert.equal(g.listasPedidas, 1);
  // Un sello cada 30 s: 600 s → 21 lecturas (en 0, 30, 60… 600).
  assert.equal(g.sellosPedidos, 21);
});

test('los lectores a la vez comparten una sola lectura', async () => {
  const g = gestorDePrueba();
  const episodios = conSello(g.leerSello, g.cargar, { segundos: 30, reloj: g.reloj });
  await Promise.all(Array.from({ length: 20 }, () => episodios()));
  assert.equal(g.sellosPedidos, 1);
  assert.equal(g.listasPedidas, 1);
});

test('sin sello (gestor caído) se sirve la lista que ya había', async () => {
  const g = gestorDePrueba();
  const episodios = conSello(g.leerSello, g.cargar, { segundos: 30, reloj: g.reloj });
  await episodios();
  g.selloRoto = true;
  g.ahora = 40_000;
  assert.deepEqual(await episodios(), ['Agenda Cultural']);
  assert.equal(g.listasPedidas, 1);
});

test('si falla la relectura, se sigue con la anterior y se reintenta luego', async () => {
  const g = gestorDePrueba();
  const episodios = conSello(g.leerSello, g.cargar, { segundos: 30, reloj: g.reloj });
  await episodios();

  g.sello = 'otro';
  g.listaRota = true;
  g.ahora = 30_000;
  assert.deepEqual(await episodios(), ['Agenda Cultural']);

  g.listaRota = false;
  g.lista = ['Agenda Cultural 18/12/2026'];
  g.ahora = 60_000;
  assert.deepEqual(await episodios(), ['Agenda Cultural 18/12/2026']);
});

test('sin nada guardado y con el gestor caído, el error llega a quien pregunta', async () => {
  const g = gestorDePrueba();
  g.selloRoto = true;
  g.listaRota = true;
  const episodios = conSello(g.leerSello, g.cargar, { segundos: 30, reloj: g.reloj });
  await assert.rejects(episodios(), /gestor caído/);
});

/** Una promesa que se resuelve cuando la prueba quiere: el gestor colgado. */
function colgada() {
  let soltar;
  const promesa = new Promise((r) => (soltar = r));
  return { promesa, soltar };
}
const enMenosDe = (ms, promesa) => Promise.race([promesa, new Promise((_, mal) => setTimeout(() => mal(new Error(`más de ${ms} ms`)), ms))]);

test('con el gestor colgado se sirve la lista guardada enseguida, y al volver se pone al día (26-dic)', async () => {
  const g = gestorDePrueba();
  const espera = colgada();
  let colgado = false;
  const episodios = conSello(() => (colgado ? espera.promesa : g.leerSello()), g.cargar, { segundos: 30, reloj: g.reloj, esperaMs: 30 });
  await episodios();
  colgado = true;
  g.ahora = 40_000;
  assert.deepEqual(await enMenosDe(300, episodios()), ['Agenda Cultural']);
  // Los que llegan detrás ya no esperan nada.
  const antes = performance.now();
  await episodios();
  assert.ok(performance.now() - antes < 20);
  // El sello llega tarde y dice que ha cambiado: la visita siguiente ya lo ve.
  g.lista = ['Informativo 26/12/2026'];
  espera.soltar('otro');
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(await episodios(), ['Informativo 26/12/2026']);
});

test('si lo lento es releer la lista, también se sirve la anterior mientras llega (26-dic)', async () => {
  const g = gestorDePrueba();
  const espera = colgada();
  let colgado = false;
  const episodios = conSello(g.leerSello, () => (colgado ? espera.promesa : g.cargar()), { segundos: 30, reloj: g.reloj, esperaMs: 30 });
  await episodios();
  colgado = true;
  g.sello = 'otro';
  g.ahora = 40_000;
  assert.deepEqual(await enMenosDe(300, episodios()), ['Agenda Cultural']);
  assert.deepEqual(await enMenosDe(300, episodios()), ['Agenda Cultural']);
  espera.soltar(['Informativo 26/12/2026']);
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(await episodios(), ['Informativo 26/12/2026']);
});
