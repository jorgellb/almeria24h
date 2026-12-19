// Pruebas de la maqueta de la radio de la portada (src/lib/radio/maqueta.ts y lo que
// genera scripts/dibujar-maqueta.mjs).
// Uso: node --test scripts/probar-radio-maqueta.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  ALCANCE,
  EMISOR,
  ESCENA,
  celosia,
  cupula,
  debeAnimar,
  encuadre,
  ondasEn,
  proyectar,
  torre,
} from '../src/lib/radio/maqueta.ts';
import { MAQUETA } from '../src/data/maqueta.ts';
import { MUNICIPIOS_LEVANTE } from '../src/data/levante.ts';

const redondo = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

test('la maqueta se mira desde el sur: lo del norte sale más arriba, lo lejano más pequeño y la altura levanta', () => {
  const [, yNorte] = proyectar(EMISOR.x, 300, 0);
  const [, ySur] = proyectar(EMISOR.x, 900, 0);
  assert.ok(yNorte < ySur, 'el norte, arriba');
  const ancho = (y) => proyectar(600, y, 0)[0] - proyectar(500, y, 0)[0];
  assert.ok(ancho(300) < ancho(900), 'perspectiva: lo del fondo, más estrecho');
  const [x0, y0] = proyectar(EMISOR.x, EMISOR.y, 0);
  const [x1, y1] = proyectar(EMISOR.x, EMISOR.y, 50);
  assert.equal(x1, x0);
  assert.ok(y1 < y0, 'la altura sube en la pantalla');
});

test('el emisor, de momento, es el punto de Vera en el mapa', () => {
  const vera = MUNICIPIOS_LEVANTE.find((m) => m.nombre === 'Vera');
  assert.deepEqual([EMISOR.x, EMISOR.y], [vera.cx, vera.cy]);
});

test('la escena cubre la tarjeta como object-fit: cover, centrada', () => {
  const r = (e) => ({ escala: redondo(e.escala), dx: redondo(e.dx), dy: redondo(e.dy) });
  // Escritorio de 1.280 a 1.600: la tarjeta es más alta que ancha y se recortan los lados.
  assert.deepEqual(r(encuadre(274, 330)), { escala: 0.33, dx: -28, dy: 0 });
  // A 1.920 es más ancha que alta y se recortan arriba y abajo.
  assert.deepEqual(r(encuadre(384, 330)), { escala: 0.384, dx: 0, dy: -27 });
  assert.deepEqual(r(encuadre(500, 500)), { escala: 0.5, dx: 0, dy: 0 });
});

test('dos ondas a medio ciclo, que nacen en la torre y se apagan sin saltos', () => {
  const [a, b] = ondasEn(0.25);
  assert.equal(a.radio, ALCANCE * 0.25);
  assert.equal(b.radio, ALCANCE * 0.75);
  assert.deepEqual(ondasEn(0), ondasEn(1), 'el ciclo se repite sin salto');
  const vida = (f) => ondasEn(f)[0].vida;
  assert.equal(vida(0), 0, 'nace apagada');
  assert.ok(vida(0.1) > 0.5, 'enseguida se ve');
  assert.ok(vida(0.999) < 0.01, 'se apaga al llegar al alcance');
  for (let f = 0; f < 1; f += 0.01) for (const o of ondasEn(f)) assert.ok(o.vida >= 0 && o.vida <= 1);
});

test('la cúpula: seis paralelos y doce meridianos, el ecuador apoyado en el suelo alrededor del emisor', () => {
  const { paralelos, meridianos } = cupula(200, 10);
  assert.equal(paralelos.length, 6);
  assert.equal(meridianos.length, 12);
  assert.deepEqual(paralelos[0][0], proyectar(EMISOR.x + 200, EMISOR.y, 10), 'el ecuador, en el suelo');
  assert.deepEqual(paralelos[0].at(-1).map((n) => redondo(n)), paralelos[0][0].map((n) => redondo(n)), 'cerrado');
  assert.deepEqual(meridianos[0][0], paralelos[0][0], 'los meridianos salen del suelo');
  const todos = [...paralelos, ...meridianos].flat(2);
  assert.ok(todos.every(Number.isFinite));
});

