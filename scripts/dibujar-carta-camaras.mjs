/**
 * Dibuja la carta de un municipio con cámaras para su bloque en /tiempo:
 * Vera, Mojácar o Pulpí (ver ZONAS).
 *
 *   node scripts/dibujar-carta-camaras.mjs ZONA CARPETA [vista-previa.svg]
 *
 * Como el mapa de la comarca (dibujar-levante.mjs), no corre al compilar: se
 * corre a mano y lo que sale (src/data/mapaVera.ts, mapaMojacar.ts, mapaPulpi.ts)
 * se guarda en el repositorio. CARPETA es la de los datos bajados una vez
 * (~/Documentos/datos-mapa-levante en el PC de la redacción, con su LEEME):
 *
 * - `lindes/*.json` y `rios/*.json`, los mismos del mapa de la comarca.
 * - Las teselas Copernicus GLO-90, también las mismas.
 * - `<zona>/osm-<zona>.json`: lo que el mapa de la comarca no necesitaba y
 *   una carta a esta escala sí. Una consulta a Overpass (el texto va en el
 *   LEEME): carreteras de autovía a terciaria, casco urbano
 *   (`landuse=residential`), playas, agua y humedales.
 * - `<zona>/osm-<zona>-calles.json`: las calles, de las que sale el casco.
 *
 * Licencias: OpenStreetMap (ODbL) y Copernicus DEM GLO-90 (© DLR y Airbus,
 * distribuido por la ESA). Las dos piden atribución, que va al pie del bloque.
 *
 * El segundo argumento, si se da, escribe además un SVG suelto con colores
 * fijos para mirar el resultado sin compilar la web.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cargarCotas } from './lib/cotas-copernicus.mjs';

/*
  Cada carta: el municipio que va en cal (los demás, en esparto), el
  recuadro, los ficheros de OpenStreetMap, los ríos y el nombre de lo que sale.

  Vera entera, con el casco a la izquierda y la costa en el centro, y mar de
  sobra a la derecha: ahí van las tarjetas de las cámaras de la playa. Por
  abajo entra Garrucha, que es lo que se ve desde el paseo marítimo; por
  arriba, la AP-7.

  Mojácar: el pueblo en su cerro y la playa, con la desembocadura del río
  Aguas y el sur de Garrucha arriba y Turre al oeste; el mar, otra vez a la
  derecha, para las tarjetas.

  Pulpí: el pueblo arriba a la izquierda, tierra adentro, y su costa de San
  Juan de los Terreros a la cala de los Cocedores, en la raya con Murcia; a
  la derecha asoma Águilas. El mar queda abajo a la derecha: ahí va la
  tarjeta de la cámara.
*/
const ZONAS = {
  vera: {
    nombre: 'Vera',
    recuadro: { lonMin: -1.915, lonMax: -1.705, latMin: 37.166, latMax: 37.268 },
    osm: 'vera/osm-vera.json',
    calles: 'vera/osm-vera-calles.json',
    rios: ['Río Antas'],
    equidistancia: 20,
    salida: 'mapaVera',
  },
  mojacar: {
    nombre: 'Mojácar',
    recuadro: { lonMin: -1.945, lonMax: -1.735, latMin: 37.081, latMax: 37.183 },
    osm: 'mojacar/osm-mojacar.json',
    calles: 'mojacar/osm-mojacar-calles.json',
    rios: ['aguas-Río_Aguas'],
    /* La sierra Cabrera pasa de 900 m: cada 20 m sería un borrón. */
    equidistancia: 40,
    salida: 'mapaMojacar',
  },
  pulpi: {
    nombre: 'Pulpí',
    recuadro: { lonMin: -1.8, lonMax: -1.555, latMin: 37.31, latMax: 37.43 },
    osm: 'pulpi/osm-pulpi.json',
    calles: 'pulpi/osm-pulpi-calles.json',
    rios: [],
    equidistancia: 20,
    salida: 'mapaPulpi',
  },
};

