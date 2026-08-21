/**
 * Tapar caras, matrículas y lo que no deba publicarse.
 *
 * Dos decisiones de fondo, y las dos importan más que el código:
 *
 * 1. SE TAPA SOBRE LOS PÍXELES, y el fichero que se sube ya va tapado. Es la
 *    diferencia entre proteger a alguien y aparentarlo: un desenfoque hecho con
 *    CSS sobre la foto original deja el original a un clic de distancia —basta
 *    abrir la imagen en otra pestaña— y eso ha puesto en evidencia a medios más
 *    grandes que éste. Aquí lo que se guarda ES la versión tapada; el original
 *    no llega a salir del navegador.
 *
 * 2. LO MARCA UNA PERSONA. La detección automática llegará como ayuda para
 *    proponer regiones, pero la decisión de qué se tapa no puede depender de que
 *    un modelo acierte: en una foto de clase con treinta niños, dejarse uno es
 *    exactamente el fallo que no se puede cometer, y un detector que acierta el
 *    95 % lo comete uno de cada veinte.
 *
 * Las regiones van en PROPORCIÓN (0 a 1) y no en píxeles, para que sigan
 * valiendo aunque la foto se reduzca después: es el mismo motivo por el que el
 * punto de interés se guarda así.
 */

export type ModoTapado = 'desenfoque' | 'pixelado' | 'solido';

