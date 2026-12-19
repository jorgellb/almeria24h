// Las cámaras de Vera en la carta del tiempo (src/data/camarasVera.ts): dónde
// cae cada una, dónde va su tarjeta y por dónde va la línea que las une.
// Uso: node --test scripts/probar-camaras-vera.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Compilado en memoria con esbuild, como el resto: src/ importa sin extensión.
const salida = new URL('../node_modules/.cache/probar-camaras-vera/camaras.mjs', import.meta.url);
await build({
  entryPoints: [new URL('../src/data/camarasVera.ts', import.meta.url).pathname],
  outfile: salida.pathname,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const { CAMARAS_VERA, camaraVera, chincheta, rectanguloDeTarjeta, rutaDeCamara, RECORTE_MOVIL, VISTA } = await import(salida.href);

const dentroDe = ([x, y], r, margen = 0) => x >= r.x + margen && x <= r.x + r.ancho - margen && y >= r.y + margen && y <= r.y + r.alto - margen;
const vista = { x: 0, y: 0, ancho: VISTA.ancho, alto: VISTA.alto };

/** ¿Se cortan los segmentos ab y cd? (sin contar que solo se toquen en un extremo) */
function seCortan([a, b], [c, d]) {
  const giro = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = giro(c, d, a), d2 = giro(c, d, b), d3 = giro(a, b, c), d4 = giro(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
/** ¿Pasa el segmento por dentro del rectángulo? (muestreado: los segmentos son cortos) */
function atraviesa([a, b], r) {
  for (let t = 0.02; t <= 0.98; t += 0.02) {
    if (dentroDe([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], r, 1)) return true;
  }
  return false;
}
const tramos = (ruta) => ruta.slice(1).map((p, i) => [ruta[i], p]);

test('son las ocho cámaras del Ayuntamiento, cada una con su monitor y sin repetir', () => {
  assert.equal(CAMARAS_VERA.length, 8);
  assert.equal(new Set(CAMARAS_VERA.map((c) => c.id)).size, 8);
  assert.deepEqual(
    CAMARAS_VERA.map((c) => c.monitor).sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 9],
  );
  for (const c of CAMARAS_VERA) assert.match(c.id, /^[a-z]+(?:-[a-z]+)*$/, `${c.id}: un nombre limpio para la dirección`);
  assert.equal(camaraVera('cala-marques')?.monitor, 7);
  assert.equal(camaraVera('no-existe'), undefined);
  assert.equal(camaraVera('__proto__'), undefined, 'un nombre raro no saca nada del objeto');
});

test('van de norte a sur: el número de cada cámara es su orden en el mapa', () => {
  const latitudes = CAMARAS_VERA.map((c) => c.lat);
  assert.deepEqual(latitudes, [...latitudes].sort((a, b) => b - a));
  assert.deepEqual(
    CAMARAS_VERA.slice(0, 2).map((c) => c.zona),
    ['pueblo', 'pueblo'],
    'las dos del pueblo, que está más al norte que la playa, van primero',
  );
});

test('todas caen dentro de la carta, y las de la playa al este del pueblo', () => {
  for (const c of CAMARAS_VERA) {
    assert.ok(dentroDe(chincheta(c), vista, 20), `${c.id} cae dentro y no en el borde`);
    assert.ok(dentroDe(chincheta(c), RECORTE_MOVIL, 20), `${c.id} cae también dentro del recorte del móvil`);
  }
  const pueblo = Math.max(...CAMARAS_VERA.filter((p) => p.zona === 'pueblo').map((p) => chincheta(p)[0]));
  for (const c of CAMARAS_VERA.filter((k) => k.zona === 'costa')) {
    assert.ok(chincheta(c)[0] > pueblo + 150, `${c.id} está en la costa, a más de 3 km del pueblo`);
  }
});

test('las tarjetas de la carta grande caben, no se pisan y no tapan ninguna cámara', () => {
  const rects = CAMARAS_VERA.map(rectanguloDeTarjeta);
  for (const [i, r] of rects.entries()) {
    assert.ok(dentroDe([r.x, r.y], vista) && dentroDe([r.x + r.ancho, r.y + r.alto], vista), `${CAMARAS_VERA[i].id} cabe`);
    assert.ok(Math.abs(r.ancho / r.alto - 16 / 9) < 0.01, 'la tarjeta tiene la forma de la imagen, 16:9');
    for (const [j, otro] of rects.entries()) {
      if (j <= i) continue;
      const separadas = r.x + r.ancho + 8 <= otro.x || otro.x + otro.ancho + 8 <= r.x || r.y + r.alto + 8 <= otro.y || otro.y + otro.alto + 8 <= r.y;
      assert.ok(separadas, `${CAMARAS_VERA[i].id} y ${CAMARAS_VERA[j].id} no se pisan (y queda calle entre ellas)`);
    }
    for (const c of CAMARAS_VERA) assert.ok(!dentroDe(chincheta(c), r, -12), `la tarjeta de ${CAMARAS_VERA[i].id} no tapa ${c.id}`);
  }
});

test('cada línea va de su cámara a su tarjeta sin cruzarse con otra ni pasar por debajo de otra tarjeta', () => {
  const rutas = CAMARAS_VERA.map(rutaDeCamara);
  for (const [i, ruta] of rutas.entries()) {
    const c = CAMARAS_VERA[i];
    assert.deepEqual(ruta[0], chincheta(c), `${c.id}: sale de la cámara`);
    const r = rectanguloDeTarjeta(c);
    const fin = ruta.at(-1);
    assert.ok(Math.abs(fin[0] - r.x) < 0.01 && fin[1] > r.y + 8 && fin[1] < r.y + r.alto - 8, `${c.id}: llega al borde izquierdo de su tarjeta`);
    for (const [j, otra] of CAMARAS_VERA.entries()) {
      if (j === i) continue;
      for (const t of tramos(ruta)) assert.ok(!atraviesa(t, rectanguloDeTarjeta(otra)), `${c.id} no pasa por debajo de la tarjeta de ${otra.id}`);
    }
    for (const [j, otraRuta] of rutas.entries()) {
      if (j <= i) continue;
      for (const t of tramos(ruta)) {
        for (const u of tramos(otraRuta)) assert.ok(!seCortan(t, u), `${c.id} y ${CAMARAS_VERA[j].id} no se cruzan`);
      }
    }
  }
});