const ZONA = ZONAS[process.argv[2]];
const CARPETA = process.argv[3];
const PREVIA = process.argv[4];
if (!ZONA || !CARPETA) {
  console.error(`Uso: node scripts/dibujar-carta-camaras.mjs ${Object.keys(ZONAS).join('|')} CARPETA [vista-previa.svg]`);
  process.exit(1);
}
const RAIZ = new URL('..', import.meta.url).pathname;
const leer = (ruta) => JSON.parse(readFileSync(ruta, 'utf8'));

/* ------------------------------------------------------------------ */
/* El recuadro y la proyección                                          */
/* ------------------------------------------------------------------ */

const { lonMin, lonMax, latMin, latMax } = ZONA.recuadro;
const k = Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
const ANCHO = 1000;
const ESCALA = ANCHO / ((lonMax - lonMin) * k);
const ALTO = Math.round((latMax - latMin) * ESCALA);
const METROS_POR_UNIDAD = ((lonMax - lonMin) * k * 111_320) / ANCHO;
const proyectar = ([lon, lat]) => [(lon - lonMin) * k * ESCALA, (latMax - lat) * ESCALA];
const desproyectar = (x, y) => [lonMin + x / (k * ESCALA), latMax - y / ESCALA];

/* ------------------------------------------------------------------ */
/* Geometría                                                            */
/* ------------------------------------------------------------------ */

const n = (v) => {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};
const linea = (p) => `M${p.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}`;
const anillo = (p) => `${linea(p)}Z`;

/** Douglas-Peucker. */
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

/** Recorta un anillo al lienzo, con margen (Sutherland-Hodgman). */
function recortar(puntos, margen = 8) {
  const dentro = [(p) => p[0] >= -margen, (p) => p[0] <= ANCHO + margen, (p) => p[1] >= -margen, (p) => p[1] <= ALTO + margen];
  const valor = [[0, -margen], [0, ANCHO + margen], [1, -margen], [1, ALTO + margen]];
  let salida = puntos;
  for (let e = 0; e < 4; e++) {
    const entrada = salida;
    salida = [];
    const [eje, v] = valor[e];
    const corte = (a, b) => {
      const t = (v - a[eje]) / (b[eje] - a[eje]);
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    };
    for (let i = 0; i < entrada.length; i++) {
      const actual = entrada[i], previo = entrada[(i + entrada.length - 1) % entrada.length];
      if (dentro[e](actual)) {
        if (!dentro[e](previo)) salida.push(corte(previo, actual));
        salida.push(actual);
      } else if (dentro[e](previo)) salida.push(corte(previo, actual));
    }
    if (!salida.length) return [];
  }
  return salida;
}

const areaConSigno = (p) => {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]);
  return s / 2;
};
const area = (p) => Math.abs(areaConSigno(p));
/*
  Todas en el mismo sentido de giro. Van muchas superficies en un solo trazo,
  y con la regla de relleno de SVG una que gire al revés dentro de otra la
  vacía: el casco de Vera salía hueco porque un barrio de dentro giraba al
  contrario que el polígono del pueblo.
*/
const mismoGiro = (p) => (areaConSigno(p) < 0 ? [...p].reverse() : p);

const enLienzo = ([x, y], m = 8) => x >= -m && x <= ANCHO + m && y >= -m && y <= ALTO + m;

/** Parte una línea en los tramos que caen en el lienzo. */
function tramosDentro(puntos) {
  const tramos = [];
  let actual = [];
  for (const p of puntos) {
    if (enLienzo(p)) actual.push(p);
    else if (actual.length) { tramos.push(actual); actual = []; }
  }
  if (actual.length > 1) tramos.push(actual);
  return tramos.filter((t) => t.length > 1);
}

/**
 * Empalma los tramos que se tocan por los extremos. Con un índice por
 * extremo, porque las curvas de nivel salen a miles de trocitos y buscar
 * pareja uno contra todos no acaba.
 */