export interface Region {
  /** Esquina superior izquierda, en proporción del ancho y el alto. */
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export const ETIQUETAS_MODO: Record<ModoTapado, string> = {
  desenfoque: 'Desenfocar',
  pixelado: 'Pixelar',
  solido: 'Tapar en negro',
};

/**
 * Qué modo conviene a cada cosa.
 *
 * No es una preferencia estética. El pixelado de un TEXTO —una matrícula, un
 * DNI, un nombre en un documento— se puede deshacer: como el alfabeto es
 * pequeño y conocido, se prueban todas las combinaciones, se pixelan igual y se
 * compara, y eso está publicado y hay herramientas hechas. Con una cara es
 * mucho más difícil, pero con caracteres es cuestión de minutos.
 *
 * Por eso el consejo del panel: caras, desenfoque fuerte; matrículas y
 * documentos, negro. Tapar del todo es feo y es lo único que no se deshace.
 */
export const CONSEJO_MODO: Record<ModoTapado, string> = {
  desenfoque: 'Bien para caras. No lo uses en matrículas ni documentos.',
  pixelado: 'Vistoso, pero en texto y matrículas se puede deshacer.',
  solido: 'Lo único irreversible. Para matrículas, DNI y documentos.',
};

const acotar = (n: number) => Math.min(1, Math.max(0, n));

/** Pasa una región en proporción a píxeles enteros dentro de la imagen. */
function enPixeles(region: Region, ancho: number, alto: number) {
  const x = Math.floor(acotar(region.x) * ancho);
  const y = Math.floor(acotar(region.y) * alto);
  const w = Math.ceil(Math.min(1 - acotar(region.x), Math.max(0, region.ancho)) * ancho);
  const h = Math.ceil(Math.min(1 - acotar(region.y), Math.max(0, region.alto)) * alto);
  return { x, y, w: Math.max(1, w), h: Math.max(1, h) };
}

/**
 * Cuánto hay que emborronar para que no se reconozca.
 *
 * El radio se calcula desde el TAMAÑO DE LA REGIÓN, no fijo. Un desenfoque de
 * 12 px sobre una cara que ocupa media foto no tapa nada, y sobre una cara de
 * 30 px la convierte en una mancha que se come media cabeza. Una octava parte
 * del lado menor emborrona la cara entera manteniendo el bulto reconocible como
 * persona, que es lo que se busca en una fotografía de prensa.
 */
const radioDesenfoque = (w: number, h: number) => Math.max(6, Math.round(Math.min(w, h) / 8));

/** Y para el pixelado, el lado del bloque. Ocho bloques por región. */
const ladoBloque = (w: number, h: number) => Math.max(4, Math.round(Math.min(w, h) / 8));

/**
 * Tapa las regiones sobre el contexto, de forma definitiva.
 *
 * Devuelve cuántas ha tapado, para que la interfaz pueda decirlo en vez de
 * dejar creer que hizo algo.
 */
export function taparRegiones(
  ctx: OffscreenCanvasRenderingContext2D,
  ancho: number,
  alto: number,
  regiones: Region[],
  modo: ModoTapado
): number {
  let hechas = 0;

  for (const region of regiones) {
    const { x, y, w, h } = enPixeles(region, ancho, alto);
    if (w < 2 || h < 2) continue;
    if (x >= ancho || y >= alto) continue;

    const ancho_ = Math.min(w, ancho - x);
    const alto_ = Math.min(h, alto - y);

    if (modo === 'solido') {
      ctx.save();
      ctx.fillStyle = '#000';
      ctx.fillRect(x, y, ancho_, alto_);
      ctx.restore();
      hechas++;
      continue;
    }

    if (modo === 'pixelado') {
      const lado = ladoBloque(ancho_, alto_);
      const columnas = Math.max(1, Math.floor(ancho_ / lado));
      const filas = Math.max(1, Math.floor(alto_ / lado));

      /* Se reduce el trozo a un lienzo diminuto y se devuelve estirado con el
         suavizado apagado: cada píxel de ese lienzo se convierte en un bloque
         plano. Es el pixelado de toda la vida, y hacerlo así en vez de a mano
         evita recorrer los píxeles uno a uno. */
      const chico = new OffscreenCanvas(columnas, filas);
      const cctx = chico.getContext('2d')!;
      cctx.drawImage(ctx.canvas, x, y, ancho_, alto_, 0, 0, columnas, filas);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(chico, 0, 0, columnas, filas, x, y, ancho_, alto_);
      ctx.restore();
      hechas++;
      continue;
    }

    /*
      Desenfoque.

      Se recorta un trozo MÁS GRANDE que la región —un margen del ancho del
      radio por cada lado— se emborrona entero y se devuelve recortado a la
      región. El margen es lo que arregla el fallo de la primera versión.

      Sin él, el filtro no tiene píxeles de los que tirar en el límite del trozo
      y se atenúa contra el borde: medido, el detalle se destruía al 100 % en el
      interior pero SOBREVIVÍA en un anillo del ancho del radio pegado al borde.
      Con una caja ajustada a una cara, ese anillo es media cara. El interior
      salía perfecto, así que mirando el resultado de lejos parecía correcto.

      Se recorta al rectángulo original antes de pintar, para que el margen
      emborronado no se derrame sobre la foto de alrededor.
    */
    const radio = radioDesenfoque(ancho_, alto_);
    const margen = radio;
    /* El rectángulo ampliado, recortado a lo que existe de la foto: cerca de un
       borde no hay margen que coger, y pedirlo daría un trozo desplazado. */
    const ex = Math.max(0, x - margen);
    const ey = Math.max(0, y - margen);
    const ew = Math.min(ancho, x + ancho_ + margen) - ex;
    const eh = Math.min(alto, y + alto_ + margen) - ey;

    const trozo = new OffscreenCanvas(Math.max(1, ew), Math.max(1, eh));
    const tctx = trozo.getContext('2d')!;
    tctx.drawImage(ctx.canvas, ex, ey, ew, eh, 0, 0, ew, eh);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, ancho_, alto_);
    ctx.clip();
    ctx.filter = `blur(${radio}px)`;
    /* Dos pasadas: la segunda emborrona lo ya emborronado y elimina el resto de
       estructura que la primera deja en las zonas de mucho contraste. */
    ctx.drawImage(trozo, ex, ey);
    ctx.drawImage(trozo, ex, ey);
    ctx.restore();
    ctx.filter = 'none';
    hechas++;
  }

  return hechas;
}
