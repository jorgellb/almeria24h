/**
 * Audita —y si se le pide, limpia— los metadatos del archivo de medios.
 *
 * Existe porque la limpieza que hace el panel protege lo que se suba a partir
 * de ahora, y no toca nada de lo que ya está. En el archivo hay 1.775 ficheros
 * heredados de WordPress, subidos durante años sin que nadie mirara qué llevaban
 * dentro, y comprobado que al menos uno se está sirviendo con 38 etiquetas EXIF
 * incluido el modelo del móvil. Si alguno lleva coordenadas —la casa de una
 * fuente, el domicilio de un suceso—, lleva años publicado.
 *
 * Por defecto NO TOCA NADA: cuenta lo que hay. Limpiar se pide aparte.
 *
 * La limpieza es SIN PÉRDIDA. No se decodifica ni se vuelve a comprimir la
 * imagen: un JPEG es una sucesión de segmentos y los metadatos viven en unos
 * concretos (APP1, que es EXIF y XMP), así que se copian todos los demás byte a
 * byte y ésos se saltan. Los píxeles salen idénticos, y por eso se puede pasar
 * sobre un archivo de prensa sin degradar nada.
 *
 * Uso, desde la raíz del proyecto o dentro del contenedor:
 *
 *   node scripts/auditar-exif.mjs                    # sólo informa
 *   node scripts/auditar-exif.mjs --limpiar          # quita los metadatos
 *   node scripts/auditar-exif.mjs --limpiar --solo-gps   # sólo los que llevan GPS
 *   MEDIOS_DIR=/otra/ruta node scripts/auditar-exif.mjs
 */

import { readdir, readFile, writeFile, stat, rename, utimes } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { leerExif } from '../src/lib/medios/exif.ts';

const CARPETA = resolve(process.env.MEDIOS_DIR ?? '/img');
const LIMPIAR = process.argv.includes('--limpiar');
const SOLO_GPS = process.argv.includes('--solo-gps');

/* Sólo JPEG. PNG y WebP también pueden llevar metadatos, pero en este archivo
   los que vienen de cámara son JPEG, y cada formato guarda las cosas en un
   sitio distinto: hacer los tres a la vez es multiplicar por tres lo que puede
   salir mal en una pasada sobre ficheros que no tienen copia. */
const EXTENSIONES = new Set(['.jpg', '.jpeg']);

async function* ficheros(carpeta) {
  let entradas;
  try {
    entradas = await readdir(carpeta, { withFileTypes: true });
  } catch (error) {
    console.error(`No se pudo leer ${carpeta}: ${error.message}`);
    return;
  }
  for (const e of entradas) {
    if (e.name.startsWith('.')) continue;
    const ruta = join(carpeta, e.name);
    if (e.isDirectory()) yield* ficheros(ruta);
    else if (EXTENSIONES.has(extname(e.name).toLowerCase())) yield ruta;
  }
}

/**
 * Devuelve el JPEG sin sus segmentos de metadatos, o `null` si no había ninguno.
 *
 * Se recorre la cadena de segmentos y se copia todo menos APP1. Al llegar a SOS
 * —donde empiezan los datos comprimidos— se copia el resto de golpe: a partir de
 * ahí ya no hay marcadores que interpretar, sólo píxeles.
 */
function quitarMetadatos(datos) {
  if (datos.length < 4 || datos.readUInt16BE(0) !== 0xffd8) return null;

  const trozos = [datos.subarray(0, 2)];
  let p = 2;
  let quitados = 0;

  while (p + 4 <= datos.length) {
    if (datos[p] !== 0xff) return null; // desalineado: no se toca este fichero

    const marca = datos[p + 1];

    if (marca === 0xda || marca === 0xd9) {
      trozos.push(datos.subarray(p)); // desde aquí, los datos de la imagen
      break;
    }

    const largo = datos.readUInt16BE(p + 2);
    if (largo < 2 || p + 2 + largo > datos.length) return null; // malformado

    if (marca === 0xe1) quitados += 2 + largo;
    else trozos.push(datos.subarray(p, p + 2 + largo));

    p += 2 + largo;
  }

  return quitados > 0 ? { limpio: Buffer.concat(trozos), quitados } : null;
}