function empalmar(tramos, tolerancia = 0.01) {
  const clave = ([x, y]) => `${Math.round(x / tolerancia)}|${Math.round(y / tolerancia)}`;
  const lista = tramos.map((t) => ({ p: [...t], vivo: true }));
  const porExtremo = new Map();
  const apuntar = (t) => {
    for (const extremo of [t.p[0], t.p.at(-1)]) {
      const c = clave(extremo);
      if (!porExtremo.has(c)) porExtremo.set(c, new Set());
      porExtremo.get(c).add(t);
    }
  };
  const quitar = (t) => {
    for (const extremo of [t.p[0], t.p.at(-1)]) porExtremo.get(clave(extremo))?.delete(t);
  };
  lista.forEach(apuntar);
  for (const t of lista) {
    if (!t.vivo) continue;
    let crece = true;
    while (crece) {
      crece = false;
      for (const lado of ['fin', 'inicio']) {
        const extremo = lado === 'fin' ? t.p.at(-1) : t.p[0];
        const otros = porExtremo.get(clave(extremo));
        const otro = otros && [...otros].find((o) => o !== t && o.vivo);
        if (!otro) continue;
        quitar(t);
        quitar(otro);
        otro.vivo = false;
        const encajaPorInicio = clave(otro.p[0]) === clave(extremo);
        const pegado = encajaPorInicio ? otro.p : [...otro.p].reverse();
        t.p = lado === 'fin' ? [...t.p, ...pegado.slice(1)] : [...pegado.reverse(), ...t.p.slice(1)];
        apuntar(t);
        crece = true;
        break;
      }
    }
  }
  return lista.filter((t) => t.vivo).map((t) => t.p);
}

const poligonos = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);

/** Los anillos exteriores e interiores de un GeoJSON, proyectados y recortados. */
function anillosDe(geojson, tolerancia, areaMinima = 0.5) {
  const salida = [];
  for (const poligono of poligonos(geojson)) {
    for (const a of poligono) {
      const p = simplificar(recortar(a.map(proyectar)), tolerancia);
      if (p.length >= 3 && area(p) > areaMinima) salida.push(p);
    }
  }
  return salida;
}

/* ------------------------------------------------------------------ */
/* Tierra: el municipio y sus vecinos                                   */
/* ------------------------------------------------------------------ */

const lindes = readdirSync(join(CARPETA, 'lindes'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => leer(join(CARPETA, 'lindes', f)));

const municipios = lindes
  .map((l) => ({ nombre: l.nombre ?? l.display?.split(',')[0], anillos: anillosDe(l.geojson, 0.35) }))
  .filter((m) => m.anillos.length);
const termino = municipios.find((m) => m.nombre === ZONA.nombre);
if (!termino) throw new Error(`Falta la linde de ${ZONA.nombre}`);
const vecinos = municipios.filter((m) => m !== termino);

/* ------------------------------------------------------------------ */
/* Lo de OpenStreetMap                                                  */
/* ------------------------------------------------------------------ */

const osm = leer(join(CARPETA, ZONA.osm)).elements;
const geometria = (e) => (e.geometry ?? []).map((p) => proyectar([p.lon, p.lat]));
/** Los anillos de una relación multipolígono, empalmando sus miembros exteriores. */
const anillosDeRelacion = (e) =>
  empalmar(
    (e.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry.map((p) => proyectar([p.lon, p.lat]))),
    0.05,
  ).filter((p) => p.length > 3);

function superficies(filtro, tolerancia, areaMinima) {
  const salida = [];
  for (const e of osm) {
    if (!filtro(e.tags ?? {})) continue;
    const anillos = e.type === 'relation' ? anillosDeRelacion(e) : [geometria(e)];
    for (const a of anillos) {
      if (a.length < 4) continue;
      const p = simplificar(recortar(a), tolerancia);
      if (p.length >= 3 && area(p) >= areaMinima) salida.push({ p: mismoGiro(p), nombre: e.tags?.name });
    }
  }
  return salida;
}

// Un hueco de 20 unidades son unos 7.000 m²: menos que eso, a esta escala, es una mancha.
const casco = superficies((t) => t.landuse === 'residential', 0.5, 20);
const playas = superficies((t) => t.natural === 'beach', 0.4, 4);
const humedales = superficies((t) => t.natural === 'wetland', 0.4, 6);
// Las balsas de riego por debajo de 8 unidades (unos 2.800 m²) eran puntitos sueltos.
const agua = superficies((t) => t.natural === 'water', 0.3, 8);

const RANGO_VIA = { motorway: 'autovia', trunk: 'autovia', primary: 'nacional', secondary: 'comarcal', tertiary: 'camino' };
const vias = {};
for (const e of osm) {
  const rango = RANGO_VIA[e.tags?.highway];
  if (!rango || e.type !== 'way') continue;
  (vias[rango] ??= []).push(...tramosDentro(geometria(e)));
}
const trazoVias = Object.fromEntries(
  Object.entries(vias).map(([rango, tramos]) => [
    rango,
    empalmar(tramos, 0.05)
      .map((t) => simplificar(t, rango === 'camino' ? 0.9 : 0.6))
      .filter((t) => t.length > 1 && (rango !== 'camino' || t.length > 2))
      .map(linea)
      .join(''),
  ]),
);

/* Los ríos: el Antas, que desemboca en la laguna de Puerto Rey; el de Aguas, al norte de la playa de Mojácar. */
const rios = (() => {
  const tramos = [];
  for (const e of ZONA.rios.flatMap((rio) => leer(join(CARPETA, 'rios', `${rio}.json`)))) {
    if (e.category !== 'waterway') continue;
    const g = e.geojson;
    const lineas = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const l of lineas) tramos.push(...tramosDentro(l.map(proyectar)));
  }
  return empalmar(tramos, 0.05).map((t) => simplificar(t, 0.6)).sort((a, b) => b.length - a.length);
})();

