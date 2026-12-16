/**
 * Dibuja el mapa del Levante almeriense que usa la página del tiempo.
 *
 *   node scripts/dibujar-levante.mjs CARPETA
 *
 * No corre al compilar: se corre a mano cuando haga falta rehacer el mapa, y lo
 * que sale se guarda en el repositorio (src/data/levante.ts y
 * public/mapas/levante-relieve.webp). CARPETA tiene lo que se baja una vez:
 *
 * - `lindes/*.json`: la linde de cada municipio, de OpenStreetMap por
 *   Nominatim (`search?q=Vera, Almería, España&polygon_geojson=1&format=jsonv2`,
 *   la relación `boundary=administrative`). Los catorce y los vecinos, para que
 *   alrededor de la comarca haya tierra y no un hueco que parezca mar: Níjar,
 *   Lucainena de las Torres, Uleila del Campo, Turrillas, Tabernas, Tahal,
 *   Senés, Benizalón, Albánchez, Cóbdar, Líjar, Chercos, Cantoria, Arboleas,
 *   Zurgena, Albox, Partaloa, Oria, Velefique, Castro de Filabres, Benitagla,
 *   Alcudia de Monteagud, Vélez-Rubio y Chirivel; y en Murcia, Águilas, Lorca y
 *   Puerto Lumbreras. Nominatim pide una petición por segundo como mucho.
 * - `rios/*.json`: el Almanzora, el Antas y el Aguas, igual por Nominatim.
 * - Las cuatro teselas de elevación Copernicus GLO-90 que tocan la comarca
 *   (`Copernicus_DSM_COG_30_N36_00_W002_00_DEM.tif` y sus vecinas), del cubo
 *   público `copernicus-dem-90m` de AWS.
 *
 * Lo bajado el 16-dic-2026 está guardado, con un LEEME y sus sumas SHA-256, en
 * `~/Documentos/datos-mapa-levante` del PC de la redacción: con esa carpeta el
 * mapa sale idéntico al publicado sin bajar nada.
 *
 * Por qué así. El mapa anterior salía de es-atlas, que simplifica las lindes
 * para mapas de toda España: un punto cada dos o tres kilómetros, la costa
 * hecha de rectas y la comarca flotando en blanco, sin mar ni sierras. Para un
 * mapa que ocupa media pantalla hace falta el trazado de verdad: el cabo de
 * Mojácar, la punta de Garrucha, el valle del Almanzora entre sierras.
 *
 * Licencias: lindes y ríos © colaboradores de OpenStreetMap (ODbL); relieve,
 * Copernicus DEM GLO-90 © DLR y Airbus, distribuido por la ESA. Las dos
 * piden atribución, que va al pie del mapa.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { MUNICIPIOS_LEVANTE as ANTERIORES } from '../src/data/levante.ts';

const CARPETA = process.argv[2];
if (!CARPETA) {
  console.error('Uso: node scripts/dibujar-levante.mjs CARPETA');
  process.exit(1);
}
const RAIZ = new URL('..', import.meta.url).pathname;

/* ------------------------------------------------------------------ */
/* Datos de partida                                                     */
/* ------------------------------------------------------------------ */

const leer = (ruta) => JSON.parse(readFileSync(ruta, 'utf8'));
const lindes = new Map(
  readdirSync(join(CARPETA, 'lindes'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const l = leer(join(CARPETA, 'lindes', f));
      return [l.nombre, l.geojson];
    })
);

/** Polígonos de un GeoJSON como lista de [exterior, ...huecos] en [lon, lat]. */
const poligonos = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

/* ------------------------------------------------------------------ */
/* El encuadre y la proyección                                          */
/* ------------------------------------------------------------------ */

let lonMin = Infinity, lonMax = -Infinity, latMin = Infinity, latMax = -Infinity;
for (const m of ANTERIORES) {
  const g = lindes.get(m.nombre);
  if (!g) throw new Error(`Falta la linde de ${m.nombre}`);
  for (const [exterior] of poligonos(g)) {
    for (const [lon, lat] of exterior) {
      lonMin = Math.min(lonMin, lon); lonMax = Math.max(lonMax, lon);
      latMin = Math.min(latMin, lat); latMax = Math.max(latMax, lat);
    }
  }
}
/*
  Márgenes: poco por el oeste y el norte, que son tierra de otros; más por el
  este y el sur, que es mar, y en el mar va la rosa de los vientos.
*/
lonMin -= 0.012; lonMax += 0.085; latMin -= 0.03; latMax += 0.01;

