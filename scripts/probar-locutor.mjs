// La lectura en voz alta en iPhone y iPad (23-dic): frases que no avisan de que han
// terminado, cancelar y hablar seguido, pausar, volver de otra aplicación y elegir voz.
// Con una síntesis de mentira que falla como falla la de Safari, y un reloj de mentira.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const salida = new URL('../node_modules/.cache/probar-locutor/locutor.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/lib/locutor.ts', import.meta.url).pathname],
  outfile: salida.pathname, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent',
});
const { crearLocutor, elegirVoz } = await import(`${salida.href}?${Date.now()}`);

/*
  Reloj propio: el de node:test pierde temporizadores cuando un intervalo se cancela
  a sí mismo dentro de su función, que es justo lo que hace el vigilante.
*/
const deVerdad = { setTimeout, clearTimeout, setInterval, clearInterval };
const reloj = {
  ahora: 0, cola: new Map(), ultimo: 0,
  poner(fn, ms = 0, cada) { this.cola.set(++this.ultimo, { fn, a: this.ahora + ms, cada }); return this.ultimo; },
  tick(ms) {
    const hasta = this.ahora + ms;
    for (;;) {
      const [id, t] = [...this.cola].filter(([, x]) => x.a <= hasta).sort((x, y) => x[1].a - y[1].a)[0] ?? [];
      if (!t) break;
      this.ahora = t.a;
      if (t.cada) t.a += t.cada;
      else this.cola.delete(id);
      t.fn();
    }
    this.ahora = hasta;
  },
};

/** La síntesis de mentira: `fin()` acaba la frase; lo demás se estropea a mano. */
class Sintesis {
  speaking = false;
  pending = false;
  paused = false;
  dichas = [];
  cancelaciones = 0;
  muda = false; // speak() no hace nada: ni suena ni avisa
  actual = null;
  speak(u) {
    this.dichas.push(u.texto);
    this.idioma = u.lang;
    if (this.muda) return;
    this.actual = u;
    this.speaking = true;
    u.emitir('start');
  }
  cancel() {
    this.cancelaciones += 1;
    this.speaking = false;
    const u = this.actual;
    this.actual = null;
    // Como en los navegadores de verdad: el aviso de lo cancelado llega tarde.
    if (u) setTimeout(() => u.emitir('end'), 5);
  }
  resume() {}
  pause() { throw new Error('pausar de verdad no es de fiar en el móvil: no se usa'); }
  getVoices() { return []; }
  fin() {
    const u = this.actual;
    this.speaking = false;
    this.actual = null;
    u.emitir('end');
  }
  /** La frase acaba y el navegador no lo dice. */
  finCallado() {
    this.speaking = false;
    this.actual = null;
  }
}
const locucion = (texto) => {
  const oyentes = {};
  return {
    texto,
    addEventListener: (tipo, fn) => (oyentes[tipo] ??= []).push(fn),
    emitir: (tipo, datos = {}) => (oyentes[tipo] ?? []).forEach((fn) => fn(datos)),
  };
};

let sintesis;
let oculta;
let ultimo;
const nuevo = () => crearLocutor({ sintesis: () => sintesis, locucion, oculta: () => oculta, alCambiar: (e) => (ultimo = e) });
const FRASES = ['Titular.', 'Primera frase.', 'Segunda frase.'].map((texto) => ({ texto }));

beforeEach(() => {
  reloj.cola.clear();
  globalThis.setTimeout = (fn, ms) => reloj.poner(fn, ms);
  globalThis.setInterval = (fn, ms) => reloj.poner(fn, ms, ms);
  globalThis.clearTimeout = globalThis.clearInterval = (id) => reloj.cola.delete(id);
  sintesis = new Sintesis();
  oculta = false;
  ultimo = null;
});
afterEach(() => Object.assign(globalThis, deVerdad));

test('habla en el mismo toque: Safari no deja si se espera', () => {
  nuevo().hablar(FRASES, 'es');
  assert.deepEqual(sintesis.dichas, ['Titular.']);
  assert.equal(sintesis.cancelaciones, 0, 'cancelar sin nada sonando atasca la cola en iOS');
  assert.equal(ultimo.estado, 'leyendo');
});

test('encadena las frases y al acabar vuelve a parado', () => {
  nuevo().hablar(FRASES, 'es');
  sintesis.fin();
  assert.equal(ultimo.actual, 2);
  sintesis.fin();
  sintesis.fin();
  assert.deepEqual(sintesis.dichas, FRASES.map((f) => f.texto));
  assert.equal(ultimo.estado, 'parado');
  assert.equal(ultimo.fallo, false);
});

test('si el navegador no avisa de que acabó una frase, sigue con la siguiente', () => {
  nuevo().hablar(FRASES, 'es');
  sintesis.finCallado();
  reloj.tick(3000);
  assert.deepEqual(sintesis.dichas, ['Titular.', 'Primera frase.']);
});