/* ------------------------------------------------------------------ */
/* El casco: la mancha urbana                                           */
/* ------------------------------------------------------------------ */

/*
  En OpenStreetMap el casco de Vera no está dibujado como zona urbana (ni
  buena parte del de Mojácar): están
  sus calles y alguna manzana suelta. Así que la mancha se saca de las calles,
  como generalizan el casco los mapas impresos: una franja de unos 45 m a cada
  lado de cada calle, se cierran los huecos entre manzanas y se traza el
  contorno. Las calles van aparte (<zona>/osm-<zona>-calles.json, otra
  consulta a Overpass que también está en el LEEME).
*/
const MALLA = 2;
const MW = Math.ceil(ANCHO / MALLA) + 1, MH = Math.ceil(ALTO / MALLA) + 1;
function manchaUrbana() {
  const lleno = new Uint8Array(MW * MH);
  const radio = 45 / METROS_POR_UNIDAD / MALLA;
  const marcar = (x, y) => {
    const ci = x / MALLA, cj = y / MALLA;
    for (let j = Math.floor(cj - radio); j <= Math.ceil(cj + radio); j++) {
      for (let i = Math.floor(ci - radio); i <= Math.ceil(ci + radio); i++) {
        if (i < 0 || j < 0 || i >= MW || j >= MH) continue;
        if ((i - ci) ** 2 + (j - cj) ** 2 <= radio * radio) lleno[j * MW + i] = 1;
      }
    }
  };
  for (const e of leer(join(CARPETA, ZONA.calles)).elements) {
    if (!['residential', 'living_street', 'pedestrian'].includes(e.tags?.highway)) continue;
    const p = geometria(e);
    for (let t = 1; t < p.length; t++) {
      const [ax, ay] = p[t - 1], [bx, by] = p[t];
      const pasos = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (MALLA / 2)));
      for (let s = 0; s <= pasos; s++) marcar(ax + ((bx - ax) * s) / pasos, ay + ((by - ay) * s) / pasos);
    }
  }
  // Cierre morfológico: crecer y menguar lo mismo tapa los patios entre calles.
  const crecer = (entrada, r, valor) => {
    const salida = new Uint8Array(entrada.length).fill(1 - valor);
    for (let j = 0; j < MH; j++) {
      for (let i = 0; i < MW; i++) {
        if (entrada[j * MW + i] !== valor) continue;
        for (let dj = -r; dj <= r; dj++) {
          for (let di = -r; di <= r; di++) {
            const ii = i + di, jj = j + dj;
            if (ii >= 0 && jj >= 0 && ii < MW && jj < MH && di * di + dj * dj <= r * r) salida[jj * MW + ii] = valor;
          }
        }
      }
    }
    return salida;
  };
  const cerrado = crecer(crecer(lleno, 3, 1), 3, 0);
  const campo = new Float32Array(MW * MH);
  for (let q = 0; q < campo.length; q++) campo[q] = cerrado[q];
  return contornos(campo, MW, MH, MALLA, 0.5)
    .filter((l) => l.length > 6)
    .map((l) => simplificar(l, 0.6))
    .filter((l) => l.length >= 4 && area(l) >= 60);
}