const latCentro = (latMin + latMax) / 2;
const k = Math.cos((latCentro * Math.PI) / 180);
const ANCHO = 1000;
const ESCALA = ANCHO / ((lonMax - lonMin) * k);
const ALTO = Math.round((latMax - latMin) * ESCALA);
const METROS_POR_UNIDAD = ((lonMax - lonMin) * k * 111_320) / ANCHO;

const proyectar = ([lon, lat]) => [(lon - lonMin) * k * ESCALA, (latMax - lat) * ESCALA];
const desproyectar = (x, y) => [lonMin + x / (k * ESCALA), latMax - y / ESCALA];

/* ------------------------------------------------------------------ */
/* Geometría                                                            */
/* ------------------------------------------------------------------ */

/** Douglas-Peucker: quita los puntos que no se apartan más de `tolerancia`. */
function simplificar(puntos, tolerancia) {
  if (puntos.length < 3) return puntos;
  const marcar = new Uint8Array(puntos.length);
  marcar[0] = marcar[puntos.length - 1] = 1;
  const pila = [[0, puntos.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop();
    const [ax, ay] = puntos[a];
    const [bx, by] = puntos[b];
    const dx = bx - ax, dy = by - ay;
    const largo = Math.hypot(dx, dy);
    let peor = -1, distancia = 0;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = puntos[i];
      // Un anillo cerrado empieza y acaba en el mismo punto: ahí no hay recta
      // y se mide la distancia a ese punto.
      const d = largo < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / largo;
      if (d > distancia) { distancia = d; peor = i; }
    }
    if (distancia > tolerancia && peor > 0) {
      marcar[peor] = 1;
      pila.push([a, peor], [peor, b]);
    }
  }
  return puntos.filter((_, i) => marcar[i]);
}

/** Recorta un anillo al rectángulo del lienzo (Sutherland-Hodgman). */
function recortar(anillo, margen = 6) {
  const bordes = [
    (p) => p[0] >= -margen, (p) => p[0] <= ANCHO + margen,
    (p) => p[1] >= -margen, (p) => p[1] <= ALTO + margen,
  ];
  const cortes = [
    (a, b) => corte(a, b, 0, -margen), (a, b) => corte(a, b, 0, ANCHO + margen),
    (a, b) => corte(a, b, 1, -margen), (a, b) => corte(a, b, 1, ALTO + margen),
  ];
  function corte(a, b, eje, valor) {
    const t = (valor - a[eje]) / (b[eje] - a[eje]);
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  }
  let salida = anillo;
  for (let e = 0; e < 4; e++) {
    const entrada = salida;
    salida = [];
    for (let i = 0; i < entrada.length; i++) {
      const actual = entrada[i];
      const previo = entrada[(i + entrada.length - 1) % entrada.length];
      const actualDentro = bordes[e](actual), dentroPrevio = bordes[e](previo);
      if (actualDentro) {
        if (!dentroPrevio) salida.push(cortes[e](previo, actual));
        salida.push(actual);
      } else if (dentroPrevio) {
        salida.push(cortes[e](previo, actual));
      }
    }
    if (salida.length === 0) return [];
  }
  return salida;
}

const n = (v) => {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};
const anilloATrazo = (anillo) => `M${anillo.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}Z`;

function area(anillo) {
  let s = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) s += (anillo[j][0] - anillo[i][0]) * (anillo[j][1] + anillo[i][1]);
  return s / 2;
}

/** De un GeoJSON, el trazado SVG ya proyectado, recortado y simplificado. */
function trazar(geojson, tolerancia, conRecorte) {
  const anillos = [];
  for (const poligono of poligonos(geojson)) {
    for (const anillo of poligono) {
      let p = anillo.map(proyectar);
      if (conRecorte) p = recortar(p);
      p = simplificar(p, tolerancia);
      if (p.length >= 3 && Math.abs(area(p)) > 0.5) anillos.push(p);
    }
  }
  return anillos;
}

