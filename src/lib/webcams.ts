/**
 * Las cámaras del Ayuntamiento de Vera a través de la web: /api/webcams/vera/<cámara>.
 *
 * Su página las enseña en vídeo directo desde su servidor de cámaras
 * (ZoneMinder). Aquí se le pide una sola imagen de cada cámara cada pocos
 * segundos, la pidan cuantos lectores la pidan, y se sirve reducida y en
 * WebP. La vista grande va «casi en directo» (?vivo=1) y pide cada segundo:
 * ahí la imagen vale 900 ms, para que cada petición del lector traiga una
 * nueva. Al Ayuntamiento le llega, como mucho, algo más de una por segundo y
 * por cámara abierta, la miren cuantos la miren, y entre todas las cámaras
 * nunca más de VIVOS_POR_SEGUNDO: su línea va justa (con un solo vídeo suyo
 * ya da menos de una imagen por segundo a tamaño completo). Por encima del
 * tope, quien mira en vivo recibe la última imagen que haya. Así el servidor del Ayuntamiento no carga con nuestras visitas, la
 * dirección de su servidor (lleva usuario y clave) no sale en nuestras
 * páginas y las imágenes vienen de nuestra web, como todo lo demás.
 *
 * La dirección va en VERA_WEBCAMS_URL, con el usuario y la clave dentro:
 * la de la imagen suelta de su página, sin el número de cámara. Sin ella el
 * bloque dice «sin señal» y el registro lo avisa una vez.
 *
 * Solo servidor: usa sharp.
 */
import sharp from 'sharp';
import { camaraVera, type CamaraVera } from '../data/camarasVera';

/** Los anchos que se sirven: la tarjeta y la vista grande. */
export const ANCHOS_WEBCAM = [480, 960] as const;

/** Lo que vale una imagen antes de pedir otra: para las tarjetas y para la vista grande (que pide cada segundo). */
const VIGENCIA = 10_000;
const VIGENCIA_EN_VIVO = 900;
/** Lo más que se le pide en vivo, sumando todas las cámaras. */
const VIVOS_POR_SEGUNDO = 2;
/** Lo que se sigue enseñando la última imagen si la cámara deja de contestar. */
const CADUCIDAD = 10 * 60_000;
/** Tras un fallo, lo que se espera antes de volver a preguntar. */
const PAUSA_TRAS_FALLO = 30_000;
/** Lo que se espera a su servidor. */
const ESPERA = 8_000;
/** Una imagen suelta a la mitad de tamaño pesa medio mega; más de 3 MB no es una imagen suelta. */
const TOPE = 3 * 1024 * 1024;

/** La dirección de la imagen suelta de una cámara: la base con su usuario, el monitor y a la mitad de tamaño. */
export function urlDeCamara(base: string, monitor: number): string {
  const url = new URL(base);
  url.searchParams.set('monitor', String(monitor));
  // Una imagen y se acaba: con mode=jpeg sería el vídeo, que no termina nunca.
  url.searchParams.set('mode', 'single');
  url.searchParams.set('scale', '50');
  return url.href;
}

interface Fotograma {
  captura: number;
  jpeg: Uint8Array;
  webp: Map<number, Promise<Uint8Array>>;
}

interface Opciones {
  /** VERA_WEBCAMS_URL; vacía, nada que pedir. */
  base: string;
  traer?: typeof fetch;
  ahora?: () => number;
  vigenciaMs?: number;
  vigenciaEnVivoMs?: number;
  vivosPorSegundo?: number;
  caducidadMs?: number;
  pausaTrasFalloMs?: number;
  avisar?: (mensaje: string) => void;
}

const texto = (cuerpo: string, status: number, cache: string) =>
  new Response(cuerpo, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': cache, 'X-Robots-Tag': 'noindex' },
  });

/** Lee la respuesta entera, pero corta en cuanto pase del tope. */
async function leerConTope(respuesta: Response, tope: number): Promise<Uint8Array> {
  const lector = respuesta.body?.getReader();
  if (!lector) throw new Error('respuesta vacía');
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > tope) {
      await lector.cancel();
      throw new Error('demasiado grande para ser una imagen suelta');
    }
    trozos.push(value);
  }
  const datos = new Uint8Array(total);
  let desde = 0;
  for (const trozo of trozos) {
    datos.set(trozo, desde);
    desde += trozo.byteLength;
  }
  return datos;
}

