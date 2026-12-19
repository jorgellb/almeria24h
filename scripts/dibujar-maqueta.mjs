/**
 * Dibuja la maqueta del Levante de la tarjeta de la radio de la portada.
 *
 *   node scripts/dibujar-maqueta.mjs CARPETA
 *
 * Como dibujar-levante.mjs, no corre al compilar: se corre a mano cuando haga
 * falta rehacerla (por ejemplo, al poner el emisor en su sitio de verdad en
 * src/lib/radio/maqueta.ts), y lo que sale se guarda en el repositorio:
 * public/mapas/levante-maqueta.webp, public/mapas/levante-maqueta-tierra.webp y
 * src/data/maqueta.ts. CARPETA es la de los datos del mapa del tiempo (las
 * teselas del Copernicus DEM GLO-90).
 *
 * Qué dibuja: el relieve de verdad en 3D, como una maqueta de escayola (los
 * catorce municipios en blanco, lo de alrededor un poco más oscuro, el mar como
 * la base), las lindes posadas encima y la torre de celosía en el emisor. Lo que
 * se mueve (las ondas, la luz de la torre) lo pinta la tarjeta encima con la
 * misma cámara, y para teñir sólo la tierra usa la máscara.
 *
 * Cómo: por columnas, de delante hacia atrás, como los simuladores de vuelo de
 * antes. Cada columna de la imagen recorre el terreno alejándose y sólo pinta lo
 * que asoma por encima de lo ya pintado: así lo de delante tapa lo de detrás sin
 * ordenar nada. Se dibuja al doble y se reduce, para que los bordes salgan limpios.
 *
 * Licencias: lindes © colaboradores de OpenStreetMap (ODbL); relieve, Copernicus
 * DEM GLO-90 © DLR y Airbus, distribuido por la ESA. El crédito completo está en
 * el mapa de /tiempo (la tarjeta no lo lleva: lo quitó Jorge el 19-dic).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import sharp from 'sharp';
import { cargarCotas } from './lib/cotas-copernicus.mjs';
import { MUNICIPIOS_LEVANTE, VECINOS, VISTA, PROYECCION } from '../src/data/levante.ts';
import { ESCENA, EMISOR, TORRE, celosia, proyectar, torre } from '../src/lib/radio/maqueta.ts';

const CARPETA = process.argv[2];
if (!CARPETA) {
  console.error('Uso: node scripts/dibujar-maqueta.mjs CARPETA');
  process.exit(1);
}
const RAIZ = new URL('..', import.meta.url).pathname;

/*
  El relieve, exagerado dos veces y media: a escala real la sierra más alta de
  la comarca no levantaría ni veinte píxeles y la maqueta parecería un plano.
*/
const EXAGERACION = 2.5;
/** Se dibuja al doble y se reduce. */
const S = 2;
const W = ESCENA.ancho * S, H = ESCENA.alto * S;

/* ---------------- las alturas, una por unidad del mapa ---------------- */

const { lonMin, latMax, k, escala, metrosPorUnidad } = PROYECCION;
const desproyectar = (x, y) => [lonMin + x / (k * escala), latMax - y / escala];
const [lonMax, latMin] = desproyectar(VISTA.ancho, VISTA.alto);
const cota = await cargarCotas(CARPETA, { latMin, latMax, lonMin, lonMax });

const AN = VISTA.ancho + 1, AL = VISTA.alto + 1;
const crudo = new Float32Array(AN * AL);
for (let y = 0; y < AL; y++) {
  for (let x = 0; x < AN; x++) {
    const [lon, lat] = desproyectar(x, y);
    crudo[y * AN + x] = Math.max(0, cota(lat, lon));
  }
}

/** Gaussiano separable: a este tamaño el detalle de 90 m es grano, no relieve. */
function suavizar(datos, sigma) {
  const r = Math.ceil(sigma * 3);
  const nucleo = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const suma = nucleo.reduce((a, b) => a + b, 0);
  const pasada = (entrada, dx, dy) => {
    const salida = new Float32Array(entrada.length);
    for (let y = 0; y < AL; y++) {
      for (let x = 0; x < AN; x++) {
        let v = 0;
        for (let i = -r; i <= r; i++) {
          const xx = Math.min(AN - 1, Math.max(0, x + i * dx)), yy = Math.min(AL - 1, Math.max(0, y + i * dy));
          v += entrada[yy * AN + xx] * nucleo[i + r];
        }
        salida[y * AN + x] = v / suma;
      }
    }
    return salida;
  };
  return pasada(pasada(datos, 1, 0), 0, 1);
}
const metros = suavizar(crudo, 1.6);
const aUnidades = EXAGERACION / metrosPorUnidad;