/** ¿El punto cae dentro? Regla par-impar, que respeta los huecos. */
function dentro([x, y], anillos) {
  let d = false;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
    }
  }
  return d;
}

function distanciaAlBorde([x, y], anillos) {
  let mejor = Infinity;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [ax, ay] = anillo[j], [bx, by] = anillo[i];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      mejor = Math.min(mejor, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
  }
  return mejor;
}

/**
 * El polo de inaccesibilidad: el punto de dentro más lejos de cualquier linde,
 * que es donde el término es más ancho y donde cabe su etiqueta. Rejilla
 * gruesa y luego cada vez más fina alrededor del mejor.
 */
function polo(anillos) {
  const xs = anillos.flat().map((p) => p[0]), ys = anillos.flat().map((p) => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let mejor = null, distancia = -1;
  for (let paso = Math.max(x1 - x0, y1 - y0) / 24; paso > 0.5; paso /= 3) {
    for (let x = x0; x <= x1; x += paso) {
      for (let y = y0; y <= y1; y += paso) {
        if (!dentro([x, y], anillos)) continue;
        const d = distanciaAlBorde([x, y], anillos);
        if (d > distancia) { distancia = d; mejor = [x, y]; }
      }
    }
    if (!mejor) break;
    x0 = mejor[0] - paso * 2; x1 = mejor[0] + paso * 2; y0 = mejor[1] - paso * 2; y1 = mejor[1] + paso * 2;
  }
  return mejor;
}

/* ------------------------------------------------------------------ */
/* Municipios                                                           */
/* ------------------------------------------------------------------ */

const TOLERANCIA_COMARCA = 0.7;
const TOLERANCIA_VECINOS = 1.4;

const municipios = ANTERIORES.map((m) => {
  const anillos = trazar(lindes.get(m.nombre), TOLERANCIA_COMARCA, false);
  const centro = polo(anillos);
  if (!centro) throw new Error(`Sin polo: ${m.nombre}, ${anillos.length} anillos, ${anillos.map((a) => a.length).join("/")} puntos`);
  const [cx, cy] = centro;
  return { ...m, anillos, cx, cy };
});

/*
  Garrucha son dos kilómetros de costa: su nombre no cabe dentro y escrito
  encima se derramaba sobre Vera y Mojácar. Va fuera, al mar, con una guía.
*/
const garrucha = municipios.find((m) => m.nombre === 'Garrucha');
const [gx, gy] = proyectar([garrucha.lon, garrucha.lat]);
garrucha.etiqueta = { x: Math.round(gx + 62), y: Math.round(gy + 4), ancla: 'start' };

const nombresComarca = new Set(ANTERIORES.map((m) => m.nombre));
const vecinos = [...lindes.entries()]
  .filter(([nombre]) => !nombresComarca.has(nombre))
  .map(([nombre, g]) => ({ nombre, anillos: trazar(g, TOLERANCIA_VECINOS, true) }))
  .filter((v) => v.anillos.length > 0);

/* ------------------------------------------------------------------ */
/* Ríos                                                                 */
/* ------------------------------------------------------------------ */

function lineasDe(g) {
  if (g.type === 'LineString') return [g.coordinates];
  if (g.type === 'MultiLineString') return g.coordinates;
  return [];
}

/** Une los tramos cuyos extremos se tocan, para que el río no salga a trozos. */
function unir(tramos) {
  const cerca = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  const lista = tramos.map((t) => [...t]);
  let cambio = true;
  while (cambio) {
    cambio = false;
    for (let i = 0; i < lista.length && !cambio; i++) {
      for (let j = 0; j < lista.length && !cambio; j++) {
        if (i === j) continue;
        const a = lista[i], b = lista[j];
        let unido = null;
        if (cerca(a.at(-1), b[0])) unido = [...a, ...b.slice(1)];
        else if (cerca(a.at(-1), b.at(-1))) unido = [...a, ...b.slice(0, -1).reverse()];
        else if (cerca(a[0], b.at(-1))) unido = [...b, ...a.slice(1)];
        else if (cerca(a[0], b[0])) unido = [...a.slice().reverse(), ...b.slice(1)];
        if (unido) {
          lista.splice(Math.max(i, j), 1);
          lista.splice(Math.min(i, j), 1, unido);
          cambio = true;
        }
      }
    }
  }
  return lista;
}

const RIOS = [
  { nombre: 'Río Almanzora', ficheros: ['Río Almanzora.json'] },
  { nombre: 'Río Antas', ficheros: ['Río Antas.json'] },
  { nombre: 'Río Aguas', ficheros: ['aguas-Río_Aguas.json', 'aguas-Rio_Aguas__Turre.json', 'aguas-Rio_Aguas__Mojácar.json'] },
];

const rios = RIOS.map(({ nombre, ficheros }) => {
  const vistos = new Set();
  const tramos = [];
  for (const f of ficheros) {
    const ruta = join(CARPETA, 'rios', f);
    if (!existsSync(ruta)) continue;
    for (const e of leer(ruta)) {
      if (e.category !== 'waterway' || vistos.has(e.osm_id)) continue;
      vistos.add(e.osm_id);
      for (const linea of lineasDe(e.geojson)) {
        // Sólo lo que cae en el lienzo: el Almanzora nace en Granada.
        let tramo = [];
        for (const p of linea.map(proyectar)) {
          if (p[0] >= -4 && p[0] <= ANCHO + 4 && p[1] >= -4 && p[1] <= ALTO + 4) tramo.push(p);
          else if (tramo.length) { tramos.push(tramo); tramo = []; }
        }
        if (tramo.length > 1) tramos.push(tramo);
      }
    }
  }
  const lineas = unir(tramos)
    .map((t) => simplificar(t, 0.9))
    .filter((t) => t.length > 1)
    .sort((a, b) => b.length - a.length);
  return { nombre, d: lineas.map((t) => `M${t.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}`).join('') };
}).filter((r) => r.d);

/* ------------------------------------------------------------------ */
/* Relieve                                                              */
/* ------------------------------------------------------------------ */

const teselas = new Map();
async function cargarTesela(lat, lon) {
  const clave = `${lat},${lon}`;
  if (teselas.has(clave)) return teselas.get(clave);
  const ns = lat >= 0 ? `N${String(lat).padStart(2, '0')}` : `S${String(-lat).padStart(2, '0')}`;
  const eo = lon >= 0 ? `E${String(lon).padStart(3, '0')}` : `W${String(-lon).padStart(3, '0')}`;
  const ruta = join(CARPETA, `Copernicus_DSM_COG_30_${ns}_00_${eo}_00_DEM.tif`);
  let tesela = null;
  if (existsSync(ruta)) {
    const { data, info } = await sharp(ruta, { limitInputPixels: false }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
    const todo = new Float32Array(data.buffer, data.byteOffset, data.length / 4);
    const z = new Float32Array(info.width * info.height);
    for (let i = 0; i < z.length; i++) z[i] = todo[i * info.channels];
    tesela = { z, ancho: info.width, alto: info.height, lat, lon };
  } else {
    console.warn('Falta la tesela', ruta, '— se toma como mar');
  }
  teselas.set(clave, tesela);
  return tesela;
}

function cota(lat, lon) {
  const t = teselas.get(`${Math.floor(lat)},${Math.floor(lon)}`);
  if (!t) return 0;
  const fx = (lon - t.lon) * (t.ancho - 1);
  const fy = (t.lat + 1 - lat) * (t.alto - 1);
  const x0 = Math.max(0, Math.min(t.ancho - 2, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(t.alto - 2, Math.floor(fy)));
  const dx = fx - x0, dy = fy - y0;
  const v = (x, y) => t.z[y * t.ancho + x];
  return (
    v(x0, y0) * (1 - dx) * (1 - dy) + v(x0 + 1, y0) * dx * (1 - dy) +
    v(x0, y0 + 1) * (1 - dx) * dy + v(x0 + 1, y0 + 1) * dx * dy
  );
}

for (let lat = Math.floor(latMin); lat <= Math.floor(latMax); lat++) {
  for (let lon = Math.floor(lonMin); lon <= Math.floor(lonMax); lon++) await cargarTesela(lat, lon);
}

/*
  Sombreado del relieve: luz del noroeste, como en los mapas topográficos, y
  el relieve exagerado un poco para que se lea a este tamaño. Sale SÓLO como
  sombra, un color fijo con más o menos transparencia: así sirve igual sobre el
  papel claro que sobre el fondo oscuro, y pesa poco. Con luz blanca y sombra
  negra alternando, cada píxel cambiaba de color y la imagen no bajaba de
  ochocientos kilobytes.

  El llano lleva ya un poco de sombra y las laderas al sol ninguna: así las
  caras iluminadas se leen más claras que el llano sin tener que pintarlas.
*/
const PIXELES_POR_UNIDAD = 1;
const W = Math.round(ANCHO * PIXELES_POR_UNIDAD), H = Math.round(ALTO * PIXELES_POR_UNIDAD);
const Z = new Float32Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const [lon, lat] = desproyectar((x + 0.5) / PIXELES_POR_UNIDAD, (y + 0.5) / PIXELES_POR_UNIDAD);
    Z[y * W + x] = cota(lat, lon);
  }
}
/*
  Un suavizado antes de sombrear: a este tamaño el detalle de noventa metros
  es grano, no relieve, y debajo del tiempo estorba. Gaussiano separable.
*/
function suavizar(datos, sigma) {
  const radio = Math.ceil(sigma * 2.5);
  const nucleo = Array.from({ length: radio * 2 + 1 }, (_, i) => Math.exp(-((i - radio) ** 2) / (2 * sigma * sigma)));
  const suma = nucleo.reduce((a, b) => a + b, 0);
  const pasada = (origen, destino, dx, dy) => {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let acc = 0;
        for (let j = -radio; j <= radio; j++) {
          const xx = Math.min(W - 1, Math.max(0, x + j * dx)), yy = Math.min(H - 1, Math.max(0, y + j * dy));
          acc += origen[yy * W + xx] * nucleo[j + radio];
        }
        destino[y * W + x] = acc / suma;
      }
    }
  };
  const intermedio = new Float32Array(datos.length);
  pasada(datos, intermedio, 1, 0);
  pasada(intermedio, datos, 0, 1);
}
suavizar(Z, 1.6);