/** Cuadrados en marcha sobre una rejilla: las líneas donde `campo` cruza `nivel`. */
function contornos(campo, w, h, paso, nivel) {
  const segmentos = [];
  const v = (i, j) => campo[j * w + i];
  for (let j = 0; j < h - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const v0 = v(i, j), v1 = v(i + 1, j), v2 = v(i + 1, j + 1), v3 = v(i, j + 1);
      const caso = (v0 >= nivel ? 8 : 0) | (v1 >= nivel ? 4 : 0) | (v2 >= nivel ? 2 : 0) | (v3 >= nivel ? 1 : 0);
      if (caso === 0 || caso === 15) continue;
      const corte = (x0, y0, a, x1, y1, b) => {
        const t = (nivel - a) / (b - a);
        return [(x0 + t * (x1 - x0)) * paso, (y0 + t * (y1 - y0)) * paso];
      };
      const arriba = () => corte(i, j, v0, i + 1, j, v1);
      const derecha = () => corte(i + 1, j, v1, i + 1, j + 1, v2);
      const abajo = () => corte(i, j + 1, v3, i + 1, j + 1, v2);
      const izquierda = () => corte(i, j, v0, i, j + 1, v3);
      const tabla = {
        1: [[izquierda, abajo]], 2: [[abajo, derecha]], 3: [[izquierda, derecha]], 4: [[arriba, derecha]],
        5: [[izquierda, arriba], [abajo, derecha]], 6: [[arriba, abajo]], 7: [[izquierda, arriba]],
        8: [[izquierda, arriba]], 9: [[arriba, abajo]], 10: [[izquierda, abajo], [arriba, derecha]],
        11: [[arriba, derecha]], 12: [[izquierda, derecha]], 13: [[abajo, derecha]], 14: [[izquierda, abajo]],
      };
      for (const [p, q] of tabla[caso]) segmentos.push([p(), q()]);
    }
  }
  return empalmar(segmentos, 0.001);
}
const mancha = manchaUrbana().map(mismoGiro);

/* ------------------------------------------------------------------ */
/* Relieve: curvas de nivel                                             */
/* ------------------------------------------------------------------ */

const cota = await cargarCotas(CARPETA, { latMin, latMax, lonMin, lonMax });

/*
  Una rejilla de dos unidades (unos 37 m), algo más fina que los 90 m del
  modelo, suavizada para que las curvas salgan como las dibujaría un
  cartógrafo y no en escalera.
*/
const PASO = 2;
const W = Math.ceil(ANCHO / PASO) + 1, H = Math.ceil(ALTO / PASO) + 1;
let Z = new Float32Array(W * H);
for (let j = 0; j < H; j++) {
  for (let i = 0; i < W; i++) {
    const [lon, lat] = desproyectar(i * PASO, j * PASO);
    Z[j * W + i] = Math.max(0, cota(lat, lon));
  }
}
function suavizar(datos, sigma) {
  const radio = Math.ceil(sigma * 2.5);
  const nucleo = Array.from({ length: radio * 2 + 1 }, (_, i) => Math.exp(-((i - radio) ** 2) / (2 * sigma * sigma)));
  const suma = nucleo.reduce((a, b) => a + b, 0);
  const pasada = (entrada, horizontal) => {
    const salida = new Float32Array(entrada.length);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        let s = 0;
        for (let t = -radio; t <= radio; t++) {
          const ii = horizontal ? Math.min(W - 1, Math.max(0, i + t)) : i;
          const jj = horizontal ? j : Math.min(H - 1, Math.max(0, j + t));
          s += entrada[jj * W + ii] * nucleo[t + radio];
        }
        salida[j * W + i] = s / suma;
      }
    }
    return salida;
  };
  return pasada(pasada(datos, true), false);
}
Z = suavizar(Z, 1.6);
const maxima = Z.reduce((a, b) => Math.max(a, b), 0);

