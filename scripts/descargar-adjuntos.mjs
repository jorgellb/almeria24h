/**
 * Descarga los adjuntos del archivo de Actualidad Almanzora.
 *
 * El volcado de exportar-wordpress.mjs guarda las URLs de los ficheros, no los
 * ficheros. Mientras el WordPress siga en pie eso da igual, porque los sirve él;
 * el día que se apague se convierten en huecos y no hay vuelta atrás.
 *
 * Empezó trayendo sólo imágenes, y se quedaba corto: al medir qué se perdía al
 * importar aparecieron 112 audios y 22 vídeos subidos al propio WordPress
 * —declaraciones de alcaldes, entrevistas grabadas—, que son material
 * periodístico y no decoración. Ahora se recogen también.
 *
 *   node scripts/descargar-adjuntos.mjs <archivo.json> <carpeta-destino>
 *
 * Se conserva la estructura de WordPress —año/mes/fichero— por dos razones:
 * reescribir los cuerpos pasa a ser sustituir un prefijo por otro, y si alguna
 * vez hay que comparar con el original, los caminos coinciden.
 *
 *   https://www.actualidadalmanzora.es/wp-content/uploads/2021/12/foto.jpg
 *   ->  <destino>/2021/12/foto.jpg   ->  se servirá como /medios/2021/12/foto.jpg
 *
 * Es reanudable: lo que ya está en disco con el tamaño correcto no se vuelve a
 * pedir. Se puede cortar y relanzar sin miedo, que es imprescindible con 1669
 * ficheros y cualquier red real.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PREFIJO = '/wp-content/uploads/';
const ESPERA_MS = 30_000;
/* De cuatro en cuatro. Suficiente para que no tarde una hora y poco bastante
   para no castigar un WordPress que además está sirviendo a lectores. */
const EN_PARALELO = 4;
const REINTENTOS = 3;

const [origen, destino] = process.argv.slice(2);
if (!origen || !destino) {
  console.error('Uso: node scripts/descargar-imagenes.mjs <archivo.json> <carpeta-destino>');
  process.exit(1);
}

/**
 * Saca todos los adjuntos propios: la imagen destacada y lo que vaya dentro del
 * cuerpo en img, audio, video o source. `source` importa: un <audio> con varios
 * formatos no lleva src propio, lo llevan sus <source>, y sin mirarlos se
 * escapaban los audios que tienen versión ogg y mp3.
 */
function recogerUrls(archivo) {
  const urls = new Set();
  const esPropia = (u) => u.includes(PREFIJO) && /actualidadalmanzora\.es/i.test(u);

  for (const entrada of archivo.entradas) {
    if (entrada.imagen && esPropia(entrada.imagen)) urls.add(entrada.imagen);

    const cuerpo = entrada.cuerpoHtml ?? '';
    for (const m of cuerpo.matchAll(/<(?:img|audio|video|source)[^>]+src=["']([^"']+)["']/gi)) {
      if (esPropia(m[1])) urls.add(m[1]);
    }
  }
  return [...urls];
}

/** Ruta local que le corresponde, conservando año/mes/fichero. */
function rutaLocal(url) {
  const i = url.indexOf(PREFIJO);
  const relativa = decodeURIComponent(url.slice(i + PREFIJO.length)).replace(/\?.*$/, '');
  /*
    Se corta cualquier intento de salir de la carpeta. La lista viene de un HTML
    ajeno, y un `../..` en una ruta que luego se escribe en disco es la forma
    clásica de que un volcado te sobrescriba ficheros fuera de su sitio.
  */
  const limpia = relativa.split('/').filter((t) => t && t !== '.' && t !== '..').join('/');
  return join(destino, limpia);
}

async function descargar(url, ruta) {
  for (let intento = 1; intento <= REINTENTOS; intento += 1) {
    try {
      const respuesta = await fetch(url, {
        headers: { 'User-Agent': 'Almeria24h-Exportador/1.0' },
        signal: AbortSignal.timeout(ESPERA_MS),
      });
      if (!respuesta.ok) {
        // Un 404 no se reintenta: la foto ya no está y no va a volver.
        if (respuesta.status === 404) return { ok: false, motivo: '404' };
        throw new Error(`HTTP ${respuesta.status}`);
      }
      const datos = Buffer.from(await respuesta.arrayBuffer());
      if (datos.length === 0) throw new Error('respuesta vacía');

      mkdirSync(dirname(ruta), { recursive: true });
      writeFileSync(ruta, datos);
      return { ok: true, bytes: datos.length };
    } catch (error) {
      if (intento === REINTENTOS) return { ok: false, motivo: error.message };
      await new Promise((r) => setTimeout(r, 1000 * intento));
    }
  }
}

async function main() {
  const archivo = JSON.parse(readFileSync(origen, 'utf8'));
  const urls = recogerUrls(archivo);
  console.log(`${urls.length} imágenes en el archivo.\n`);

  let hechas = 0;
  let saltadas = 0;
  let bytes = 0;
  const fallos = [];

  // Cola compartida: cuatro trabajadores tirando del mismo índice.
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < urls.length) {
      const url = urls[siguiente++];
      const ruta = rutaLocal(url);

      if (existsSync(ruta) && statSync(ruta).size > 0) {
        saltadas += 1;
      } else {
        const r = await descargar(url, ruta);
        if (r.ok) {
          hechas += 1;
          bytes += r.bytes;
        } else {
          fallos.push({ url, motivo: r.motivo });
        }
      }

      const total = hechas + saltadas + fallos.length;
      if (total % 25 === 0 || total === urls.length) {
        process.stdout.write(
          `\r  ${total}/${urls.length}  nuevas ${hechas}  ya estaban ${saltadas}  fallos ${fallos.length}  ${Math.round(bytes / 1048576)} MB`
        );
      }
    }
  };

  await Promise.all(Array.from({ length: EN_PARALELO }, trabajador));
  console.log('\n');

  console.log(`Descargadas ${hechas}, ya estaban ${saltadas}, fallidas ${fallos.length}.`);
  console.log(`${Math.round(bytes / 1048576)} MB nuevos en ${destino}`);

  if (fallos.length > 0) {
    const informe = join(destino, '_fallidas.json');
    writeFileSync(informe, JSON.stringify(fallos, null, 2), 'utf8');
    console.warn(`\nAVISO: ${fallos.length} no se pudieron traer. Listadas en ${informe}.`);
    console.warn('Relanza el script: lo ya descargado se salta y sólo reintenta lo que falta.');
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('\nLa descarga falló:', error.message);
  process.exitCode = 1;
});
