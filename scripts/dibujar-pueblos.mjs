/**
 * Dibuja la maqueta de papel de cada pueblo para la presentación de su sección
 * (/seccion/<pueblo>, 26-dic).
 *
 *   node scripts/dibujar-pueblos.mjs CARPETA [slug…]
 *
 * No corre al compilar: se corre a mano y lo que sale se guarda en el
 * repositorio, un fichero por pueblo en src/data/pueblos/mapas/. CARPETA es la
 * misma de `dibujar-levante.mjs` (~/Documentos/datos-mapa-levante), con dos cosas
 * más: `glo30/`, el Copernicus DEM a 30 m (cubo público `copernicus-dem-30m`), y
 * `rios-osm.json`, los ríos de OpenStreetMap (Overpass, `way[waterway=river]`).
 *
 * La idea: «el pueblo sale del plano». Alrededor, el terreno dibujado a línea,
 * como en un plano; dentro de la linde, el mismo terreno levantado en hojas de
 * papel. Las hojas son curvas de nivel de verdad y todas valen lo mismo en metros
 * (`metros`), que es lo que dice el pie del mapa.
 *
 * Licencias: lindes y ríos © colaboradores de OpenStreetMap (ODbL); relieve,
 * Copernicus DEM GLO-30 © DLR y Airbus, distribuido por la ESA.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [CARPETA, ...SOLO] = process.argv.slice(2);
if (!CARPETA) {
  console.error('Uso: node scripts/dibujar-pueblos.mjs CARPETA [slug…]');
  process.exit(1);
}
const SALIDA = new URL('../src/data/pueblos/mapas/', import.meta.url).pathname;

/** El lienzo, igual para todos: así la página reserva el mismo hueco. */
const LADO = 560;
/** Cada cuántas unidades del lienzo se lee el terreno. */
const PASO = 2;
const N = LADO / PASO + 1;

/**
 * Qué se rotula en cada pueblo: [nombre, latitud, longitud, lado del rótulo,
 * miniatura]. Las coordenadas son las de OpenStreetMap; el lado (d, i, a, b:
 * derecha, izquierda, arriba, abajo; con un número, cuánto se aparta para no
 * quedar debajo de un dibujo) se ha elegido mirando cada mapa. La
 * miniatura es el dibujo de papel que se levanta en ese punto
 * (src/data/pueblos/miniaturas.ts). `nucleo` marca la cabecera del municipio.
 */
const PUEBLOS = {
  antas: { nombre: 'Antas', metros: 65, lugares: [
    ['Sierra Lisbona', 37.271, -1.9859, 'b'],
    ['El Argar', 37.248, -1.9142, 'd', 'copa'],
    ['Antas', 37.2452, -1.9182, 'i', '', 'nucleo'],
    ['Cabezo María', 37.2122, -1.933, 'd', 'ermita'],
  ] },
  arboleas: { nombre: 'Arboleas', metros: 50, lugares: [
    ['Limaria', 37.3919, -2.0861, 'd'],
    ['Arboleas', 37.3511, -2.0743, 'd', 'olivo', 'nucleo'],
    ['Los Torres', 37.3106, -2.0892, 'd'],
  ] },
  bedar: { nombre: 'Bédar', metros: 75, lugares: [
    ['Bédar', 37.191, -1.9806, 'i', 'casas', 'nucleo'],
    ['Los Tres Amigos', 37.1835, -1.9689, 'd', 'vagoneta'],
    ['La Serena', 37.1751, -1.9885, 'b'],
  ] },
  carboneras: { nombre: 'Carboneras', metros: 60, lugares: [
    ['Torre del Rayo', 37.0115, -1.8816, 'd'],
    ['Carboneras', 36.9969, -1.8947, 'i', 'castillo', 'nucleo'],
    ['Playa de los Muertos', 36.9536, -1.8985, 'd'],
    ['Mesa Roldán', 36.9417, -1.9067, 'i', 'faro'],
  ] },
  'cuevas-del-almanzora': { nombre: 'Cuevas del Almanzora', metros: 75, lugares: [
    ['Cuevas del Almanzora', 37.2961, -1.8807, 'b', 'alcazaba', 'nucleo'],
    ['Sierra Almagrera', 37.2872, -1.7498, 'i', 'chimenea'],
    ['Palomares', 37.2474, -1.7973, 'i'],
    ['Villaricos', 37.2486, -1.7714, 'd'],
  ] },
  garrucha: { nombre: 'Garrucha', metros: 10, lugares: [
    ['Garrucha', 37.1799, -1.8238, 'i', '', 'nucleo'],
    ['Castillo de Jesús Nazareno', 37.1726, -1.8237, 'i', 'faro'],
    ['', 37.1868, -1.8075, 'd', 'gamba'],
  ] },
  'huercal-overa': { nombre: 'Huércal-Overa', metros: 125, lugares: [
    ['Cabezo de la Jara', 37.5379, -1.9107, 'b'],
    ['Goñar', 37.496, -1.8876, 'd'],
    ['Huércal-Overa', 37.3896, -1.9451, 'i', 'nazari', 'nucleo'],
    ['Overa', 37.3474, -1.9846, 'd'],
  ] },
  'los-gallardos': { nombre: 'Los Gallardos', metros: 40, lugares: [
    ['Los Gallardos', 37.1701, -1.9418, 'd', 'iglesia', 'nucleo'],
    ['Alfaix', 37.1426, -1.9623, 'i'],
  ] },
  lubrin: { nombre: 'Lubrín', metros: 90, lugares: [
    ['El Tranco', 37.2631, -2.0466, 'd', 'marmol'],
    ['Lubrín', 37.2162, -2.067, 'i', 'rosco', 'nucleo'],
    ['El Marchal', 37.2157, -2.0238, 'd'],
    ['El Chive', 37.178, -2.0734, 'i'],
  ] },
  mojacar: { nombre: 'Mojácar', metros: 90, lugares: [
    ['Mojácar la Vieja', 37.1468, -1.8555, 'i20'],
    ['Mojácar', 37.1402, -1.851, 'd', 'cubos', 'nucleo'],
    ['Castillo de Macenas', 37.0797, -1.8504, 'i', 'macenas'],
    ['La Granatilla', 37.0474, -1.863, 'i'],
  ] },
  pulpi: { nombre: 'Pulpí', metros: 50, lugares: [
    ['Pulpí', 37.4079, -1.7477, 'b', '', 'nucleo'],
    ['La Geoda', 37.3822, -1.7015, 'i', 'geoda'],
    ['San Juan de los Terreros', 37.3572, -1.6519, 'b', 'bateria'],
  ] },
  turre: { nombre: 'Turre', metros: 100, lugares: [
    ['Turre', 37.1524, -1.8945, 'i', 'campanario', 'nucleo'],
    ['Cortijo Grande', 37.1315, -1.9299, 'i'],
    ['Sierra Cabrera', 37.0829, -1.9344, 'b', 'tortuga'],
  ] },
  vera: { nombre: 'Vera', metros: 25, lugares: [
    ['Vera', 37.2476, -1.8682, 'd', 'plaza', 'nucleo'],
    ['Cerro del Espíritu Santo', 37.2437, -1.8735, 'b'],
    ['Vera Playa', 37.2282, -1.8025, 'i'],
    ['Puerto Rey', 37.2073, -1.8119, 'i'],
  ] },
  zurgena: { nombre: 'Zurgena', metros: 60, lugares: [
    /* El pueblo y la estación están a un kilómetro, río por medio: se separan un poco para que quepan los dos dibujos. */
    ['La Alfoquía', 37.357, -2.0335, 'd', 'tren'],
    ['Zurgena', 37.3407, -2.045, 'i', 'reloj', 'nucleo'],
      ] },
};