function curvas(nivel) {
  return contornos(Z, W, H, PASO, nivel)
    .map((l) => simplificar(l, 0.7))
    .filter((l) => l.length > 4)
    .map(linea)
    .join('');
}

const EQUIDISTANCIA = ZONA.equidistancia;
const CURVAS = [];
for (let nivel = EQUIDISTANCIA; nivel < maxima; nivel += EQUIDISTANCIA) {
  const d = curvas(nivel);
  if (d) CURVAS.push({ nivel, maestra: nivel % (EQUIDISTANCIA * 5) === 0, d });
}

/* ------------------------------------------------------------------ */
/* El mar grabado: la costa y sus líneas de agua                        */
/* ------------------------------------------------------------------ */

/*
  Las cartas náuticas de antes dibujaban el mar con líneas paralelas a la
  costa, cada vez más separadas mar adentro. Se sacan de un mapa de
  distancias: la tierra se pinta en una rejilla (sharp convierte el SVG de
  las lindes en píxeles), se mide la distancia de cada punto de mar a la
  orilla y se trazan las curvas de igual distancia. La costa misma sale igual,
  de la orilla de esa rejilla, de una pieza y sin las lindes de por medio.
*/
const sharp = (await import('sharp')).default;
const RW = Math.ceil(ANCHO / MALLA) + 1, RH = Math.ceil(ALTO / MALLA) + 1;
const lienzoTierra = `<svg xmlns="http://www.w3.org/2000/svg" width="${RW}" height="${RH}" viewBox="${-MALLA / 2} ${-MALLA / 2} ${RW * MALLA} ${RH * MALLA}"><rect x="-10" y="-10" width="${RW * MALLA + 20}" height="${RH * MALLA + 20}" fill="#000"/><path d="${municipios.map((m) => m.anillos.map(anillo).join('')).join('')}" fill="#fff"/></svg>`;
const pixeles = await sharp(Buffer.from(lienzoTierra)).greyscale().raw().toBuffer();
const tierra = new Float32Array(RW * RH);
for (let q = 0; q < tierra.length; q++) tierra[q] = pixeles[q] / 255;

/** Distancia euclídea exacta a la celda de tierra más cercana (Felzenszwalb y Huttenlocher), en celdas. */
function distancias(esTierra, w, h) {
  const INF = 1e12;
  const f = new Float64Array(Math.max(w, h));
  const d = new Float64Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h));
  const z = new Float64Array(Math.max(w, h) + 1);
  const unaDimension = (largo) => {
    let j = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < largo; q++) {
      let s;
      while ((s = (f[q] + q * q - (f[v[j]] + v[j] * v[j])) / (2 * q - 2 * v[j])) <= z[j]) j--;
      j++; v[j] = q; z[j] = s; z[j + 1] = INF;
    }
    j = 0;
    for (let q = 0; q < largo; q++) {
      while (z[j + 1] < q) j++;
      d[q] = (q - v[j]) ** 2 + f[v[j]];
    }
  };
  const salida = new Float64Array(w * h);
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) f[j] = esTierra[j * w + i] >= 0.5 ? 0 : INF;
    unaDimension(h);
    for (let j = 0; j < h; j++) salida[j * w + i] = d[j];
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) f[i] = salida[j * w + i];
    unaDimension(w);
    for (let i = 0; i < w; i++) salida[j * w + i] = Math.sqrt(d[i]);
  }
  return salida;
}
const alMar = distancias(tierra, RW, RH);
const campoMar = new Float32Array(RW * RH);
for (let q = 0; q < campoMar.length; q++) campoMar[q] = alMar[q] * MALLA;

const COSTA = contornos(tierra, RW, RH, MALLA, 0.5)
  .map((l) => simplificar(l, 0.35))
  .filter((l) => l.length > 6)
  .map(linea)
  .join('');