/** Altura (en unidades del mapa, ya exagerada) en un punto cualquiera, interpolada. */
function altura(x, y) {
  const x0 = Math.min(AN - 2, Math.max(0, Math.floor(x))), y0 = Math.min(AL - 2, Math.max(0, Math.floor(y)));
  const dx = Math.min(1, Math.max(0, x - x0)), dy = Math.min(1, Math.max(0, y - y0));
  const v = (i, j) => metros[(y0 + j) * AN + x0 + i];
  return (v(0, 0) * (1 - dx) * (1 - dy) + v(1, 0) * dx * (1 - dy) + v(0, 1) * (1 - dx) * dy + v(1, 1) * dx * dy) * aUnidades;
}

/* ---------------- qué es cada punto: comarca, alrededor, lindes ---------------- */

/** Cada capa, rasterizada al doble sobre el lienzo del mapa: un canal de 0 a 255. */
const TX = 2;
async function capa(cuerpo) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${VISTA.ancho * TX}" height="${VISTA.alto * TX}" viewBox="0 0 ${VISTA.ancho} ${VISTA.alto}"><rect width="100%" height="100%" fill="#000"/>${cuerpo}</svg>`;
  return sharp(Buffer.from(svg)).greyscale().raw().toBuffer();
}
const todos = MUNICIPIOS_LEVANTE.map((m) => m.d).join(' ');
const [comarca, alrededor, lindes] = await Promise.all([
  capa(`<path d="${todos}" fill="#fff"/>`),
  capa(`<path d="${VECINOS}" fill="#fff"/>`),
  capa(`<path d="${todos}" fill="none" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/>`),
]);
function muestra(canal, x, y) {
  const fx = x * TX - 0.5, fy = y * TX - 0.5;
  const x0 = Math.min(VISTA.ancho * TX - 2, Math.max(0, Math.floor(fx))), y0 = Math.min(VISTA.alto * TX - 2, Math.max(0, Math.floor(fy)));
  const dx = Math.min(1, Math.max(0, fx - x0)), dy = Math.min(1, Math.max(0, fy - y0));
  const a = VISTA.ancho * TX;
  const v = (i, j) => canal[(y0 + j) * a + x0 + i];
  return (v(0, 0) * (1 - dx) * (1 - dy) + v(1, 0) * dx * (1 - dy) + v(0, 1) * (1 - dx) * dy + v(1, 1) * dx * dy) / 255;
}

/* ---------------- el color de un punto del terreno ---------------- */

const LUZ = (() => {
  const l = [-0.45, -0.55, 0.7];
  const n = Math.hypot(...l);
  return l.map((c) => c / n);
})();
const COMARCA = [251, 248, 242], ALREDEDOR = [224, 219, 210], MAR = [221, 227, 228], LINDE = [95, 82, 68];

function color(x, y) {
  const c = muestra(comarca, x, y);
  // Lo de alrededor: los vecinos, y cualquier tierra que quede fuera de ellos.
  const v = Math.max(muestra(alrededor, x, y), crudo[Math.round(y) * AN + Math.round(x)] > 1 ? 1 : 0);
  const tierra = Math.max(c, v);
  // Luz del noroeste contra la normal del relieve: el llano queda casi blanco.
  const gx = (altura(x + 1, y) - altura(x - 1, y)) / 2, gy = (altura(x, y + 1) - altura(x, y - 1)) / 2;
  const lambert = (-gx * LUZ[0] - gy * LUZ[1] + LUZ[2]) / Math.hypot(gx, gy, 1);
  // Curva suave: las laderas a la sombra oscurecen sin llegar a un gris plano.
  const d = lambert - LUZ[2];
  const luz = 1 + ((d < 0 ? 0.97 + 0.36 * Math.tanh(d * 2.4) : 0.97 + 0.08 * Math.tanh(d * 3)) - 1) * tierra;
  const rgb = [0, 1, 2].map((i) => {
    const suelo = c * COMARCA[i] + (1 - c) * ALREDEDOR[i];
    return (tierra * suelo + (1 - tierra) * MAR[i]) * luz;
  });
  const l = muestra(lindes, x, y) * 0.45;
  return { rgb: rgb.map((b, i) => Math.min(255, b * (1 - l) + LINDE[i] * l)), tierra: c + (tierra - c) * 0.55 };
}

/* ---------------- el dibujo, por columnas ---------------- */