const leer = (ruta) => JSON.parse(readFileSync(ruta, 'utf8'));
const poligonos = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const lindes = new Map(
  readdirSync(join(CARPETA, 'lindes')).filter((f) => f.endsWith('.json')).map((f) => {
    const l = leer(join(CARPETA, 'lindes', f));
    return [l.nombre, poligonos(l.geojson)];
  })
);
/** Los ríos de verdad: OpenStreetMap llama `river` a muchas ramblas secas. */
const SON_RIOS = /^(r[ií]o (almanzora|antas|aguas|jauto|al[ií]as)|rambla de carboneras)/i;
const RIOS = leer(join(CARPETA, 'rios-osm.json')).elements
  .filter((e) => e.geometry && SON_RIOS.test(e.tags?.name ?? ''))
  .map((e) => ({ nombre: e.tags.name, puntos: e.geometry.map((p) => [p.lon, p.lat]) }));

/* ---------------------------------------------------------------- alturas */

const teselas = new Map();
for (const [lat, lon] of [[37, -2], [36, -2], [37, -3], [36, -3]]) {
  const ruta = join(CARPETA, 'glo30', `Copernicus_DSM_COG_10_N${lat}_00_W00${-lon}_00_DEM.tif`);
  const { data, info } = await sharp(ruta, { limitInputPixels: false }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
  teselas.set(`${lat},${lon}`, { z: new Float32Array(data.buffer, data.byteOffset, data.length / 4), ancho: info.width, alto: info.height, canales: info.channels, lat, lon });
}
/** La altura media de una ventana de `r` puntos: al reducir no se pierden crestas ni sale ruido de tejados. */
function cota(lat, lon, r) {
  const t = teselas.get(`${Math.floor(lat)},${Math.floor(lon)}`);
  if (!t) return 0;
  const cx = Math.round((lon - t.lon) * (t.ancho - 1));
  const cy = Math.round((t.lat + 1 - lat) * (t.alto - 1));
  let suma = 0, n = 0;
  for (let y = Math.max(0, cy - r); y <= Math.min(t.alto - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(t.ancho - 1, cx + r); x++) {
      suma += t.z[(y * t.ancho + x) * t.canales];
      n++;
    }
  }
  return n ? suma / n : 0;
}

/* ---------------------------------------------------------------- rejillas */

const nueva = (v = 0) => new Float32Array(N * N).fill(v);

/** Rellena por líneas los polígonos (con sus huecos) en una máscara. */
function rasterizar(pols, aLienzo) {
  const m = new Uint8Array(N * N);
  for (const anillos of pols) {
    const p = anillos.map((a) => a.map(aLienzo));
    for (let j = 0; j < N; j++) {
      const y = j * PASO + 0.013;
      const cruces = [];
      for (const a of p) {
        for (let i = 0, k = a.length - 1; i < a.length; k = i++) {
          const [x1, y1] = a[k], [x2, y2] = a[i];
          if (y1 > y !== y2 > y) cruces.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      cruces.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cruces.length; c += 2) {
        for (let i = Math.max(0, Math.ceil(cruces[c] / PASO)); i <= Math.min(N - 1, Math.floor(cruces[c + 1] / PASO)); i++) m[j * N + i] = 1;
      }
    }
  }
  return m;
}

/** Distancia (en unidades del lienzo) a la celda marcada más cercana. Felzenszwalb, exacta. */
function distancia(marca) {
  const INF = 1e9;
  const d = Float64Array.from(marca, (v) => (v ? 0 : INF));
  const f = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  const pasada = (leer1, escribir) => {
    for (let q = 0; q < N; q++) f[q] = leer1(q);
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < N; q++) {
      let s;
      do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; escribir(q, (q - v[k]) ** 2 + f[v[k]]); }
  };
  for (let x = 0; x < N; x++) pasada((q) => d[q * N + x], (q, w) => { d[q * N + x] = w; });
  for (let y = 0; y < N; y++) pasada((q) => d[y * N + q], (q, w) => { d[y * N + q] = w; });
  return Float32Array.from(d, (w) => Math.sqrt(w) * PASO);
}

function suavizar(a, veces = 1) {
  let b = a;
  for (let n = 0; n < veces; n++) {
    const c = nueva();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0, p = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
        const w = (dx ? 1 : 2) * (dy ? 1 : 2);
        s += b[Y * N + X] * w; p += w;
      }
      c[y * N + x] = s / p;
    }
    b = c;
  }
  return b;
}