/* Más juntas en la orilla y más abiertas mar adentro, como en un grabado. */
const DISTANCIAS_AGUA = [3, 7, 12, 18, 26, 36, 49, 65, 85, 110];
const LINEAS_DE_AGUA = DISTANCIAS_AGUA.map((metros) => ({
  distancia: metros,
  d: contornos(campoMar, RW, RH, MALLA, metros)
    .map((l) => simplificar(l, 0.5))
    .filter((l) => l.length > 4)
    .map(linea)
    .join(''),
}));

/* ------------------------------------------------------------------ */
/* Rótulos, retícula y escala                                           */
/* ------------------------------------------------------------------ */

/*
  La retícula de la carta: un minuto de arco en los bordes. Los minutos se
  rotulan cada dos para que no se amontonen.
*/
const minutos = (desde, hasta) => {
  const lista = [];
  for (let m = Math.ceil(desde * 60); m <= Math.floor(hasta * 60); m++) lista.push(m / 60);
  return lista;
};
const grados = (v) => {
  const a = Math.abs(v);
  const g = Math.floor(a + 1e-9);
  const m = Math.round((a - g) * 60);
  return `${g}°${String(m).padStart(2, '0')}′`;
};
const RETICULA = {
  meridianos: minutos(lonMin, lonMax).map((lon) => ({ x: Math.round(proyectar([lon, latMax])[0] * 10) / 10, rotulo: `${grados(lon)} O`, mayor: Math.round(Math.abs(lon) * 60) % 2 === 0 })),
  paralelos: minutos(latMin, latMax).map((lat) => ({ y: Math.round(proyectar([lonMin, lat])[1] * 10) / 10, rotulo: `${grados(lat)} N`, mayor: Math.round(lat * 60) % 2 === 0 })),
};

/* ------------------------------------------------------------------ */
/* Salida                                                               */
/* ------------------------------------------------------------------ */

const trazoDe = (lista) => lista.map((x) => anillo(x.p ?? x)).join('');
const AGUA_CON_NOMBRE = agua.filter((a) => a.nombre).map((a) => {
  const xs = a.p.map((q) => q[0]), ys = a.p.map((q) => q[1]);
  return { nombre: a.nombre, x: Math.round(((Math.min(...xs) + Math.max(...xs)) / 2) * 10) / 10, y: Math.round(((Math.min(...ys) + Math.max(...ys)) / 2) * 10) / 10 };
});

/*
  El marco va en un fichero aparte y pequeño: las tarjetas y las chinchetas
  solo necesitan saber dónde cae cada cámara, y así no arrastran el dibujo,
  que se carga después y solo si se llega al bloque.
*/
const marco = {
  VISTA: { ancho: ANCHO, alto: ALTO },
  PROYECCION: { lonMin, latMax, k, escala: ESCALA, metrosPorUnidad: Math.round(METROS_POR_UNIDAD * 1000) / 1000 },
};
writeFileSync(
  join(RAIZ, `src/data/${ZONA.salida}Marco.ts`),
  `/** El marco de la carta de ${ZONA.nombre} (src/data/${ZONA.salida}.ts). NO SE EDITA A MANO: sale de scripts/dibujar-carta-camaras.mjs. */
${Object.entries(marco)
  .map(([nombre, valor]) => `export const ${nombre} = ${JSON.stringify(valor)} as const;`)
  .join('\n')}

/** Dónde cae en la carta un punto [longitud, latitud], en unidades del viewBox. */
export function proyectar([lon, lat]: readonly [number, number]): [number, number] {
  return [(lon - PROYECCION.lonMin) * PROYECCION.k * PROYECCION.escala, (PROYECCION.latMax - lat) * PROYECCION.escala];
}
`,
);

const datos = {
  TERMINO: termino.anillos.map(anillo).join(''),
  VECINOS: vecinos.map((v) => v.anillos.map(anillo).join('')).join(''),
  TIERRA: municipios.map((m) => m.anillos.map(anillo).join('')).join(''),
  CASCO: trazoDe([...mancha, ...casco.map((c) => c.p)]),
  PLAYAS: trazoDe(playas),
  HUMEDALES: trazoDe(humedales),
  AGUA: trazoDe(agua),
  RIO: rios.map(linea).join(''),
  VIAS: trazoVias,
  CURVAS,
  COSTA,
  LINEAS_DE_AGUA,
  RETICULA,
  AGUA_CON_NOMBRE,
};

