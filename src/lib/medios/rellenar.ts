import { POR_DEFECTO, type MedioProcesado } from './procesar';

/**
 * Mide las fotos que ya estaban en el archivo.
 *
 * Sin esto, dos funciones que ya están desplegadas no sirven de nada: el aviso
 * de «esta foto ya está subida» sólo puede comparar contra fotos que tengan
 * huella, y hasta ahora sólo la tienen las subidas después de que existiera la
 * tubería. O sea que en un archivo de 1.367 imágenes, el detector de duplicados
 * compara contra casi ninguna. Lo mismo con la búsqueda por color.
 *
 * Se mide EN EL NAVEGADOR y con el mismo código que usa una subida nueva. Podría
 * hacerse en el servidor, pero haría falta un decodificador de JPEG en Node —una
 * dependencia más— y, sobre todo, dos implementaciones que tendrían que dar el
 * mismo resultado para siempre: el día que difirieran, una foto vieja y su copia
 * nueva dejarían de reconocerse como la misma y nadie sabría por qué.
 *
 * NO TOCA LOS FICHEROS. Sólo los abre, los mide y anota el resultado.
 */

export interface AvanceRelleno {
  hechas: number;
  pendientes: number;
  total: number;
  fallidas: number;
}

/** De cuántas en cuántas se guarda. Ver `guardarMedidas` sobre el pool de dos. */
const TANDA = 50;

interface Pendiente {
  ruta: string;
  url: string;
  nombre: string;
  tipo: string;
}

async function pedirPendientes(cuantas: number): Promise<Pendiente[]> {
  const r = await fetch(`/api/admin/medios?sinMedir=${cuantas}`);
  if (!r.ok) throw new Error('No se pudo leer qué falta por medir');
  const d = await r.json();
  return Array.isArray(d.medios) ? d.medios : [];
}

async function guardar(lote: { ruta: string; datos: unknown }[]): Promise<void> {
  if (lote.length === 0) return;
  const r = await fetch('/api/admin/medios', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ medidas: lote }),
  });
  if (!r.ok) throw new Error('No se pudieron guardar las medidas');
}

/**
 * Recorre lo que falte y lo mide, avisando del avance.
 *
 * `parar` permite abandonar a mitad sin perder lo hecho: se guarda por tandas,
 * así que cerrar el panel a los cinco minutos deja medidas las que ya iban y el
 * resto se retoma otro día desde donde quedó. Con mil trescientas fotos, eso no
 * es un lujo: es la diferencia entre poder empezar y no empezar nunca.
 */
export async function rellenarArchivo(
  alAvanzar: (avance: AvanceRelleno) => void,
  parar: () => boolean
): Promise<AvanceRelleno> {
  const cuenta = await fetch('/api/admin/medios?cuantasSinMedir=1').then((r) => r.json());
  const total: number = cuenta.total ?? 0;
  let pendientes: number = cuenta.pendientes ?? 0;

  let hechas = 0;
  let fallidas = 0;
  alAvanzar({ hechas, pendientes, total, fallidas });

  const worker = new Worker(new URL('./procesar.worker.ts', import.meta.url), { type: 'module' });

  try {
    while (pendientes > 0 && !parar()) {
      const lote = await pedirPendientes(TANDA);
      if (lote.length === 0) break;

      const medidas: { ruta: string; datos: unknown }[] = [];

      for (const pieza of lote) {
        if (parar()) break;
        try {
          const blob = await (await fetch(pieza.url)).blob();
          const fichero = new File([blob], pieza.nombre, { type: blob.type || pieza.tipo });

          const resultado = await new Promise<MedioProcesado>((resolver, rechazar) => {
            const alRecibir = (e: MessageEvent) => {
              worker.removeEventListener('message', alRecibir);
              if (e.data?.ok) resolver(e.data.resultado);
              else rechazar(new Error(e.data?.motivo ?? 'no se pudo medir'));
            };
            worker.addEventListener('message', alRecibir);
            worker.postMessage({ fichero, indice: 0, opciones: POR_DEFECTO, soloMedir: true });
          });

          medidas.push({
            ruta: pieza.ruta,
            datos: {
              huella: resultado.huella,
              colorHex: resultado.color.hex,
              colorFamilia: resultado.color.familia,
              ancho: resultado.ancho,
              alto: resultado.alto,
            },
          });
          hechas++;
        } catch {
          /*
            Una foto ilegible no puede parar el relleno de las otras mil
            trescientas. Se cuenta y se sigue; lo que quede sin medir se
            reintentará el día que alguien vuelva a lanzarlo.
          */
          fallidas++;
        }
        alAvanzar({ hechas, pendientes: Math.max(0, pendientes - hechas - fallidas), total, fallidas });
      }

      await guardar(medidas);

      /* Si una tanda entera falla, `sinMedir` devolvería lo mismo la próxima
         vuelta y esto no acabaría nunca. */
      if (medidas.length === 0) break;

      const nueva = await fetch('/api/admin/medios?cuantasSinMedir=1').then((r) => r.json());
      pendientes = nueva.pendientes ?? 0;
    }
  } finally {
    worker.terminate();
  }

  return { hechas, pendientes, total, fallidas };
}