/* ---------------------------------------------------------------- contornos */

/** Líneas donde el campo vale 0, con lo positivo siempre al mismo lado. `cerrar`: fuera del lienzo todo es negativo. */
function contornos(campo, { cerrar = true } = {}) {
  const v = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? (cerrar ? -1 : NaN) : campo[y * N + x]);
  const sig = new Map();
  const punto = new Map();
  const nodo = (x1, y1, x2, y2) => {
    const k = `${Math.min(x1, x2)},${Math.min(y1, y2)},${x1 === x2 ? 'v' : 'h'}`;
    if (!punto.has(k)) {
      const a = v(x1, y1), b = v(x2, y2), t = a === b ? 0.5 : a / (a - b);
      punto.set(k, [(x1 + (x2 - x1) * t) * PASO, (y1 + (y2 - y1) * t) * PASO]);
    }
    return k;
  };
  const tramo = (a, b) => { if (!sig.has(a)) sig.set(a, []); sig.get(a).push(b); };
  for (let y = -1; y < N; y++) for (let x = -1; x < N; x++) {
    const e = [v(x, y), v(x + 1, y), v(x + 1, y + 1), v(x, y + 1)];
    if (e.some(Number.isNaN)) continue;
    const c = (e[0] > 0 ? 8 : 0) | (e[1] > 0 ? 4 : 0) | (e[2] > 0 ? 2 : 0) | (e[3] > 0 ? 1 : 0);
    if (c === 0 || c === 15) continue;
    const A = () => nodo(x, y, x + 1, y), B = () => nodo(x + 1, y, x + 1, y + 1), C = () => nodo(x, y + 1, x + 1, y + 1), D = () => nodo(x, y, x, y + 1);
    switch (c) {
      case 1: tramo(D(), C()); break; case 2: tramo(C(), B()); break; case 3: tramo(D(), B()); break;
      case 4: tramo(B(), A()); break; case 5: tramo(D(), A()); tramo(B(), C()); break; case 6: tramo(C(), A()); break;
      case 7: tramo(D(), A()); break; case 8: tramo(A(), D()); break; case 9: tramo(A(), C()); break;
      case 10: tramo(A(), B()); tramo(C(), D()); break; case 11: tramo(A(), B()); break;
      case 12: tramo(B(), D()); break; case 13: tramo(B(), C()); break; case 14: tramo(C(), D()); break;
    }
  }
  const lineas = [];
  const llegan = new Set([...sig.values()].flat());
  const seguir = (inicio) => {
    const l = [punto.get(inicio)];
    let k = inicio;
    for (;;) {
      const s = sig.get(k);
      if (!s?.length) break;
      const n = s.pop();
      if (!s.length) sig.delete(k);
      if (n === inicio) return { puntos: l, cerrada: true };
      l.push(punto.get(n)); k = n;
    }
    return { puntos: l, cerrada: false };
  };
  for (const k of sig.keys()) if (!llegan.has(k)) lineas.push(seguir(k));
  while (sig.size) lineas.push(seguir(sig.keys().next().value));
  return lineas;
}

const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2);