const celda = METROS_POR_UNIDAD / PIXELES_POR_UNIDAD;
const EXAGERACION = 1.5;
const AZIMUT = (315 * Math.PI) / 180, CENIT = (50 * Math.PI) / 180;
const plano = Math.cos(CENIT);
const rgba = Buffer.alloc(W * H * 4);
const z = (x, y) => Z[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (z(x, y) <= 0.5 && z(x - 1, y) <= 0.5 && z(x + 1, y) <= 0.5) continue; // mar
    // Horn
    const a = z(x - 1, y - 1), b = z(x, y - 1), c = z(x + 1, y - 1);
    const d = z(x - 1, y), f = z(x + 1, y);
    const g = z(x - 1, y + 1), h = z(x, y + 1), ii = z(x + 1, y + 1);
    const dzdx = ((c + 2 * f + ii) - (a + 2 * d + g)) / (8 * celda) * EXAGERACION;
    const dzdy = ((g + 2 * h + ii) - (a + 2 * b + c)) / (8 * celda) * EXAGERACION;
    const pendiente = Math.atan(Math.hypot(dzdx, dzdy));
    const orientacion = Math.atan2(dzdy, -dzdx);
    const luz =
      Math.cos(CENIT) * Math.cos(pendiente) +
      Math.sin(CENIT) * Math.sin(pendiente) * Math.cos(AZIMUT - Math.PI / 2 - orientacion);
    const sombra = Math.max(0, Math.min(0.72, (plano + 0.05 - luz) * 1.3));
    rgba[i + 3] = Math.round(sombra * 255);
  }
}
for (let i = 0; i < W * H; i++) {
  rgba[i * 4] = 30; rgba[i * 4 + 1] = 34; rgba[i * 4 + 2] = 46;
}
mkdirSync(join(RAIZ, 'public/mapas'), { recursive: true });
const RELIEVE = 'public/mapas/levante-relieve.webp';
await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
  .webp({ quality: 60, alphaQuality: 55, effort: 6 })
  .toFile(join(RAIZ, RELIEVE));

