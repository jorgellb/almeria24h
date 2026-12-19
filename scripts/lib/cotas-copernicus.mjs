/**
 * Las alturas del Copernicus DEM GLO-90 (un punto cada 90 m), para los guiones que
 * dibujan el Levante: el mapa del tiempo (dibujar-levante.mjs) y la maqueta de la
 * radio (dibujar-maqueta.mjs). CARPETA es la de los datos bajados una vez (ver el
 * comentario de dibujar-levante.mjs).
 *
 * Una tesela que falte se toma como mar y se avisa: así un hueco se ve en el dibujo
 * en vez de romper el guion.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

async function cargarTesela(carpeta, lat, lon) {
  const ns = lat >= 0 ? `N${String(lat).padStart(2, '0')}` : `S${String(-lat).padStart(2, '0')}`;
  const eo = lon >= 0 ? `E${String(lon).padStart(3, '0')}` : `W${String(-lon).padStart(3, '0')}`;
  const ruta = join(carpeta, `Copernicus_DSM_COG_30_${ns}_00_${eo}_00_DEM.tif`);
  if (!existsSync(ruta)) {
    console.warn('Falta la tesela', ruta, '— se toma como mar');
    return null;
  }
  const { data, info } = await sharp(ruta, { limitInputPixels: false }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
  const todo = new Float32Array(data.buffer, data.byteOffset, data.length / 4);
  const z = new Float32Array(info.width * info.height);
  for (let i = 0; i < z.length; i++) z[i] = todo[i * info.channels];
  return { z, ancho: info.width, alto: info.height, lat, lon };
}

/**
 * Carga las teselas que cubren el recuadro y devuelve `cota(lat, lon)`: la altura en
 * metros, interpolada entre los cuatro puntos de alrededor (0 en el mar).
 */
export async function cargarCotas(carpeta, { latMin, latMax, lonMin, lonMax }) {
  const teselas = new Map();
  for (let lat = Math.floor(latMin); lat <= Math.floor(latMax); lat++) {
    for (let lon = Math.floor(lonMin); lon <= Math.floor(lonMax); lon++) {
      teselas.set(`${lat},${lon}`, await cargarTesela(carpeta, lat, lon));
    }
  }
  return function cota(lat, lon) {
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
  };
}
