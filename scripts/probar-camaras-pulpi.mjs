// La cámara de Pulpí en la carta del tiempo (src/data/camarasPulpi.ts):
// cuál es, de dónde sale su imagen, dónde cae y dónde va su tarjeta.
// Uso: node --test scripts/probar-camaras-pulpi.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Compilado en memoria con esbuild, como el resto: src/ importa sin extensión.
const carpeta = new URL('../node_modules/.cache/probar-camaras-pulpi/', import.meta.url);
await build({
  entryPoints: {
    camaras: new URL('../src/data/camarasPulpi.ts', import.meta.url).pathname,
    dibujo: new URL('../src/data/mapaPulpi.ts', import.meta.url).pathname,
  },
  outdir: carpeta.pathname,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const {
  ALTO_IMAGEN,
  ANCHO_TARJETA,
  CAMARAS_PULPI,
  chincheta,
  ESCALA,
  imagenSkyline,
  rectanguloDeTarjeta,
  RECORTE_MOVIL,
  ROSA,
  rutaDeCamara,
  VISTA,
} = await import(new URL('camaras.mjs', carpeta).href);
const { TIERRA } = await import(new URL('dibujo.mjs', carpeta).href);

const dentroDe = ([x, y], r, margen = 0) => x >= r.x + margen && x <= r.x + r.ancho - margen && y >= r.y + margen && y <= r.y + r.alto - margen;
const vista = { x: 0, y: 0, ancho: VISTA.ancho, alto: VISTA.alto };
const sePisan = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;

/** Los anillos de la tierra: el trazo es «Mx,y x,y …Z» por cada uno. */
const anillos = TIERRA.split('M')
  .filter(Boolean)
  .map((a) => a.replace('Z', '').trim().split(' ').map((p) => p.split(',').map(Number)));
/** Par-impar sobre todos los anillos, como rellena el SVG con la regla por defecto en estos trazos. */
const enTierra = ([x, y]) => {
  let dentro = false;
  for (const a of anillos) {
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const [xi, yi] = a[i];
      const [xj, yj] = a[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
  }
  return dentro;
};
/** Puntos del borde de un rectángulo, cada dos unidades. */
const borde = (r) => {
  const puntos = [];
  for (let t = 0; t <= r.ancho; t += 2) puntos.push([r.x + t, r.y], [r.x + t, r.y + r.alto]);
  for (let t = 0; t <= r.alto; t += 2) puntos.push([r.x, r.y + t], [r.x + r.ancho, r.y + t]);
  return puntos;
};

test('la comprobación de tierra y mar distingue el pueblo de alta mar', () => {
  const [cala] = CAMARAS_PULPI;
  assert.ok(enTierra(chincheta({ ...cala, lat: 37.408, lon: -1.748 })), 'Pulpí pueblo está en tierra');
  assert.ok(!enTierra(chincheta({ ...cala, lat: 37.33, lon: -1.58 })), 'frente a la costa, mar');
});

test('es la cámara de SkylineWebcams en la playa de los Cocedores', () => {
  assert.deepEqual(
    CAMARAS_PULPI.map((c) => [c.id, c.nombre, c.zona]),
    [['cocedores', 'Playa de los Cocedores', 'playa']],
  );
});

/*
  Como las de Mojácar: solo con el código de su botón «Embed», sin tocarlo,
  mientras VisioRay no dé de alta nuestro dominio para el directo.
*/
test('la imagen y el enlace son los del código «Embed» de SkylineWebcams', () => {
  const [cala] = CAMARAS_PULPI;
  assert.equal(imagenSkyline(cala), 'https://embed.skylinewebcams.com/img/5987.jpg');
  assert.equal(cala.pagina, 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/pulpi-playa-de-los-cocedores.html');
  assert.equal(cala.titulo, '【LIVE】 Cámara web en directo Pulpí - Playa de los Cocedores | SkylineWebcams');
});

test('cae en la costa, dentro de la carta y del recorte del móvil', () => {
  for (const c of CAMARAS_PULPI) {
    assert.ok(dentroDe(chincheta(c), vista, 20), `${c.id} cae dentro y no en el borde`);
    assert.ok(dentroDe(chincheta(c), RECORTE_MOVIL, 20), `${c.id} cae también dentro del recorte del móvil`);
    const [x, y] = chincheta(c);
    const alrededor = [[x - 12, y - 12], [x + 12, y + 12], [x - 12, y + 12], [x + 12, y - 12]].map(enTierra);
    assert.ok(alrededor.includes(true) && alrededor.includes(false), `${c.id} está en la orilla: tierra y mar a menos de 300 m`);
  }
});

test('la tarjeta va entera en el mar, sin tapar tierra, con su pie', () => {
  for (const c of CAMARAS_PULPI) {
    const r = rectanguloDeTarjeta(c);
    assert.ok(dentroDe([r.x, r.y], vista, 8) && dentroDe([r.x + r.ancho, r.y + r.alto], vista, 8), `${c.id} cabe, pie incluido`);
    assert.deepEqual(borde({ x: r.x - 6, y: r.y - 6, ancho: r.ancho + 12, alto: r.alto + 12 }).filter(enTierra), [], `${c.id} no tapa tierra`);
    assert.ok(r.x > chincheta(c)[0] + 30, `${c.id} queda mar adentro, a la derecha de su cámara`);
    assert.ok(Math.abs(ANCHO_TARJETA / ALTO_IMAGEN - 450 / 264) < 0.01, 'la imagen guarda la forma de la de Skyline, 450×264');
    assert.ok(r.alto > ALTO_IMAGEN + 30, `${c.id} deja sitio debajo de la imagen para el nombre`);
  }
});

test('la rosa y la escala caben y no quedan debajo de la tarjeta', () => {
  const rosa = { x: ROSA[0] - 30, y: ROSA[1] - 45, ancho: 60, alto: 75 };
  const escala = { x: ESCALA.x - 4, y: ESCALA.y - 16, ancho: ESCALA.ancho + 24, alto: 22 };
  for (const [nombre, caja] of [['la rosa', rosa], ['la escala', escala]]) {
    assert.ok(dentroDe([caja.x, caja.y], vista, 4) && dentroDe([caja.x + caja.ancho, caja.y + caja.alto], vista, 4), `${nombre} cabe`);
    for (const c of CAMARAS_PULPI) assert.ok(!sePisan(caja, rectanguloDeTarjeta(c)), `${nombre} no queda debajo de la tarjeta de ${c.id}`);
  }
  assert.deepEqual(borde(rosa).filter(enTierra), [], 'la rosa, en el mar');
  assert.ok(ESCALA.ancho > 80, 'la escala mide 2 km (a esta escala, unas 92 unidades)');
});

test('la línea sale de la cámara y entra recta por el borde de su imagen', () => {
  for (const c of CAMARAS_PULPI) {
    const ruta = rutaDeCamara(c);
    const r = rectanguloDeTarjeta(c);
    assert.deepEqual(ruta[0], chincheta(c), `${c.id}: sale de la cámara`);
    const fin = ruta.at(-1);
    assert.equal(ruta.length, 2, `${c.id}: un solo tramo, sin quiebros`);
    assert.ok(Math.abs(fin[0] - r.x) < 0.01, `${c.id}: llega al borde izquierdo`);
    assert.ok(fin[1] >= r.y + 14 && fin[1] <= r.y + ALTO_IMAGEN - 14, `${c.id}: entra por la imagen, no por el pie`);
    assert.ok(Math.abs(fin[1] - ruta[0][1]) <= 0.3 * Math.abs(fin[0] - ruta[0][0]), `${c.id}: casi horizontal`);
  }
});