function simplificar(p, tol) {
  if (p.length < 4) return p;
  const guarda = new Uint8Array(p.length); guarda[0] = guarda[p.length - 1] = 1;
  const pila = [[0, p.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop();
    const [x1, y1] = p[a], [x2, y2] = p[b], L = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
    let m = 0, k = -1;
    for (let i = a + 1; i < b; i++) {
      const d = L < 1e-6 ? Math.hypot(p[i][0] - x1, p[i][1] - y1) : Math.abs((x2 - x1) * (y1 - p[i][1]) - (x1 - p[i][0]) * (y2 - y1)) / L;
      if (d > m) { m = d; k = i; }
    }
    if (m > tol) { guarda[k] = 1; pila.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => guarda[i]);
}
function simplificarAnillo(p, tol) {
  let k = 0, m = -1;
  p.forEach((q, i) => { const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (d > m) { m = d; k = i; } });
  return [...simplificar(p.slice(0, k + 1), tol).slice(0, -1), ...simplificar([...p.slice(k), p[0]], tol).slice(0, -1)];
}

const n1 = (v) => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, '$1.');
/** Trazado con curvas suaves: los puntos simplificados tiran de la línea, que pasa por los puntos medios. */
function trazo({ puntos, cerrada }, tol, curva = true) {
  const p = cerrada ? simplificarAnillo(puntos, tol) : simplificar(puntos, tol);
  if (p.length < (cerrada ? 3 : 2)) return '';
  let [cx, cy] = [0, 0];
  const rel = (x, y) => { const X = Math.round(x * 10) / 10, Y = Math.round(y * 10) / 10; const a = n1(X - cx), b = n1(Y - cy); return [a, b, X, Y]; };
  const par = (a, b) => `${a}${b.startsWith('-') ? '' : ' '}${b}`;
  const medio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (!curva) {
    let d = '';
    p.forEach(([x, y], i) => { const [a, b, X, Y] = rel(x, y); d += (i === 0 ? 'M' : i === 1 ? 'l' : a.startsWith('-') ? '' : ' ') + par(a, b); cx = X; cy = Y; });
    return d + (cerrada ? 'z' : '');
  }
  const ini = cerrada ? medio(p[p.length - 1], p[0]) : p[0];
  let [a, b, X, Y] = rel(...ini);
  let d = `M${par(a, b)}`; cx = X; cy = Y;
  let primera = true;
  const q = (c, f) => { const [a1, b1] = rel(...c), [a2, b2, X2, Y2] = rel(...f); const t = `${par(a1, b1)}${a2.startsWith('-') ? '' : ' '}${par(a2, b2)}`; d += (primera ? 'q' : t.startsWith('-') ? '' : ' ') + t; primera = false; cx = X2; cy = Y2; };
  if (cerrada) p.forEach((c, i) => q(c, medio(c, p[(i + 1) % p.length])));
  else for (let i = 1; i < p.length; i++) q(p[i], i === p.length - 1 ? p[i] : medio(p[i], p[i + 1]));
  return d + (cerrada ? 'z' : '');
}

/* ---------------------------------------------------------------- un pueblo */

/** Lo que ocupa el término en el lienzo; el resto es plano alrededor. */
const CABE = { ancho: 400, alto: 412 };
/** Con mar, término y mar juntos caben aquí: si no, las hojas del agua se cortaban en el borde. */
const CABE_CON_MAR = { ancho: 500, alto: 484 };
/** Hasta dónde llega cada hoja de agua desde la orilla, de fuera adentro. */
const AGUAS = [[92, 0], [69, 2.1], [46, 4.2], [24, 1.2]];

/** De quién es cada celda: del pueblo, de otro término o del mar. */
function repartir(nombre, aLienzo) {
  const mio = rasterizar(lindes.get(nombre), aLienzo);
  const tierraAjena = new Uint8Array(N * N);
  const vecinos = [];
  for (const [n, pols] of lindes) {
    if (n === nombre) continue;
    const m = rasterizar(pols, aLienzo);
    let cuantas = 0;
    for (let i = 0; i < m.length; i++) if (m[i]) { tierraAjena[i] = 1; cuantas++; }
    if (cuantas > 40) vecinos.push({ nombre: n, m, cuantas });
  }
  const mar = Uint8Array.from(mio, (v, i) => (v || tierraAjena[i] ? 0 : 1));
  return { mio, mar, tierraAjena, vecinos };
}
/** Las celdas propias que tocan el agua; `null` tierra adentro. */
function orilla(mio, mar) {
  const o = new Uint8Array(N * N);
  let hay = false;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x;
    if (mio[i] && (mar[i - 1] || mar[i + 1] || mar[i - N] || mar[i + N])) { o[i] = 1; hay = true; }
  }
  return hay ? o : null;
}