/*
  Curvas de nivel cada 300 metros, para dar textura a las sierras. Cuadrados
  en marcha sobre una rejilla más gruesa que el sombreado: una curva no
  necesita noventa metros de detalle, y así pesa poco.
*/
const PASO_CURVAS = 4;
const CW = Math.floor(W / PASO_CURVAS), CH = Math.floor(H / PASO_CURVAS);
const zc = (x, y) => Z[Math.min(H - 1, y * PASO_CURVAS) * W + Math.min(W - 1, x * PASO_CURVAS)];
function curvas(nivel) {
  const segmentos = [];
  const interp = (x0, y0, v0, x1, y1, v1) => {
    const t = (nivel - v0) / (v1 - v0);
    return [(x0 + t * (x1 - x0)) * PASO_CURVAS / PIXELES_POR_UNIDAD, (y0 + t * (y1 - y0)) * PASO_CURVAS / PIXELES_POR_UNIDAD];
  };
  for (let y = 0; y < CH - 1; y++) {
    for (let x = 0; x < CW - 1; x++) {
      const v0 = zc(x, y), v1 = zc(x + 1, y), v2 = zc(x + 1, y + 1), v3 = zc(x, y + 1);
      const caso = (v0 >= nivel ? 8 : 0) | (v1 >= nivel ? 4 : 0) | (v2 >= nivel ? 2 : 0) | (v3 >= nivel ? 1 : 0);
      if (caso === 0 || caso === 15) continue;
      const arriba = () => interp(x, y, v0, x + 1, y, v1);
      const derecha = () => interp(x + 1, y, v1, x + 1, y + 1, v2);
      const abajo = () => interp(x, y + 1, v3, x + 1, y + 1, v2);
      const izquierda = () => interp(x, y, v0, x, y + 1, v3);
      const tabla = {
        1: [[izquierda, abajo]], 2: [[abajo, derecha]], 3: [[izquierda, derecha]], 4: [[arriba, derecha]],
        5: [[izquierda, arriba], [abajo, derecha]], 6: [[arriba, abajo]], 7: [[izquierda, arriba]],
        8: [[izquierda, arriba]], 9: [[arriba, abajo]], 10: [[izquierda, abajo], [arriba, derecha]],
        11: [[arriba, derecha]], 12: [[izquierda, derecha]], 13: [[abajo, derecha]], 14: [[izquierda, abajo]],
      };
      for (const [p, q] of tabla[caso]) segmentos.push([p(), q()]);
    }
  }
  const lineas = unir(segmentos).map((l) => simplificar(l, 1.3)).filter((l) => l.length > 6);
  return lineas.map((l) => `M${l.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}`).join('');
}
const CURVAS = [300, 600, 900].map((nivel) => ({ nivel, d: curvas(nivel) })).filter((c) => c.d);

