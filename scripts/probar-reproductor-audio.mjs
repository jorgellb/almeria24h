// Pruebas del reproductor de los audios de las noticias (src/components/ReproductorAudio.astro)
// sin navegador: el script en línea se ejecuta en un contexto aislado con
// elementos de mentira. Se mira que conviva con la radio (nunca dos a la vez) y
// que no se acumule al navegar con el ClientRouter, que vuelve a ejecutar los
// scripts en línea en cada página.
// Uso: node --test scripts/probar-reproductor-audio.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const fuente = readFileSync(new URL('../src/components/ReproductorAudio.astro', import.meta.url), 'utf8');
const script = fuente.match(/<script is:inline>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, 'el script en línea de ReproductorAudio.astro');

/** Un elemento de mentira: guarda sus escuchas y devuelve hijos de mentira. */
function elemento(extra = {}) {
  const escuchas = {};
  const hijos = new Map();
  return {
    dataset: {},
    style: { setProperty() {} },
    classList: { add() {} },
    parentNode: { insertBefore() {} },
    innerHTML: '',
    textContent: '',
    value: '',
    setAttribute() {},
    removeAttribute() {},
    addEventListener(tipo, fn) {
      (escuchas[tipo] ??= []).push(fn);
    },
    lanzar(tipo) {
      for (const fn of escuchas[tipo] ?? []) fn();
    },
    querySelector(selector) {
      if (!hijos.has(selector)) hijos.set(selector, elemento());
      return hijos.get(selector);
    },
    querySelectorAll: () => [],
    ...extra,
  };
}

/** Un audio de noticia pedido con permiso (crossorigin): suena y se pausa de mentira. */
function audio() {
  const a = elemento({
    paused: true,
    crossOrigin: 'anonymous',
    muted: false,
    volume: 1,
    networkState: 1,
    error: null,
    duration: Number.NaN,
    currentTime: 0,
    play() {
      a.paused = false;
      return Promise.resolve();
    },
    pause() {
      a.paused = true;
    },
  });
  return a;
}

/** Una página de noticia con un audio en el cuerpo, y la ventana de mentira alrededor. */
function pagina() {
  const oyentes = { document: {}, window: {} };
  const escuchar = (tabla) => (tipo, fn) => {
    (tabla[tipo] ??= []).push(fn);
  };
  const lanzados = [];
  const contextos = [];
  const cajas = [];
  const audios = [audio()];
  const cuerpo = elemento({
    querySelectorAll: (selector) => (selector === 'audio' ? audios : []),
  });

  class AudioContext {
    constructor() {
      this.state = 'suspended';
      this.cerrado = false;
      contextos.push(this);
    }
    resume() {
      return Promise.resolve();
    }
    close() {
      this.cerrado = true;
      return Promise.resolve();
    }
  }

  const contexto = vm.createContext({
    Event,
    CustomEvent,
    AudioContext,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame() {},
    // Con movimiento reducido no se pinta el espectro: no hace falta dibujar nada.
    matchMedia: () => ({ matches: true }),
    addEventListener: escuchar(oyentes.window),
    dispatchEvent: (evento) => {
      lanzados.push(evento.type);
      for (const fn of oyentes.window[evento.type] ?? []) fn(evento);
      return true;
    },
    document: {
      readyState: 'complete',
      addEventListener: escuchar(oyentes.document),
      getElementById: (id) => (id === 'cuerpo-lectura' ? cuerpo : null),
      querySelectorAll: (selector) => (selector.includes('#cuerpo-lectura') ? audios : []),
      createElement: () => {
        const caja = elemento();
        cajas.push(caja);
        return caja;
      },
    },
  });
  contexto.window = contexto;

  return {
    audios,
    contextos,
    lanzados,
    oyentes,
    ejecutar: () => vm.runInContext(script, contexto),
    avisarDocumento: (tipo) => {
      for (const fn of oyentes.document[tipo] ?? []) fn();
    },
    avisarVentana: (tipo) => contexto.dispatchEvent(new Event(tipo)),
    /** Pulsa el play de la caja que el reproductor puso junto al último audio vestido. */
    pulsarPlay: () => cajas.at(-1).querySelector('.repro-play').lanzar('click'),
  };
}

test('volver a ejecutarse en cada página no acumula escuchas', () => {
  const p = pagina();
  p.ejecutar();
  p.ejecutar();
  p.ejecutar();
  assert.equal(p.oyentes.document['astro:page-load']?.length, 1);
  assert.equal(p.oyentes.document['astro:before-swap']?.length, 1);
  assert.equal(p.oyentes.window['almanzora:radio-suena']?.length, 1);
});

test('al sonar un audio de la noticia se avisa para que calle la radio', () => {
  const p = pagina();
  p.ejecutar();
  const [a] = p.audios;
  assert.equal(a.dataset.vestido, '1', 'el audio se viste al cargar');
  p.pulsarPlay();
  a.lanzar('play');
  assert.ok(p.lanzados.includes('almanzora:audio-suena'));
});

test('cuando la radio empieza a sonar, el audio de la noticia se pausa', () => {
  const p = pagina();
  p.ejecutar();
  const [a] = p.audios;
  a.play();
  p.avisarVentana('almanzora:radio-suena');
  assert.equal(a.paused, true);
});

test('el contexto de audio se cierra al dejar la página, y la siguiente estrena uno', () => {
  const p = pagina();
  p.ejecutar();
  assert.equal(p.contextos.length, 0);
  // El contexto se crea al pulsar play: el navegador exige un gesto.
  p.pulsarPlay();
  assert.equal(p.contextos.length, 1);
  p.avisarDocumento('astro:before-swap');
  assert.equal(p.contextos[0].cerrado, true);
  // Página nueva con otro audio: el contexto cerrado ya no sirve, se abre otro.
  p.audios[0] = audio();
  p.avisarDocumento('astro:page-load');
  p.pulsarPlay();
  assert.equal(p.contextos.length, 2);
});