test('si se queda «hablando» para siempre sin sonar, no se queda ahí', () => {
  nuevo().hablar(FRASES, 'es');
  reloj.tick(60_000);
  assert.ok(sintesis.dichas.includes('Primera frase.'));
});

test('empezar otra lectura con una en marcha: solo suena la nueva, y sin saltarse frases', () => {
  const locutor = nuevo();
  locutor.hablar(FRASES, 'es');
  locutor.hablar([{ texto: 'Otra.' }, { texto: 'Y otra.' }], 'es');
  reloj.tick(400);
  assert.deepEqual(sintesis.dichas, ['Titular.', 'Otra.']);
  assert.equal(ultimo.actual, 1);
});

test('dos botones de escuchar en la página: al pulsar uno, el otro se para', () => {
  let delPrimero;
  const primero = crearLocutor({ sintesis: () => sintesis, locucion, oculta: () => false, alCambiar: (e) => (delPrimero = e) });
  primero.hablar(FRASES, 'es');
  nuevo().hablar([{ texto: 'Otra.' }], 'es');
  reloj.tick(400);
  assert.equal(delPrimero.estado, 'parado');
  assert.deepEqual(sintesis.dichas, ['Titular.', 'Otra.']);
});

test('pausar calla y seguir repite la frase donde iba', () => {
  const locutor = nuevo();
  locutor.hablar(FRASES, 'es');
  sintesis.fin();
  locutor.alternarPausa();
  assert.equal(ultimo.estado, 'pausado');
  reloj.tick(10_000);
  assert.equal(sintesis.dichas.length, 2, 'en pausa no avanza');
  locutor.alternarPausa();
  reloj.tick(400);
  assert.deepEqual(sintesis.dichas, ['Titular.', 'Primera frase.', 'Primera frase.']);
  assert.equal(ultimo.estado, 'leyendo');
});

test('con la pantalla bloqueada no corre la noticia en silencio, y al volver repite la frase', () => {
  const locutor = nuevo();
  locutor.hablar(FRASES, 'es');
  oculta = true;
  sintesis.finCallado();
  reloj.tick(30_000);
  assert.equal(sintesis.dichas.length, 1);
  oculta = false;
  locutor.alVolver();
  reloj.tick(600);
  assert.deepEqual(sintesis.dichas, ['Titular.', 'Titular.']);
});

test('si no suena nada, lo dice en vez de quedarse en «Pausar»', () => {
  sintesis.muda = true;
  nuevo().hablar(FRASES, 'es');
  reloj.tick(5000);
  assert.equal(ultimo.estado, 'parado');
  assert.equal(ultimo.fallo, true);
});

test('si todas las frases dan error, para y lo dice', () => {
  sintesis.speak = function (u) { this.dichas.push(u.texto); u.emitir('error', { error: 'synthesis-failed' }); };
  nuevo().hablar(Array.from({ length: 20 }, (_, i) => ({ texto: `Frase ${i}.` })), 'es');
  reloj.tick(5000);
  assert.ok(sintesis.dichas.length <= 3, `recorrió ${sintesis.dichas.length} frases en silencio`);
  assert.equal(ultimo.fallo, true);
});

test('una traducción se lee en su idioma aunque no haya voz propia', () => {
  nuevo().hablar([{ texto: 'Guten Tag.' }], 'de');
  assert.equal(sintesis.idioma, 'de-DE');
});

const voz = (name, voiceURI, lang = 'es-ES') => ({ name, voiceURI, lang, localService: true });

test('en iPhone no elige las voces de robot: antes ninguna, y que el sistema ponga la suya', () => {
  const robots = [voz('Eddy', 'com.apple.eloquence.es-ES.Eddy'), voz('Flo', 'com.apple.eloquence.es-ES.Flo')];
  assert.equal(elegirVoz(robots, 'es'), null);
  const monica = voz('Mónica', 'com.apple.voice.compact.es-ES.Monica');
  assert.equal(elegirVoz([...robots, monica], 'es'), monica);
  const buena = voz('Mónica', 'com.apple.voice.enhanced.es-ES.Monica');
  assert.equal(elegirVoz([monica, ...robots, buena], 'es'), buena);
  // Con el nombre largo de macOS, sin dirección que lo delate.
  assert.equal(elegirVoz([voz('Eddy (Español (España))', 'Eddy (Español (España))'), monica], 'es'), monica);
});

test('entre varias, la de España antes que la de México, venga con guion o con raya baja', () => {
  const mexico = voz('Paulina', 'com.apple.voice.compact.es-MX.Paulina', 'es-MX');
  const espana = voz('Voz', 'voz', 'es_ES');
  assert.equal(elegirVoz([mexico, espana], 'es'), espana);
});