/* ------------------------------------------------------------------ */
/* Rótulos de contexto                                                  */
/* ------------------------------------------------------------------ */

const lugar = (texto, lon, lat, tipo) => {
  const [x, y] = proyectar([lon, lat]);
  return { texto, x: Math.round(x), y: Math.round(y), tipo };
};
const LUGARES = [
  lugar('Mar Mediterráneo', -1.70, 37.04, 'mar'),
  lugar('Región de Murcia', -1.655, 37.505, 'region'),
  lugar('Sierra Cabrera', -2.02, 37.05, 'sierra'),
  lugar('Sierra de los Filabres', -2.115, 37.275, 'sierra'),
  lugar('Sierra Almagrera', -1.76, 37.28, 'sierra'),
].filter((l) => l.x > 0 && l.x < ANCHO && l.y > 0 && l.y < ALTO);

/* ------------------------------------------------------------------ */
/* El fichero de datos                                                  */
/* ------------------------------------------------------------------ */

const trazoDe = (anillos) => anillos.map(anilloATrazo).join('');
const filas = municipios.map((m) => {
  const etiqueta = m.etiqueta ? `, etiqueta: { x: ${m.etiqueta.x}, y: ${m.etiqueta.y}, ancla: '${m.etiqueta.ancla}' }` : '';
  const [nx, ny] = proyectar([m.lon, m.lat]);
  return `  { codigo: '${m.codigo}', lat: ${m.lat}, lon: ${m.lon}, nombre: '${m.nombre}', cx: ${n(m.cx)}, cy: ${n(m.cy)}, nucleo: { x: ${n(nx)}, y: ${n(ny)} }${etiqueta}, d: '${trazoDe(m.anillos)}' },`;
});