const kb = (b) => (b / 1024).toFixed(0);

const conGps = [];
const conCamara = [];
let total = 0;
let conAlgo = 0;
let bytesQuitados = 0;
let limpiados = 0;
let fallos = 0;

console.log(`Recorriendo ${CARPETA}${LIMPIAR ? ' (SE VAN A MODIFICAR FICHEROS)' : ' (sólo lectura)'}\n`);

for await (const ruta of ficheros(CARPETA)) {
  total++;
  let datos;
  try {
    datos = await readFile(ruta);
  } catch {
    fallos++;
    continue;
  }

  let exif;
  try {
    exif = leerExif(datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength));
  } catch {
    fallos++;
    continue;
  }

  const relativa = ruta.slice(CARPETA.length + 1);
  if (exif.gps) conGps.push({ relativa, ...exif.gps });
  if (exif.camara) conCamara.push({ relativa, camara: exif.camara });
  if (exif.etiquetas > 0) conAlgo++;

  if (!LIMPIAR) continue;
  if (SOLO_GPS && !exif.gps) continue;
  if (exif.etiquetas === 0) continue;

  const resultado = quitarMetadatos(datos);
  if (!resultado) continue;

  /*
    Se escribe a un fichero temporal y se renombra encima. El renombrado es
    atómico dentro del mismo sistema de ficheros: si el proceso muere a mitad,
    el original sigue entero. Escribiendo directamente sobre él, un corte deja
    una foto del archivo truncada y sin copia.
  */
  try {
    const info = await stat(ruta);
    const temporal = `${ruta}.limpiando`;
    await writeFile(temporal, resultado.limpio);
    await rename(temporal, ruta);
    /* Se conserva la fecha: el panel ordena el archivo por ella, y limpiar los
       metadatos no debe reordenar diecisiete años de fotos. */
    await utimes(ruta, info.atime, info.mtime);
    limpiados++;
    bytesQuitados += resultado.quitados;
  } catch (error) {
    console.error(`  no se pudo limpiar ${relativa}: ${error.message}`);
    fallos++;
  }
}

console.log(`Ficheros JPEG revisados: ${total}`);
console.log(`  con metadatos            ${conAlgo}`);
console.log(`  con modelo de cámara     ${conCamara.length}`);
console.log(`  CON COORDENADAS GPS      ${conGps.length}`);
if (fallos) console.log(`  ilegibles o fallidos     ${fallos}`);

if (conGps.length > 0) {
  console.log('\nFicheros con coordenadas dentro:');
  for (const f of conGps.slice(0, 40)) {
    console.log(`  ${f.latitud.toFixed(5)}, ${f.longitud.toFixed(5)}  ${f.relativa}`);
    console.log(`      https://www.openstreetmap.org/?mlat=${f.latitud}&mlon=${f.longitud}#map=17/${f.latitud}/${f.longitud}`);
  }
  if (conGps.length > 40) console.log(`  … y ${conGps.length - 40} más`);
}

if (conCamara.length > 0 && conGps.length === 0) {
  console.log('\nAlgunos con modelo de cámara (los diez primeros):');
  for (const f of conCamara.slice(0, 10)) console.log(`  ${f.camara.padEnd(28)} ${f.relativa}`);
}

if (LIMPIAR) {
  console.log(`\nLimpiados ${limpiados} ficheros, ${kb(bytesQuitados)} KB de metadatos retirados.`);
  console.log('Los píxeles no se han tocado: se han copiado byte a byte.');
} else if (conAlgo > 0) {
  console.log('\nNo se ha modificado nada. Para quitarlos:');
  console.log('  node scripts/auditar-exif.mjs --limpiar');
  console.log('  node scripts/auditar-exif.mjs --limpiar --solo-gps   (sólo los que llevan coordenadas)');
}