const imagen = Buffer.alloc(W * H * 4);
const mascara = new Float32Array(W * H);
/** Por columna, la fila más alta ya pintada: lo que quede por debajo está tapado. */
const tope = new Float32Array(W).fill(H);
const PASO = 0.2;
for (let y = VISTA.alto; y >= 0; y -= PASO) {
  // En una fila del mapa, la x de la imagen crece en línea recta con la del mapa.
  const a = proyectar(0, y, 0)[0], porUnidad = proyectar(1, y, 0)[0] - a;
  for (let col = 0; col < W; col++) {
    const x = ((col + 0.5) / S - a) / porUnidad;
    if (x < 0 || x > VISTA.ancho) continue;
    const fila = proyectar(x, y, altura(x, y))[1] * S;
    if (fila >= tope[col]) continue;
    const { rgb, tierra } = color(x, y);
    for (let f = Math.max(0, Math.ceil(fila)); f < Math.min(H, Math.ceil(tope[col])); f++) {
      const o = (f * W + col) * 4;
      imagen[o] = rgb[0];
      imagen[o + 1] = rgb[1];
      imagen[o + 2] = rgb[2];
      imagen[o + 3] = 255;
      mascara[f * W + col] = tierra;
    }
    tope[col] = Math.max(0, fila);
  }
}

/* ---------------- la torre, encima ---------------- */

const zEmisor = altura(EMISOR.x, EMISOR.y);
const { base } = torre(zEmisor);
const [bx, by] = base;
const tramos = celosia(base, TORRE.alto, TORRE.ancho)
  .map(([x1, y1, x2, y2], i) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${i < 3 ? 3 : 1.6}"/>`)
  .join('');
const torreSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${ESCENA.ancho} ${ESCENA.alto}">
  <polygon points="${bx - TORRE.ancho},${by} ${bx + TORRE.ancho},${by} ${bx + TORRE.alto * 0.62},${by + TORRE.alto * 0.16}" fill="rgba(60,40,25,.14)"/>
  <g stroke="#c4261d" stroke-linecap="round">${tramos}</g>
</svg>`;

const SALIDA = 'public/mapas/levante-maqueta.webp';
const SALIDA_MASCARA = 'public/mapas/levante-maqueta-tierra.webp';
// En sharp la composición va después de reducir: la torre se pega antes, en otro paso.
const conTorre = await sharp(imagen, { raw: { width: W, height: H, channels: 4 } })
  .composite([{ input: Buffer.from(torreSvg) }])
  .raw()
  .toBuffer();
await sharp(conTorre, { raw: { width: W, height: H, channels: 4 } })
  .resize(ESCENA.ancho, ESCENA.alto, { kernel: 'lanczos3' })
  .webp({ quality: 80, alphaQuality: 90, effort: 6 })
  .toFile(join(RAIZ, SALIDA));

/*
  La máscara: sólo transparencia, a la mitad de la escena (un tinte difuso no
  necesita más). Opaca en la comarca, a medias en lo de alrededor, nada en el mar.
*/
const MW = ESCENA.ancho / 2, MH = ESCENA.alto / 2;
const R = W / MW;
const alfa = Buffer.alloc(MW * MH * 4);
for (let y = 0; y < MH; y++) {
  for (let x = 0; x < MW; x++) {
    let suma = 0;
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) suma += mascara[(y * R + j) * W + x * R + i];
    alfa[(y * MW + x) * 4 + 3] = Math.round((suma / (R * R)) * 255);
  }
}
await sharp(alfa, { raw: { width: MW, height: MH, channels: 4 } }).webp({ lossless: true, effort: 6 }).toFile(join(RAIZ, SALIDA_MASCARA));

const version = (ruta) => createHash('sha256').update(readFileSync(join(RAIZ, ruta))).digest('hex').slice(0, 8);
const enLaWeb = (ruta) => `/${ruta.replace(/^public\//, '')}?v=${version(ruta)}`;
writeFileSync(
  join(RAIZ, 'src/data/maqueta.ts'),
  `/**
 * La maqueta de la radio de la portada. Lo escribe scripts/dibujar-maqueta.mjs: no se
 * toca a mano. La versión de cada imagen cambia con la imagen, para que nadie se quede
 * con la de antes en la caché.
 */
export const MAQUETA = {
  imagen: '${enLaWeb(SALIDA)}',
  /** Dónde hay tierra (para teñirla al pasar la onda): sólo transparencia, a media escena. */
  mascara: '${enLaWeb(SALIDA_MASCARA)}',
  /** La altura del suelo en el emisor, en unidades del mapa (ya exagerada). */
  zEmisor: ${zEmisor.toFixed(3)},
};
`
);
const kb = (ruta) => (readFileSync(join(RAIZ, ruta)).length / 1024).toFixed(0);
let maximo = 0;
for (const m of metros) maximo = Math.max(maximo, m);
console.log(`Maqueta ${ESCENA.ancho}×${ESCENA.alto} · ${kb(SALIDA)} KB · máscara ${kb(SALIDA_MASCARA)} KB`);
console.log(`Alturas: máxima ${maximo.toFixed(0)} m · suelo del emisor ${(zEmisor / aUnidades).toFixed(0)} m`);
