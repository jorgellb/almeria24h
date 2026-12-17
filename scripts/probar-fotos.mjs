// Pruebas de las fotos reducidas (src/lib/fotos.ts y src/lib/fotosServidor.ts):
// qué direcciones se reducen, qué peticiones se aceptan y cómo se convierten.
// Uso: node --test scripts/probar-fotos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  ANCHOS_DE_FOTO,
  atributosDeFoto,
  fotoReducida,
  origenDeFoto,
  pedidoDeFoto,
  propsDeFoto,
  srcsetDeFoto,
} from '../src/lib/fotos.ts';
import { crearReductor, reducirFoto } from '../src/lib/fotosServidor.ts';

const CMS = 'https://cms.actualidadalmanzora.es/wp-content/uploads';

test('una foto del gestor se pide a la web al ancho que toca', () => {
  assert.equal(fotoReducida(`${CMS}/2026/12/palomares-1024x610.png`, 480), '/foto/480/2026/12/palomares-1024x610.png');
  // Lo que ya va codificado en la dirección se queda igual: la web lo pide así a cms.
  assert.equal(fotoReducida(`${CMS}/2026/10/Cami%C3%B3n%20rojo.jpg?ver=2`, 320), '/foto/320/2026/10/Cami%C3%B3n%20rojo.jpg');
});

test('lo que no es una foto del gestor se deja como está', () => {
  for (const url of [
    'https://www.turismolevantealmeriense.es/wp-content/uploads/2026/08/cartel.jpg', // otro sitio
    'https://cms.actualidadalmanzora.es/wp-content/plugins/x.png', // fuera de las subidas
    `${CMS}/2026/12/documento.pdf`, // no es una foto
    `${CMS}/2026/12/dibujo.svg`, // SVG: puede llevar código dentro
    '/img/respaldo.jpg', // de la propia web
    '',
    null,
    undefined,
  ]) {
    assert.equal(fotoReducida(url, 480), null, String(url));
    assert.equal(srcsetDeFoto(url), undefined, String(url));
  }
});

test('el srcset ofrece los anchos fijos, hasta el tope que se pida', () => {
  const url = `${CMS}/2026/12/a.jpg`;
  assert.equal(
    srcsetDeFoto(url, 640),
    '/foto/160/2026/12/a.jpg 160w, /foto/320/2026/12/a.jpg 320w, /foto/480/2026/12/a.jpg 480w, /foto/640/2026/12/a.jpg 640w'
  );
  assert.equal(srcsetDeFoto(url).split(', ').length, ANCHOS_DE_FOTO.filter((a) => a <= 1024).length);
});

test('los atributos salen listos para React y para Astro, y vacíos si la foto no es del gestor', () => {
  const url = `${CMS}/2026/12/a.jpg`;
  assert.deepEqual(propsDeFoto(url, '96px', 160), { srcSet: '/foto/160/2026/12/a.jpg 160w', sizes: '96px' });
  assert.deepEqual(atributosDeFoto(url, '96px', 160), { srcset: '/foto/160/2026/12/a.jpg 160w', sizes: '96px' });
  // Sin srcset tampoco va sizes: suelto no sirve de nada.
  assert.deepEqual(propsDeFoto('/img/respaldo.jpg', '96px'), {});
  assert.deepEqual(atributosDeFoto(null, '96px'), {});
});

test('la web solo acepta los anchos de la lista y rutas limpias dentro de las subidas', () => {
  assert.deepEqual(pedidoDeFoto('/foto/480/2026/12/a.png'), { ancho: 480, ruta: '2026/12/a.png' });
  assert.equal(origenDeFoto('2026/12/a.png'), `${CMS}/2026/12/a.png`);
  for (const pedido of [
    '/foto/481/2026/12/a.png', // ancho fuera de la lista: cada ancho nuevo sería otra conversión
    '/foto/480/../wp-config.php',
    '/foto/480/2026/%2e%2e/%2e%2e/wp-config.png',
    '/foto/480/2026/12/.oculta.png',
    '/foto/480/2026%2F12%2Fa.png',
    '/foto/480/2026/12/a.svg',
    '/foto/480/',
    '/foto/abc/2026/12/a.png',
    '/foto/480/2026//a.png',
  ]) {
    assert.equal(pedidoDeFoto(pedido), null, pedido);
  }
});

const pngDe = (ancho, alto) =>
  sharp({ create: { width: ancho, height: alto, channels: 3, background: '#b33' } }).png().toBuffer();

test('la foto sale en WebP al ancho pedido, sin agrandar nunca la original', async () => {
  const grande = await reducirFoto(await pngDe(2000, 1000), 480);
  const meta = await sharp(grande).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, 480);
  assert.equal(meta.height, 240);

  const pequena = await sharp(await reducirFoto(await pngDe(300, 200), 800)).metadata();
  assert.equal(pequena.width, 300);
});

test('un GIF animado sigue animado', async () => {
  // Dos fotogramas de distinto color: el codificador de GIF junta los que son iguales.
  const cuadro = (color) => sharp({ create: { width: 200, height: 100, channels: 4, background: color } }).png().toBuffer();
  const animado = await sharp([await cuadro('#36c'), await cuadro('#c63')], { join: { animated: true } })
    .gif()
    .toBuffer();
  assert.equal((await sharp(animado, { animated: true }).metadata()).pages, 2);
  const meta = await sharp(await reducirFoto(animado, 160), { animated: true }).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.pages, 2);
});

test('cada foto se trae y se convierte una sola vez, aunque la pidan a la vez', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  let traidas = 0;
  const original = await pngDe(1200, 800);
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    traer: async () => {
      traidas++;
      return original;
    },
  });
  const [a, b] = await Promise.all([reductor.foto(480, '2026/12/a.png'), reductor.foto(480, '2026/12/a.png')]);
  assert.ok(a && b);
  assert.equal(traidas, 1);
  // Y la siguiente vez sale del disco.
  const c = await reductor.foto(480, '2026/12/a.png');
  assert.equal(traidas, 1);
  assert.deepEqual(c, a);
  assert.equal(readdirSync(dir).length, 1);
});

test('si cms no la da o no es una imagen, no hay foto y nada queda guardado', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const sinFoto = crearReductor({ dir, topeMB: 50, traer: async () => null });
  assert.equal(await sinFoto.foto(480, '2026/12/no-existe.png'), null);
  const noImagen = crearReductor({ dir, topeMB: 50, traer: async () => new TextEncoder().encode('<html>') });
  assert.equal(await noImagen.foto(480, '2026/12/no-imagen.png'), null);
  assert.equal(readdirSync(dir).length, 0);
});

test('el disco no pasa del tope: se van las copias menos usadas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  // Ruido: una foto que no se comprime, para que cada copia pese de verdad.
  const ruido = await sharp(Buffer.from(Array.from({ length: 800 * 800 * 3 }, () => Math.floor(Math.random() * 256))), {
    raw: { width: 800, height: 800, channels: 3 },
  })
    .png()
    .toBuffer();
  const reductor = crearReductor({ dir, topeMB: 0.4, traer: async () => ruido });
  for (let i = 0; i < 8; i++) await reductor.foto(800, `2026/12/f${i}.png`);
  const quedan = readdirSync(dir);
  assert.ok(quedan.length < 8, `quedan ${quedan.length}`);
  // La última se queda siempre, aunque ella sola pase del tope: es la que se acaba de pedir.
  assert.ok(quedan.length >= 1);
});