export function crearCamaras({
  base,
  traer = fetch,
  ahora = Date.now,
  vigenciaMs = VIGENCIA,
  vigenciaEnVivoMs = VIGENCIA_EN_VIVO,
  vivosPorSegundo = VIVOS_POR_SEGUNDO,
  caducidadMs = CADUCIDAD,
  pausaTrasFalloMs = PAUSA_TRAS_FALLO,
  avisar = (mensaje) => console.warn(mensaje),
}: Opciones) {
  const ultimas = new Map<string, Fotograma>();
  const enCurso = new Map<string, Promise<Fotograma | null>>();
  const pausaHasta = new Map<string, number>();
  /** Las que están fallando: el fallo y la vuelta se apuntan una vez, no en cada intento. */
  const caidas = new Set<string>();
  /** Cuándo empezaron las peticiones que se hicieron solo por el modo en vivo, en el último segundo. */
  const vivosRecientes: number[] = [];
  let avisadoSinBase = false;

  function quedaSitioEnVivo(): boolean {
    while (vivosRecientes.length && ahora() - vivosRecientes[0] >= 1_000) vivosRecientes.shift();
    return vivosRecientes.length < vivosPorSegundo;
  }

  async function pedir(c: CamaraVera): Promise<Fotograma> {
    // La hora de la imagen es la de cuando se pide, no la de cuando acaba de
    // llegar: es más cercana a cuando la tomó la cámara, y quien mira en vivo
    // cada segundo no se queda con la anterior porque el servidor tarde.
    const captura = ahora();
    const respuesta = await traer(urlDeCamara(base, c.monitor), {
      signal: AbortSignal.timeout(ESPERA),
      // Una redirección sería su página de entrada o un error: nunca la imagen.
      redirect: 'error',
      headers: { Accept: 'image/jpeg' },
    });
    if (!respuesta.ok) {
      await respuesta.body?.cancel();
      throw new Error(`contesta ${respuesta.status}`);
    }
    const jpeg = await leerConTope(respuesta, TOPE);
    if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('lo que llega no es una imagen JPEG');
    return { captura, jpeg, webp: new Map() };
  }

  async function fotograma(c: CamaraVera, vigencia: number): Promise<Fotograma | null> {
    const ultima = ultimas.get(c.id);
    const vale = (f: Fotograma | undefined) => (f && ahora() - f.captura < caducidadMs ? f : null);
    if (ultima && ahora() - ultima.captura < vigencia) return ultima;
    if ((pausaHasta.get(c.id) ?? 0) > ahora()) return vale(ultima);

    let pedido = enCurso.get(c.id);
    // A las tarjetas aún les valdría: pedir otra es solo por el modo en vivo, y eso tiene tope común.
    const soloPorVivo = ultima !== undefined && ahora() - ultima.captura < vigenciaMs;
    if (!pedido && soloPorVivo) {
      if (!quedaSitioEnVivo()) return ultima;
      vivosRecientes.push(ahora());
    }
    if (!pedido) {
      pedido = pedir(c)
        .then((nuevo) => {
          ultimas.set(c.id, nuevo);
          pausaHasta.delete(c.id);
          if (caidas.delete(c.id)) avisar(`[webcams] ${c.id}: vuelve a dar imagen`);
          return nuevo;
        })
        .catch((error: unknown) => {
          pausaHasta.set(c.id, ahora() + pausaTrasFalloMs);
          if (!caidas.has(c.id)) {
            caidas.add(c.id);
            // Solo el motivo: la dirección lleva el usuario y la clave.
            avisar(`[webcams] ${c.id}: sin imagen (${error instanceof Error ? error.message : 'error'})`);
          }
          return null;
        })
        .finally(() => enCurso.delete(c.id));
      enCurso.set(c.id, pedido);
    }
    return (await pedido) ?? vale(ultimas.get(c.id));
  }

  function reducir(f: Fotograma, ancho: number): Promise<Uint8Array> {
    let webp = f.webp.get(ancho);
    if (!webp) {
      webp = sharp(f.jpeg)
        .resize({ width: ancho, withoutEnlargement: true })
        .webp({ quality: 74, effort: 3 })
        .toBuffer()
        .then((b) => new Uint8Array(b));
      f.webp.set(ancho, webp);
      webp.catch(() => f.webp.delete(ancho));
    }
    return webp;
  }

  return {
    /** La respuesta para /api/webcams/vera/<id>?ancho=<480|960>[&vivo=1]. */
    async servir(id: string, anchoPedido: string | null, vivo = false): Promise<Response> {
      const c = camaraVera(id);
      if (!c) return texto('No hay ninguna cámara con ese nombre', 404, 'public, max-age=300');
      const ancho = anchoPedido === null ? ANCHOS_WEBCAM[0] : Number(anchoPedido);
      if (!(ANCHOS_WEBCAM as readonly number[]).includes(ancho)) return texto('Ancho no válido', 400, 'public, max-age=300');
      if (!base) {
        if (!avisadoSinBase) {
          avisadoSinBase = true;
          avisar('[webcams] falta VERA_WEBCAMS_URL: las cámaras de Vera salen «sin señal»');
        }
        return texto('Sin señal', 503, 'no-store');
      }

      const vigencia = vivo ? vigenciaEnVivoMs : vigenciaMs;
      const f = await fotograma(c, vigencia);
      const webp = f && (await reducir(f, ancho).catch(() => null));
      if (!f || !webp) {
        const r = texto('Sin señal', 503, 'no-store');
        r.headers.set('Retry-After', '30');
        return r;
      }
      // Lo que le queda de vida a esta imagen: hasta entonces, el navegador puede quedársela.
      const resto = Math.max(1, Math.ceil((f.captura + vigencia - ahora()) / 1000));
      return new Response(new Uint8Array(webp), {
        headers: {
          'Content-Type': 'image/webp',
          'Content-Length': String(webp.byteLength),
          'Cache-Control': `public, max-age=${resto}`,
          'Last-Modified': new Date(f.captura).toUTCString(),
          'X-Content-Type-Options': 'nosniff',
          'X-Robots-Tag': 'noindex',
        },
      });
    },
  };
}
