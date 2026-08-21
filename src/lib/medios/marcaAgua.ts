/**
 * Marca de agua con el logotipo del diario.
 *
 * Va DENTRO de la tubería y no en un paso aparte a propósito: si fuera otro
 * botón, se aplicaría al acordarse, y una marca de agua que está en la mitad de
 * las fotos no sirve para lo que sirve una marca de agua. Aquí se decide una
 * vez por tanda y se aplica a todas.
 *
 * Se dibuja DESPUÉS de reducir, sobre el tamaño final. Al revés —marcar y luego
 * reducir— el logotipo se encoge con la foto y acaba ilegible en las pequeñas,
 * que son la mayoría.
 *
 * Y se dibuja con opacidad y con un tamaño relativo al ancho: en una foto de
 * portada de 2560 px y en una de 600 ocupa la misma proporción, así que se ve
 * igual de discreta en las dos.
 */

export type Esquina = 'inferior-derecha' | 'inferior-izquierda' | 'superior-derecha' | 'superior-izquierda';

export interface OpcionesMarca {
  /** De dónde se saca el logotipo. Del propio sitio: la política de contenido
      no deja pedirlo a ningún otro sitio, y es lo correcto. */
  url: string;
  esquina: Esquina;
  /** Ancho del logotipo como proporción del ancho de la foto. */
  anchoRelativo: number;
  /** De 0 a 1. Por debajo de 0,35 no se lee; por encima de 0,8 estorba. */
  opacidad: number;
  /** Separación del borde, también en proporción al ancho. */
  margenRelativo: number;
}

export const MARCA_POR_DEFECTO: OpcionesMarca = {
  url: '/img/logo-actualidad-peque.png',
  esquina: 'inferior-derecha',
  /*
    12 % del ancho. Medido sobre las proporciones que publica el diario: por
    debajo del 8 % no se distingue la cabecera al compartir en WhatsApp, que es
    justo donde la marca hace su trabajo; por encima del 18 % se come la foto.
  */
  anchoRelativo: 0.12,
  opacidad: 0.55,
  margenRelativo: 0.025,
};

/* El logotipo se descarga UNA vez por sesión, no una por foto: con una tanda de
   veinte serían veinte peticiones idénticas. */
const cache = new Map<string, Promise<ImageBitmap | null>>();

export function olvidarLogotipo(): void {
  cache.clear();
}

async function cargarLogotipo(url: string): Promise<ImageBitmap | null> {
  let pendiente = cache.get(url);
  if (!pendiente) {
    pendiente = (async () => {
      try {
        const r = await fetch(url);
        if (!r.ok) return null;
        return await createImageBitmap(await r.blob());
      } catch {
        /* Sin logotipo se sigue sin marca en vez de fallar la subida: la foto
           importa más que el sello. */
        return null;
      }
    })();
    cache.set(url, pendiente);
  }
  return pendiente;
}

/**
 * Estampa el logotipo sobre un contexto ya dibujado.
 *
 * Devuelve `true` si se aplicó, `false` si no había logotipo que aplicar, para
 * que quien llame pueda decirlo en la interfaz en vez de dejar creer que sí.
 */
export async function estampar(
  ctx: OffscreenCanvasRenderingContext2D,
  ancho: number,
  alto: number,
  opciones: OpcionesMarca
): Promise<boolean> {
  const logo = await cargarLogotipo(opciones.url);
  if (!logo || logo.width === 0) return false;

  const w = Math.max(24, Math.round(ancho * opciones.anchoRelativo));
  const h = Math.max(12, Math.round((logo.height / logo.width) * w));
  const margen = Math.round(ancho * opciones.margenRelativo);

  const izquierda = opciones.esquina.endsWith('izquierda');
  const arriba = opciones.esquina.startsWith('superior');
  const x = izquierda ? margen : ancho - w - margen;
  const y = arriba ? margen : alto - h - margen;

  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, opciones.opacidad));
  /*
    Una sombra suave detrás. Sin ella, el logotipo blanco desaparece sobre un
    cielo claro y el oscuro sobre una sombra: es lo que hace que la marca se lea
    sobre CUALQUIER foto, que es lo único que se le pide.
  */
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = Math.max(2, Math.round(w * 0.04));
  ctx.drawImage(logo, x, y, w, h);
  ctx.restore();

  return true;
}