function dibujar(slug, { nombre, metros, lugares }) {
  const propias = lindes.get(nombre);
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [e] of propias) for (const [x, y] of e) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  const k = Math.cos((((b[1] + b[3]) / 2) * Math.PI) / 180);
  let escala = Math.min(CABE.ancho / ((b[2] - b[0]) * k), CABE.alto / (b[3] - b[1]));
  let cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const aLienzo = ([lon, lat]) => [LADO / 2 + (lon - cx) * k * escala, LADO / 2 + (cy - lat) * escala];
  const aGrados = (x, y) => [cx + (x - LADO / 2) / (k * escala), cy - (y - LADO / 2) / escala];

  /* El encuadre: se mide lo que ocupan juntos término y agua y se recoloca. Dos vueltas bastan. */
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const { mio, mar } = repartir(nombre, aLienzo);
    const costa = orilla(mio, mar);
    if (!costa) break;
    const d = distancia(costa);
    let c = [LADO, LADO, 0, 0];
    for (let i = 0; i < d.length; i++) {
      if (!mio[i] && !(mar[i] && d[i] < AGUAS[0][0] + 5)) continue;
      const x = (i % N) * PASO, y = ((i / N) | 0) * PASO;
      c = [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)];
    }
    const medio = aGrados((c[0] + c[2]) / 2, (c[1] + c[3]) / 2);
    /* El agua no encoge con la escala: sólo se reduce lo que ocupa el término. */
    const sobra = Math.max((c[2] - c[0] - CABE_CON_MAR.ancho) / ((b[2] - b[0]) * k * escala), (c[3] - c[1] - CABE_CON_MAR.alto) / ((b[3] - b[1]) * escala), 0);
    escala *= 1 - Math.min(0.3, sobra);
    [cx, cy] = medio;
  }

  /* El terreno. Cuanto más lejos se mira, más ancha la ventana: ~1,2 pasos de la rejilla. */
  const puntosPorCelda = ((PASO / escala) * 3600);
  const radio = Math.max(1, Math.round(puntosPorCelda * 0.6));
  let z = nueva();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [lon, lat] = aGrados(i * PASO, j * PASO); z[j * N + i] = cota(lat, lon, radio); }
  z = suavizar(z, 2);

  const { mio, mar, tierraAjena, vecinos } = repartir(nombre, aLienzo);
  const dentro = distancia(Uint8Array.from(mio, (v) => (v ? 0 : 1)));
  const fuera = distancia(mio);
  const sd = Float32Array.from(dentro, (v, i) => (mio[i] ? v - PASO / 2 : PASO / 2 - fuera[i]));
  const sdS = suavizar(sd, 1);

  /* La linde de verdad, sin pasar por la rejilla: es la hoja de abajo. */
  const baseD = propias.map((an) => an.map((a) => trazo({ puntos: a.slice(0, -1).map(aLienzo), cerrada: true }, 0.55, false)).join('')).join('');

  let minimo = Infinity, maximo = -Infinity;
  for (let i = 0; i < z.length; i++) if (mio[i]) { minimo = Math.min(minimo, z[i]); maximo = Math.max(maximo, z[i]); }
  const primera = Math.floor(minimo / metros) * metros + metros;
  const hojas = [];
  for (let t = primera; t < maximo; t += metros) {
    /* Metros a unidades: el término corta la hoja igual que la altura. */
    const campo = Float32Array.from(z, (v, i) => Math.min((v - t) * (6 / metros), sdS[i] - 0.4));
    const d = contornos(campo).filter((l) => l.cerrada && area(l.puntos) > 34).map((l) => trazo(l, 0.5)).join('');
    if (d) hojas.push({ desde: t, d });
  }
  const hojaDe = (x, y) => {
    const i = Math.max(0, Math.min(N - 1, Math.round(x / PASO))), j = Math.max(0, Math.min(N - 1, Math.round(y / PASO)));
    return Math.max(0, Math.min(hojas.length, Math.floor((z[j * N + i] - primera) / metros) + 1));
  };

  /* El mar, en hojas también: cada una llega un poco menos lejos de la orilla propia. */
  const costa = orilla(mio, mar);
  const olas = [];
  let dCosta = null;
  if (costa) {
    dCosta = distancia(costa);
    const dTierra = distancia(tierraAjena);
    for (const [r, fase] of AGUAS) {
      const campo = nueva();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x;
        const onda = 3.4 * Math.sin((x * PASO) / 15 + fase) + 3.4 * Math.sin((y * PASO) / 13 + fase * 1.7);
        /* Por debajo del término sigue: la hoja de tierra la tapa. */
        campo[i] = Math.min(r + onda - dCosta[i], tierraAjena[i] ? -1 : dTierra[i] - 0.5, mio[i] ? 14 - dentro[i] : 99);
      }
      const d = contornos(suavizar(campo, 1)).filter((l) => l.cerrada && area(l.puntos) > 60).map((l) => trazo(l, 0.6)).join('');
      if (d) olas.push(d);
    }
  }

  /* «Mar Mediterráneo» escrito a lo largo de la costa, sobre la hoja más honda. */
  let letrero = '', letreroEn = 50;
  const propios = lugares.map((l) => cajaPropia(l, aLienzo, z, primera, metros));
  if (costa) {
    const campo = Float32Array.from(dCosta, (v, i) => (mar[i] ? AGUAS[1][0] + 7.5 - v : 60));
    let larga = [];
    for (const li of contornos(suavizar(campo, 6), { cerrar: false })) {
      let tira = [];
      const suelta = () => { if (tira.length > larga.length) larga = tira; tira = []; };
      for (const q of li.puntos) {
        const i = Math.round(q[1] / PASO) * N + Math.round(q[0] / PASO);
        if (mar[i] && dCosta[i] > AGUAS[1][0] && dCosta[i] < AGUAS[0][0] - 4) tira.push(q); else suelta();
      }
      suelta();
    }
    if (larga.length > 40) {
      const [p0, p1] = [larga[0], larga[larga.length - 1]];
      if (p1[0] - p0[0] - (p1[1] - p0[1]) * 0.6 < 0) larga.reverse();
      /* Muy alisada: las letras no pueden ir dando saltos. */
      let li = larga.filter((_, i) => i % 6 === 0);
      for (let v = 0; v < 12; v++) li = li.map((q, i) => (i && i < li.length - 1 ? [(li[i - 1][0] + 2 * q[0] + li[i + 1][0]) / 4, (li[i - 1][1] + 2 * q[1] + li[i + 1][1]) / 4] : q));
      letrero = trazo({ puntos: li, cerrada: false }, 0.8);
      /* Y donde no la pise el nombre de un lugar: se prueba a correrlo a lo largo de la costa. */
      const paso = li.map((q, i) => (i ? Math.hypot(q[0] - li[i - 1][0], q[1] - li[i - 1][1]) : 0));
      const largo = paso.reduce((a, v) => a + v, 0), medio = 104 / largo;
      const pisa = (en) => { let s = 0, n = 0; li.forEach((q, i) => { s += paso[i]; if (Math.abs(s / largo - en) < medio && propios.some((c) => Math.abs(c.x - q[0]) < c.w / 2 + 9 && Math.abs(c.y - q[1]) < c.h / 2 + 7)) n++; }); return n; };
      const sitios = Array.from({ length: 41 }, (_, i) => i / 40).filter((en) => en > medio && en < 1 - medio);
      if (sitios.length) letreroEn = Math.round(100 * sitios.reduce((a, en) => (pisa(en) * 9 + Math.abs(en - 0.5) < pisa(a) * 9 + Math.abs(a - 0.5) ? en : a)));
    }
  }

  /* El plano de alrededor: curvas (una de cada dos hojas), costa y lindes. */
  const lejos = Float32Array.from(fuera, (v, i) => (mio[i] ? 0 : v));
  const curvas = [];
  const techo = Math.max(...z);
  for (let t = metros; t < techo; t += metros) {
    if (t > metros * 24) break;
    const campo = Float32Array.from(z, (v) => v - t);
    for (const l of contornos(campo, { cerrar: false })) {
      let tira = [];
      const suelta = () => { if (tira.length > 9) curvas.push(trazo({ puntos: tira, cerrada: false }, 0.8)); tira = []; };
      for (const p of l.cerrada ? [...l.puntos, l.puntos[0]] : l.puntos) {
        const i = Math.round(p[1] / PASO) * N + Math.round(p[0] / PASO);
        const r = Math.hypot(p[0] - LADO / 2, p[1] - LADO / 2);
        if (lejos[i] > 3 && !mar[i] && r < LADO / 2 + 6) tira.push(p); else suelta();
      }
      suelta();
    }
  }
  /* La costa ajena y las rayas de agua a su lado, como en las cartas antiguas. */
  const tierra = Uint8Array.from(mio, (v, i) => (v || tierraAjena[i] ? 1 : 0));
  const costas = [];
  if (mar.some(Boolean)) {
    const dT = distancia(tierra);
    for (const r of [0.6, 5, 11, 19]) {
      const campo = Float32Array.from(dT, (v) => r - v);
      const lineas = [];
      for (const l of contornos(suavizar(campo, 1), { cerrar: false })) {
        let tira = [];
        const suelta = () => { if (tira.length > 6) lineas.push(trazo({ puntos: tira, cerrada: false }, 0.6)); tira = []; };
        for (const p of l.cerrada ? [...l.puntos, l.puntos[0]] : l.puntos) {
          const i = Math.round(p[1] / PASO) * N + Math.round(p[0] / PASO);
          if ((dCosta ? dCosta[i] > AGUAS[0][0] + 6 || lejos[i] > 24 : true) && lejos[i] > 2) tira.push(p); else suelta();
        }
        suelta();
      }
      costas.push(lineas.join(''));
    }
  }
  /* Lindes entre vecinos: sólo lo que no es nuestra linde ni costa. */
  const rayas = [];
  const vistas = new Set();
  for (const { nombre: n } of vecinos) for (const an of lindes.get(n)) for (const a of an) {
    let tira = [];
    const suelta = () => { if (tira.length > 2) rayas.push(trazo({ puntos: tira, cerrada: false }, 0.7, false)); tira = []; };
    for (const g of a) {
      const p = aLienzo(g), clave = `${g[0].toFixed(5)},${g[1].toFixed(5)}`;
      const i = Math.round(p[1] / PASO) * N + Math.round(p[0] / PASO);
      const cabe = p[0] > 0 && p[1] > 0 && p[0] < LADO && p[1] < LADO;
      const junto = cabe && mar.some && (mar[i] || mar[i - 1] || mar[i + 1] || mar[i - N] || mar[i + N]);
      if (cabe && lejos[i] > 2.5 && !junto && !vistas.has(clave)) { tira.push(p); vistas.add(clave); } else suelta();
    }
    suelta();
  }

  /* Dónde cabe el nombre de cada vecino: la caja del rótulo entera sobre su término, sin pisar maqueta, agua ni otro rótulo. */
  const nombres = [];
  const cajas = [...propios];
  for (const { nombre: n, m } of vecinos.sort((p, q) => q.cuantas - p.cuantas)) {
    const lineas = partir(n);
    const w = Math.max(...lineas.map((l) => l.length)) * 9, h = lineas.length * 19;
    const libre = distancia(Uint8Array.from(m, (v) => (v ? 0 : 1)));
    let mejor = 0, donde = null;
    for (let y = 14 + h / 2; y < LADO - 10 - h / 2; y += 6) for (let x = 10 + w / 2; x < LADO - 10 - w / 2; x += 6) {
      if (Math.hypot(x - LADO / 2, y - LADO / 2) > LADO / 2 + 8) continue;
      let bien = true, holgura = 99;
      for (let dy = -h / 2; dy <= h / 2 && bien; dy += h / 2) for (let dx = -w / 2; dx <= w / 2; dx += w / 6) {
        const i = Math.round((y + dy) / PASO) * N + Math.round((x + dx) / PASO);
        const cerca = Math.min(lejos[i] - 13, dCosta && mar[i] ? dCosta[i] - AGUAS[0][0] - 10 : 99);
        if (cerca < 0 || (dCosta && dCosta[i] < AGUAS[0][0] + 14 && !tierraAjena[i])) { bien = false; break; }
        holgura = Math.min(holgura, cerca);
      }
      if (!bien || cajas.some((c) => Math.abs(c.x - x) < (c.w + w) / 2 + 8 && Math.abs(c.y - y) < (c.h + h) / 2 + 5)) continue;
      const i = Math.round(y / PASO) * N + Math.round(x / PASO);
      if (!m[i]) continue;
      const nota = Math.min(libre[i], w / 2) + Math.min(holgura, 14) * 0.6 - Math.max(0, Math.hypot(x - LADO / 2, y - LADO / 2) - 232) * 0.7;
      if (nota > mejor) { mejor = nota; donde = { x, y, w, h }; }
    }
    if (!donde) continue;
    cajas.push(donde);
    nombres.push({ nombre: MAL_ESCRITOS[n] ?? n, lineas: MAL_ESCRITOS[n] ? [MAL_ESCRITOS[n]] : lineas, x: Math.round(donde.x), y: Math.round(donde.y) });
  }

  /* Los ríos: dentro, cada tramo en la hoja que pisa; fuera, a línea. */
  const rios = [];
  for (const { nombre: n, puntos } of RIOS) {
    /* Se remuestrea cada 2 unidades y, cuando el río hace de linde, no se le deja saltar dentro y fuera a cada curva. */
    const p = [];
    puntos.map(aLienzo).forEach((q, s, todos) => {
      if (!s) { p.push(q); return; }
      const o = todos[s - 1], L = Math.hypot(q[0] - o[0], q[1] - o[1]), v = Math.max(1, Math.ceil(L / 2));
      for (let c = 1; c <= v; c++) p.push([o[0] + ((q[0] - o[0]) * c) / v, o[1] + ((q[1] - o[1]) * c) / v]);
    });
    let tira = [], en = null;
    const suelta = () => { if (tira.length > 2) rios.push({ nombre: n, hoja: en, d: trazo({ puntos: tira, cerrada: false }, 0.6) }); tira = []; };
    for (const q of p) {
      const [x, y] = q;
      if (x < 0 || y < 0 || x > LADO || y > LADO) { suelta(); en = null; continue; }
      const i = Math.round(y / PASO) * N + Math.round(x / PASO);
      if (dCosta && mar[i] && !tierraAjena[i] && dCosta[i] > 3) { suelta(); en = null; continue; }
      let h = sd[i] > 3 ? hojaDe(x, y) : sd[i] < -7 ? -1 : 0;
      if (en !== null && en >= 0 && h >= 0 && Math.abs(h - en) === 1) {
        const j = Math.round(y / PASO) * N + Math.round(x / PASO), f = (z[j] - primera) / metros + 1;
        if (Math.abs(f - Math.max(h, en)) < 0.12) h = en;
      }
      if (en !== null && h !== en) { tira.push(q); suelta(); tira = [q]; } else tira.push(q);
      en = h;
    }
    suelta();
  }

  /* Los lugares, cada uno sobre la hoja que pisa. */
  const sitios = lugares.map(([n, lat, lon, lado, mini, nucleo]) => {
    const [x, y] = aLienzo([lon, lat]);
    const i = Math.round(y / PASO) * N + Math.round(x / PASO);
    return { nombre: n, lineas: partir(n), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, hoja: mio[i] ? hojaDe(x, y) : dCosta && dCosta[i] > 6 && mar[i] ? -1 : 0, lado: leerLado(lado)[0], ...(leerLado(lado)[1] ? { aparte: leerLado(lado)[1] } : {}), ...(mini ? { mini } : {}), ...(nucleo ? { nucleo: true } : {}) };
  });

  return { slug, nombre, metros, desde: primera - metros, hojas: hojas.map((h) => h.d), base: baseD, olas, letrero, letreroEn, plano: { curvas: curvas.join(''), costas, lindes: rayas.join('') }, vecinos: nombres, rios: agrupar(rios), lugares: sitios, minimo: Math.round(minimo), maximo: Math.round(maximo), barra: barraDeEscala((escala * 180) / (Math.PI * 6371.0088)) };
}
/** «i20»: a la izquierda y apartado 20 unidades. */
const leerLado = (s) => [s[0], Number(s.slice(1)) || 0];
/** Lo que ocupa el rótulo de un lugar propio (como lo coloca MapaDePueblo.astro), para que ningún vecino caiga encima. */
function cajaPropia([n, lat, lon, donde, mini], aLienzo, z, primera, metros) {
  const [lado, aparte] = leerLado(donde);
  const [x, y] = aLienzo([lon, lat]);
  const hoja = Math.max(0, Math.floor((z[Math.round(y / PASO) * N + Math.round(x / PASO)] - primera) / metros) + 1);
  const lineas = partir(n), w = Math.max(...lineas.map((l) => l.length)) * 10.4, h = lineas.length * 20;
  const aire = mini ? SILUETAS[mini][lado === 'i' ? 'izq' : 'der'] + 4 : 9 + aparte;
  const dx = lado === 'd' ? aire + w / 2 : lado === 'i' ? -aire - w / 2 : 0;
  const dy = lado === 'a' ? -10 - h / 2 : lado === 'b' ? 8 + h / 2 : mini ? -14 : 0;
  return { x: x + dx, y: y - 3.2 * hoja + dy, w, h };
}
/** OpenStreetMap lo acentúa; el nombre oficial va sin tilde. */
const MAL_ESCRITOS = { Albánchez: 'Albanchez' };
/** Los nombres largos, en dos líneas. */
function partir(n) {
  if (n.length < 13) return [n];
  const p = n.split(' ');
  if (p.length === 1) return [n];
  let mejor = [n];
  for (let i = 1; i < p.length; i++) {
    const l = [p.slice(0, i).join(' '), p.slice(i).join(' ')];
    if (Math.max(...l.map((s) => s.length)) < Math.max(...mejor.map((s) => s.length))) mejor = l;
  }
  return mejor;
}
/** La barra de escala: el número redondo de kilómetros que más se acerca a 80 unidades. */
function barraDeEscala(porKm) {
  const km = [0.5, 1, 2, 3, 5, 10].reduce((a, b) => (Math.abs(b * porKm - 80) < Math.abs(a * porKm - 80) ? b : a));
  return { km, largo: Math.round(km * porKm * 10) / 10 };
}
const agrupar = (r) => { const m = new Map(); for (const { hoja, d } of r) m.set(hoja, (m.get(hoja) ?? '') + d); return [...m].map(([hoja, d]) => ({ hoja, d })).sort((a, b) => a.hoja - b.hoja); };