test('la torre se levanta sobre el emisor y la punta cae en la parte de la tarjeta que se ve', () => {
  const { base, punta } = torre(MAQUETA.zEmisor);
  assert.deepEqual(base, proyectar(EMISOR.x, EMISOR.y, MAQUETA.zEmisor));
  assert.equal(punta[0], base[0]);
  assert.ok(punta[1] < base[1] - 100, 'alta');
  /*
    En la tarjeta de 274×330 la cabecera tapa unos 45 px y el pie unos 110: queda
    libre la franja [136, 667] de la escena. La torre entera tiene que caber ahí.
  */
  assert.ok(punta[1] > 150, `la punta (${punta[1]}) no se mete en la cabecera`);
  assert.ok(base[1] < 640, `la base (${base[1]}) no se mete en el pie`);
});

test('la celosía: dos patas que se juntan arriba, el mástil y travesaños entre las patas', () => {
  const tramos = celosia([500, 500], 100, 10);
  assert.equal(tramos.length, 2 + 1 + 8 * 3);
  for (const [x1, y1, x2, y2] of tramos) {
    for (const x of [x1, x2]) assert.ok(x >= 490 && x <= 510, `x ${x} dentro de la base`);
    for (const y of [y1, y2]) assert.ok(y >= 380 && y <= 500, `y ${y} entre la base y la punta del mástil`);
  }
});

test('solo se anima si se ve, con la pestaña delante y sin pedir menos movimiento', () => {
  const si = { visible: true, oculta: false, menosMovimiento: false };
  assert.equal(debeAnimar(si), true);
  assert.equal(debeAnimar({ ...si, visible: false }), false);
  assert.equal(debeAnimar({ ...si, oculta: true }), false);
  assert.equal(debeAnimar({ ...si, menosMovimiento: true }), false);
});

test('la imagen de la maqueta está, mide lo que la escena, pesa poco y su versión cambia con ella', async () => {
  const [ruta, version] = MAQUETA.imagen.split('?v=');
  const fichero = fileURLToPath(new URL(`../public${ruta}`, import.meta.url));
  const meta = await sharp(fichero).metadata();
  assert.equal(meta.format, 'webp');
  assert.deepEqual([meta.width, meta.height], [ESCENA.ancho, ESCENA.alto]);
  assert.ok(statSync(fichero).size < 150_000, `${statSync(fichero).size} bytes`);
  assert.equal(version, createHash('sha256').update(readFileSync(fichero)).digest('hex').slice(0, 8));
});

test('la máscara de la tierra: la mitad de la escena, sólo transparencia, tierra opaca y mar transparente', async () => {
  const [ruta, version] = MAQUETA.mascara.split('?v=');
  const fichero = fileURLToPath(new URL(`../public${ruta}`, import.meta.url));
  const { data, info } = await sharp(fichero).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [ESCENA.ancho / 2, ESCENA.alto / 2]);
  assert.ok(statSync(fichero).size < 40_000, `${statSync(fichero).size} bytes`);
  assert.equal(version, createHash('sha256').update(readFileSync(fichero)).digest('hex').slice(0, 8));
  const alfa = (x, y) => data[(Math.round(y / 2) * info.width + Math.round(x / 2)) * 4 + 3];
  const [ex, ey] = proyectar(EMISOR.x, EMISOR.y, MAQUETA.zEmisor);
  assert.ok(alfa(ex, ey + 4) > 200, 'al pie de la torre hay tierra de la comarca');
  assert.equal(alfa(980, 900), 0, 'abajo a la derecha, el mar');
  assert.equal(alfa(500, 20), 0, 'arriba del todo, el fondo');
});
