// Pruebas del recolector de estadísticas (src/components/Analitica.astro) sin
// navegador: el script en línea se ejecuta en un contexto aislado con un
// documento de mentira, y se mira qué manda.
// Aquí no se pulsa ni se dispara ningún anuncio: las vistas se anotan a mano en
// el contador, como lo haría el anuncio al entrar en pantalla.
// Uso: node --test scripts/probar-analitica.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { crearContador } from '../src/lib/anunciosVistos.ts';

const fuente = readFileSync(new URL('../src/components/Analitica.astro', import.meta.url), 'utf8');
const script = fuente.match(/<script is:inline>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, 'el script en línea de Analitica.astro');

/** Una pestaña de mentira con el contador de anuncios y lo enviado por sendBeacon. */
function pestana(ruta = '/') {
  const oyentes = { document: {}, window: {} };
  const escuchar = (tabla) => (tipo, fn) => {
    (tabla[tipo] ??= []).push(fn);
  };
  const enviados = [];
  const contador = crearContador();
  const contexto = vm.createContext({
    Blob,
    URLSearchParams,
    location: { pathname: ruta, search: '' },
    navigator: {
      language: 'es-ES',
      sendBeacon: (_url, cuerpo) => {
        enviados.push(cuerpo);
        return true;
      },
    },
    sessionStorage: { getItem: () => 'sesion-de-prueba', setItem() {} },
    document: {
      title: 'Portada',
      referrer: '',
      visibilityState: 'visible',
      documentElement: { scrollHeight: 2000 },
      querySelector: () => null,
      addEventListener: escuchar(oyentes.document),
    },
    innerWidth: 1300,
    innerHeight: 800,
    scrollY: 0,
    addEventListener: escuchar(oyentes.window),
    almanzoraAnuncios: contador,
  });
  contexto.window = contexto;
  vm.runInContext(script, contexto);

  return {
    contador,
    irA: (nueva) => {
      contexto.location.pathname = nueva;
    },
    avisar: (tipo) => {
      for (const fn of oyentes.document[tipo] ?? []) fn();
    },
    enviados: async () => Promise.all(enviados.map(async (b) => JSON.parse(await b.text()))),
  };
}

const A = { slot: 'centro-5', pieza: 'paaaaaa', empresa: 'Uno' };

test('lo que se ve mientras llega la página nueva se manda, con la ruta de la que se ve', async () => {
  const p = pestana('/');
  p.avisar('astro:before-preparation');
  // La página nueva todavía se está pidiendo y el anuncio de la vieja entra en pantalla.
  p.contador.vista(A);
  p.irA('/seccion/vera');
  p.avisar('astro:after-swap');
  p.avisar('astro:page-load');

  const anuncios = (await p.enviados()).filter((m) => m.t === 'anuncios');
  assert.equal(anuncios.length, 1);
  assert.equal(anuncios[0].r, '/');
  assert.deepEqual(anuncios[0].a, [{ slot: 'centro-5', pieza: 'paaaaaa', impresiones: 1, clics: 0, vistasEmpresa: 1 }]);
});

test('lo ya mandado al salir no se manda dos veces', async () => {
  const p = pestana('/');
  p.contador.vista(A);
  p.avisar('astro:before-preparation');
  p.irA('/seccion/vera');
  p.avisar('astro:after-swap');
  p.avisar('astro:page-load');

  const anuncios = (await p.enviados()).filter((m) => m.t === 'anuncios');
  assert.equal(anuncios.length, 1);
  assert.equal(anuncios[0].a[0].impresiones, 1);
});

test('la página nueva empieza de cero: la misma imagen vuelve a contar allí', async () => {
  const p = pestana('/');
  p.contador.vista(A);
  p.avisar('astro:before-preparation');
  p.irA('/seccion/vera');
  p.avisar('astro:after-swap');
  p.avisar('astro:page-load');
  p.contador.vista(A);
  p.avisar('astro:before-preparation');

  const anuncios = (await p.enviados()).filter((m) => m.t === 'anuncios');
  assert.deepEqual(anuncios.map((m) => m.r), ['/', '/seccion/vera']);
});