const salida = `/**
 * Los catorce municipios del Levante almeriense, con su geometría real, y lo
 * que los rodea: los términos vecinos, los ríos, las curvas de nivel.
 *
 * ESTE FICHERO SE GENERA con \`scripts/dibujar-levante.mjs\`, que explica de
 * dónde sale cada cosa: las lindes, de OpenStreetMap; el relieve, del modelo
 * Copernicus GLO-90. Corregirlo a mano se pierde la próxima vez que se genere;
 * lo que haya que cambiar, en el guion.
 *
 * El \`codigo\` es el del INE. Las coordenadas \`lat\`/\`lon\` son las del núcleo
 * y son las que se usan para pedir la predicción: salieron del geocodificador
 * de Open-Meteo comprobadas una a una («Los Gallardos» devolvía primero un
 * homónimo de Granada), y el guion las conserva tal cual.
 */

export interface MunicipioMapa {
  /** Código INE. */
  codigo: string;
  /** Coordenadas del núcleo, para pedir la predicción. */
  lat: number;
  lon: number;
  nombre: string;
  /** Trazado SVG en el lienzo de VISTA. */
  d: string;
  /**
   * Dónde va el dato: el punto de dentro más alejado de cualquier linde (el
   * «polo de inaccesibilidad»), que es donde el término es más ancho. El
   * centroide de un término con forma de gancho puede caer fuera de él.
   */
  cx: number;
  cy: number;
  /** El núcleo en el lienzo. */
  nucleo: { x: number; y: number };
  /**
   * Etiqueta fuera del término, con una guía. Sólo Garrucha: dos kilómetros
   * de costa en los que no cabe su nombre.
   */
  etiqueta?: { x: number; y: number; ancla: 'start' | 'middle' | 'end' };
}

/** Lienzo al que están proyectados los trazados. */
export const VISTA = { ancho: ${ANCHO}, alto: ${ALTO} };

/** El sombreado del relieve, que cubre el lienzo entero. */
export const RELIEVE = '/${RELIEVE.replace(/^public\//, '')}';

export const MUNICIPIOS_LEVANTE: MunicipioMapa[] = [
${filas.join('\n')}
];

/** Índice por código. */
export const POR_CODIGO = new Map(MUNICIPIOS_LEVANTE.map((m) => [m.codigo, m]));

/** La tierra de alrededor, de otros municipios y de Murcia, en un solo trazado. */
export const VECINOS = '${vecinos.map((v) => trazoDe(v.anillos)).join('')}';

/** Los ríos que cruzan la comarca. Casi siempre secos: se dibujan finos. */
export const RIOS: Array<{ nombre: string; d: string }> = ${JSON.stringify(rios, null, 2).replace(/"/g, "'")};

/** Curvas de nivel cada trescientos metros. */
export const CURVAS: Array<{ nivel: number; d: string }> = ${JSON.stringify(CURVAS).replace(/"/g, "'")};

/** Rótulos de orientación: el mar, Murcia, las sierras. */
export const LUGARES: Array<{ texto: string; x: number; y: number; tipo: 'mar' | 'region' | 'sierra' }> = ${JSON.stringify(LUGARES, null, 2).replace(/"/g, "'")};
`;

writeFileSync(join(RAIZ, 'src/data/levante.ts'), salida);
console.log(`Lienzo ${ANCHO}×${ALTO} (${METROS_POR_UNIDAD.toFixed(0)} m por unidad)`);
console.log(`levante.ts: ${(salida.length / 1024).toFixed(1)} KB · municipios ${filas.join('').length} · vecinos ${vecinos.map((v) => trazoDe(v.anillos)).join('').length} · ríos ${rios.map((r) => r.d.length).join('/')} · curvas ${CURVAS.map((c) => c.d.length).join('/')}`);
console.log(`Relieve ${W}×${H}`);
