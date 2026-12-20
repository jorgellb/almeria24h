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
  ESCALA,
  imagenSkyline,
  rectanguloDeTarjeta,
  RECORTE_MOVIL,
  ROSA,
  rutaDeCamara,
  VISTA,
} = await import(salida.href);

const dentroDe = ([x, y], r, margen = 0) => x >= r.x + margen && x <= r.x + r.ancho - margen && y >= r.y + margen && y <= r.y + r.alto - margen;
const vista = { x: 0, y: 0, ancho: VISTA.ancho, alto: VISTA.alto };
const sePisan = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;

test('son las tres cámaras de SkylineWebcams en Mojácar, de norte a sur', () => {
  assert.deepEqual(
    CAMARAS_MOJACAR.map((c) => [c.id, c.nombre, c.zona]),
    [
      ['marina-de-la-torre', 'Marina de la Torre', 'playa'],
      ['plaza-nueva', 'Mirador de la Plaza Nueva', 'pueblo'],
      ['venta-del-bancal', 'Playa Venta del Bancal', 'playa'],
    ],
  );
  const latitudes = CAMARAS_MOJACAR.map((c) => c.lat);
  assert.deepEqual(latitudes, [...latitudes].sort((a, b) => b - a), 'su número va de norte a sur');
});

/*
  Las condiciones de SkylineWebcams solo dejan ponerlas en otra web con el
  código de su botón «Embed», sin tocarlo: su imagen (embed.skylinewebcams.com)
  enlazada a su página, con el título de esa página de texto alternativo. Ni
  pasarla por nuestro servidor ni taparle nada.
*/
test('la imagen y el enlace son los del código «Embed» de SkylineWebcams', () => {
  const [marina, plaza, playa] = CAMARAS_MOJACAR;
  assert.equal(imagenSkyline(marina), 'https://embed.skylinewebcams.com/img/2904.jpg');
  assert.equal(marina.pagina, 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/mojacar.html');
  assert.equal(marina.titulo, '【EN VIVO】 Cámara web en Mojácar | SkylineWebcams');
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
  const [marina, plaza, playa] = CAMARAS_MOJACAR.map(chincheta);
  assert.ok(playa[1] - plaza[1] > 150, 'la playa está a más de 3 km al sur del mirador');
  assert.ok(plaza[1] - marina[1] > 50, 'Marina de la Torre queda al norte del pueblo');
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
  for (const [i, a] of rects.slice(0, -1).entries()) {
    assert.ok(a.y + a.alto + 12 <= rects[i + 1].y, `entre la ${i + 1} y la ${i + 2} queda calle`);
  }
});

/*
  La rosa (con su N) y la escala no pueden quedar debajo de una tarjeta, y
  tienen que caber en la carta.
*/
test('la rosa y la escala caben y no quedan debajo de ninguna tarjeta', () => {
  const rosa = { x: ROSA[0] - 30, y: ROSA[1] - 45, ancho: 60, alto: 75 };
  const escala = { x: ESCALA.x - 4, y: ESCALA.y - 16, ancho: ESCALA.ancho + 24, alto: 22 };
  for (const [nombre, caja] of [['la rosa', rosa], ['la escala', escala]]) {
    assert.ok(dentroDe([caja.x, caja.y], vista, 4) && dentroDe([caja.x + caja.ancho, caja.y + caja.alto], vista, 4), `${nombre} cabe`);
    for (const c of CAMARAS_MOJACAR) assert.ok(!sePisan(caja, rectanguloDeTarjeta(c)), `${nombre} no queda debajo de la tarjeta de ${c.id}`);
  }
  assert.ok(ESCALA.ancho > 100, 'la escala mide 2 km');
});

test('cada línea sale de su cámara y entra recta por el borde de su imagen, sin cruzar otra tarjeta', () => {
  for (const c of CAMARAS_MOJACAR) {
    const ruta = rutaDeCamara(c);
    const r = rectanguloDeTarjeta(c);
    assert.deepEqual(ruta[0], chincheta(c), `${c.id}: sale de la cámara`);
    const fin = ruta.at(-1);
    assert.ok(Math.abs(fin[0] - r.x) < 0.01, `${c.id}: llega al borde izquierdo`);
    assert.ok(fin[1] >= r.y + 14 && fin[1] <= r.y + ALTO_IMAGEN - 14, `${c.id}: entra por la imagen, no por el pie`);
    assert.equal(ruta.length, 2, `${c.id}: un solo tramo, sin quiebros`);
    assert.ok(Math.abs(fin[1] - ruta[0][1]) <= 0.3 * Math.abs(fin[0] - ruta[0][0]), `${c.id}: casi horizontal`);
    for (const otra of CAMARAS_MOJACAR.filter((o) => o !== c)) {
      const o = rectanguloDeTarjeta(otra);
      for (let t = 0; t <= 1; t += 0.02) {
        const p = [ruta[0][0] + (fin[0] - ruta[0][0]) * t, ruta[0][1] + (fin[1] - ruta[0][1]) * t];
        assert.ok(!dentroDe(p, o, 0.5), `${c.id}: la línea no pasa por la tarjeta de ${otra.id}`);
      }
    }
  }
});