/* ---------------------------------------------------------------- siluetas de las miniaturas */

/**
 * El borde blanco de la tijera sale del propio dibujo: se pinta, se engorda y se
 * calca el contorno. A mano no casaba con las curvas (asas, copas, antenas).
 */
async function siluetas() {
  const { MINIATURAS } = await import('../src/data/pueblos/miniaturas.ts');
  const lado = (N - 1) / 2, salida = {};
  for (const [n, m] of Object.entries(MINIATURAS)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="${-lado / 2} ${-lado * 0.75} ${N / 2} ${N / 2}">${m.dibujo}</svg>`;
    const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const d = distancia(Uint8Array.from({ length: N * N }, (_, i) => (data[i * info.channels + 3] > 90 ? 1 : 0)));
    /* `distancia` cuenta de PASO en PASO; aquí cada celda es media unidad. */
    const campo = suavizar(Float32Array.from(d, (v) => 1.7 - v / PASO / 2), 1);
    const bordes = contornos(campo).filter((l) => l.cerrada && area(l.puntos) / PASO ** 2 / 4 > 6)
      .map((l) => l.puntos.map(([x, y]) => [x / PASO / 2 - lado / 2, y / PASO / 2 - lado * 0.75]));
    /* Lo que ocupa a cada lado del punto, para que el rótulo no la pise. */
    const xs = bordes.flat().map(([x]) => x);
    salida[n] = { d: bordes.map((puntos) => trazo({ cerrada: true, puntos }, 0.25)).join(''), izq: Math.round(-Math.min(...xs)), der: Math.round(Math.max(...xs)) };
  }
  writeFileSync(join(SALIDA, '..', 'siluetas.json'), JSON.stringify(salida, null, 1) + '\n');
  return salida;
}

mkdirSync(SALIDA, { recursive: true });
const SILUETAS = await siluetas();
for (const [slug, ficha] of Object.entries(PUEBLOS)) {
  if (SOLO.length && !SOLO.includes(slug)) continue;
  const m = dibujar(slug, ficha);
  const texto = JSON.stringify(m);
  writeFileSync(join(SALIDA, `${slug}.json`), texto + '\n');
  console.log(slug.padEnd(22), `${m.hojas.length} hojas de ${m.metros} m`, `${m.minimo}–${m.maximo} m`, `${(texto.length / 1024).toFixed(0)} KB`, 'vecinos:', m.vecinos.map((v) => v.nombre).join(', '));
}