const ts = `/**
 * La carta de ${ZONA.nombre} del bloque de las cámaras (/tiempo). NO SE EDITA A MANO:
 * sale de scripts/dibujar-carta-camaras.mjs con los datos de ~/Documentos/datos-mapa-levante.
 *
 * Lindes, río, casco, playas, agua y carreteras: © colaboradores de
 * OpenStreetMap (ODbL). Curvas de nivel cada ${EQUIDISTANCIA} m: Copernicus DEM GLO-90,
 * © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018,
 * proporcionado bajo COPERNICUS por la Unión Europea y la ESA.
 */
${Object.entries(datos)
  .map(([nombre, valor]) => `export const ${nombre} = ${JSON.stringify(valor)} as const;`)
  .join('\n')}
`;
writeFileSync(join(RAIZ, `src/data/${ZONA.salida}.ts`), ts);
console.log(
  `${ZONA.salida}.ts: ${(ts.length / 1024).toFixed(1)} KB · ${ANCHO}×${ALTO} · ${METROS_POR_UNIDAD.toFixed(1)} m/u · ` +
    `curvas ${CURVAS.length} (hasta ${Math.round(maxima)} m, ${(CURVAS.reduce((s, c) => s + c.d.length, 0) / 1024).toFixed(1)} KB) · ` +
    `casco ${casco.length} · playas ${playas.length} · humedales ${humedales.length} · agua ${agua.length} · ` +
    `vías ${Object.entries(trazoVias).map(([r, d]) => `${r} ${(d.length / 1024).toFixed(1)} KB`).join(', ')}`,
);

if (PREVIA) {
  const curvasSvg = CURVAS.map((c) => `<path d="${c.d}" fill="none" stroke="#8c8a82" stroke-opacity="${c.maestra ? 0.7 : 0.35}" stroke-width="${c.maestra ? 0.9 : 0.5}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ANCHO} ${ALTO}" width="${ANCHO * 1.6}" height="${ALTO * 1.6}">
<rect width="100%" height="100%" fill="#c6dae3"/>
${LINEAS_DE_AGUA.map((l, i) => `<path d="${l.d}" fill="none" stroke="#3f86ba" stroke-opacity="${0.45 - i * 0.045}" stroke-width="0.6"/>`).join('')}
<path d="${datos.VECINOS}" fill="#e3e0d6"/>
<path d="${datos.TERMINO}" fill="#f6f7f4"/>
<clipPath id="t"><path d="${datos.TIERRA}"/></clipPath>
<g clip-path="url(#t)">${curvasSvg}</g>
<path d="${datos.CASCO}" fill="#b35e12" fill-opacity="0.16"/>
<path d="${datos.PLAYAS}" fill="#f2d79b"/>
<path d="${datos.HUMEDALES}" fill="#3f86ba" fill-opacity="0.18"/>
<path d="${datos.AGUA}" fill="#3f86ba" fill-opacity="0.6"/>
<path d="${datos.RIO}" fill="none" stroke="#3f86ba" stroke-width="1.4"/>
<path d="${trazoVias.camino ?? ''}" fill="none" stroke="#10141c" stroke-opacity="0.25" stroke-width="0.5"/>
<path d="${trazoVias.comarcal ?? ''}" fill="none" stroke="#10141c" stroke-opacity="0.5" stroke-width="0.9"/>
<path d="${trazoVias.nacional ?? ''}" fill="none" stroke="#10141c" stroke-opacity="0.6" stroke-width="1.3"/>
<path d="${trazoVias.autovia ?? ''}" fill="none" stroke="#10141c" stroke-width="2.4"/>
<path d="${trazoVias.autovia ?? ''}" fill="none" stroke="#f6f7f4" stroke-width="1"/>
<path d="${datos.TERMINO}" fill="none" stroke="#10141c" stroke-width="1" stroke-dasharray="5 3"/>
<path d="${COSTA}" fill="none" stroke="#10141c" stroke-opacity="0.8" stroke-width="0.9"/>
</svg>`;
  writeFileSync(PREVIA, svg);
  console.log('vista previa:', PREVIA);
}
