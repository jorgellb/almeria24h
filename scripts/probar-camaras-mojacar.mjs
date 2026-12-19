// Las cámaras de Mojácar en la carta del tiempo (src/data/camarasMojacar.ts):
// cuáles son, de dónde sale su imagen, dónde caen y dónde va su tarjeta.
// Uso: node --test scripts/probar-camaras-mojacar.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Compilado en memoria con esbuild, como el resto: src/ importa sin extensión.
const salida = new URL('../node_modules/.cache/probar-camaras-mojacar/camaras.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/data/camarasMojacar.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const {
  ALTO_IMAGEN,
  ANCHO_TARJETA,
  CAMARAS_MOJACAR,
  chincheta,
  imagenSkyline,
  PAGINA_CAMARAS_MOJACAR,
  rectanguloDeTarjeta,
  RECORTE_MOVIL,
  rutaDeCamara,
  VISTA,
} = await import(salida.href);

const dentroDe = ([x, y], r, margen = 0) => x >= r.x + margen && x <= r.x + r.ancho - margen && y >= r.y + margen && y <= r.y + r.alto - margen;
const vista = { x: 0, y: 0, ancho: VISTA.ancho, alto: VISTA.alto };

test('son las dos cámaras que enlaza el Ayuntamiento, con el nombre de su página', () => {
  assert.equal(PAGINA_CAMARAS_MOJACAR, 'https://www.mojacar.es/informacion/webcam/');
  assert.deepEqual(
    CAMARAS_MOJACAR.map((c) => [c.id, c.nombre, c.zona]),
    [
      ['plaza-nueva', 'Mirador de la Plaza Nueva', 'pueblo'],
      ['venta-del-bancal', 'Playa Venta del Bancal', 'playa'],
    ],
  );
});

/*
  Las condiciones de SkylineWebcams solo dejan ponerlas en otra web con el
  código de su botón «Embed», sin tocarlo: su imagen (embed.skylinewebcams.com)
  enlazada a su página, con el título de esa página de texto alternativo. Ni
  pasarla por nuestro servidor ni taparle nada.
*/
test('la imagen y el enlace son los del código «Embed» de SkylineWebcams', () => {
  const [plaza, playa] = CAMARAS_MOJACAR;
  assert.equal(imagenSkyline(plaza), 'https://embed.skylinewebcams.com/img/4868.jpg');
  assert.equal(plaza.pagina, 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/mojacar-plaza-nueva.html');
  assert.equal(plaza.titulo, '【LIVE】 Cámara web en directo Mojácar - Plaza Nueva | SkylineWebcams');
  assert.equal(imagenSkyline(playa), 'https://embed.skylinewebcams.com/img/4837.jpg');
  assert.equal(playa.pagina, 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/playa-de-mojacar.html');
  assert.equal(playa.titulo, '【LIVE】 Cámara web en directo Playa de Mojácar - Andalucía | SkylineWebcams');
});

test('caen dentro de la carta y del recorte del móvil, el mirador en el pueblo y la playa más al sur', () => {
  for (const c of CAMARAS_MOJACAR) {
    assert.ok(dentroDe(chincheta(c), vista, 20), `${c.id} cae dentro y no en el borde`);
    assert.ok(dentroDe(chincheta(c), RECORTE_MOVIL, 20), `${c.id} cae también dentro del recorte del móvil`);
  }
  const [plaza, playa] = CAMARAS_MOJACAR.map(chincheta);
  assert.ok(playa[1] - plaza[1] > 150, 'la playa está a más de 3 km al sur del mirador');
});

test('las tarjetas van en el mar, caben enteras con su pie y no se pisan', () => {
  const rects = CAMARAS_MOJACAR.map(rectanguloDeTarjeta);
  const masAlEste = Math.max(...CAMARAS_MOJACAR.map((c) => chincheta(c)[0]));
  for (const [i, r] of rects.entries()) {
    const id = CAMARAS_MOJACAR[i].id;
    assert.ok(dentroDe([r.x, r.y], vista, 8) && dentroDe([r.x + r.ancho, r.y + r.alto], vista, 8), `${id} cabe, pie incluido`);
    assert.ok(r.x > masAlEste + 100, `${id} va mar adentro, lejos de las cámaras`);
    assert.ok(Math.abs(ANCHO_TARJETA / ALTO_IMAGEN - 450 / 264) < 0.01, 'la imagen guarda la forma de la de Skyline, 450×264');
    assert.ok(r.alto > ALTO_IMAGEN + 30, `${id} deja sitio debajo de la imagen para el nombre`);
  }
  const [a, b] = rects;
  assert.ok(a.y + a.alto + 12 <= b.y, 'entre las dos queda calle');
});

test('cada línea sale de su cámara y entra derecha por el borde de su imagen', () => {
  for (const c of CAMARAS_MOJACAR) {
    const ruta = rutaDeCamara(c);
    const r = rectanguloDeTarjeta(c);
    assert.deepEqual(ruta[0], chincheta(c), `${c.id}: sale de la cámara`);
    const fin = ruta.at(-1);
    assert.ok(Math.abs(fin[0] - r.x) < 0.01, `${c.id}: llega al borde izquierdo`);
    assert.ok(fin[1] >= r.y + 14 && fin[1] <= r.y + ALTO_IMAGEN - 14, `${c.id}: entra por la imagen, no por el pie`);
    assert.ok(Math.abs(fin[1] - ruta[0][1]) < 0.01, `${c.id}: la línea va derecha, sin quiebros`);
  }
});
