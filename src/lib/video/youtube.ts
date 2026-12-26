/**
 * Lo mínimo de YouTube que necesitan el panel y la portada.
 *
 * No importa nada del servidor: lo usan islas de React que corren en el
 * navegador, y arrastrar `pg` hasta aquí dejaría el panel sin montarse.
 *
 * POR QUÉ LA LISTA ES CURADA Y NO AUTOMÁTICA. Se probaron tres formas de sacar
 * los shorts de un canal sin clave de API, y ninguna vale:
 *
 *   · El RSS del canal (`feeds/videos.xml?channel_id=…`) devuelve los quince
 *     últimos vídeos, pero NO dice cuáles son shorts: no hay duración ni
 *     proporción en el feed.
 *   · Pedir `youtube.com/shorts/<id>` y mirar si redirige —el truco habitual—
 *     muere en la página de consentimiento de la UE: redirigen todos.
 *   · El oEmbed oficial devuelve las medidas del REPRODUCTOR (200×113), no las
 *     del vídeo, así que un short y un vídeo apaisado se ven iguales.
 *
 * Quedaba la API de datos de YouTube, con clave y cuota. Se descarta porque
 * añade una dependencia externa que puede caerse en el build de la portada, y
 * sobre todo porque en un diario la curación NO es un incoveniente: todo lo
 * demás de esta portada se elige a mano. Sacar automáticamente los quince
 * últimos vídeos significa que una prueba de cámara o cuatro clips casi
 * idénticos de un incendio salen en la primera página sin que nadie los mire
 * —y eso es exactamente lo que hay hoy en ese canal—.
 *
 * El panel sí trae el feed para no tener que copiar direcciones a mano: se ven
 * los últimos del canal y se elige. Curado, pero de dos clics.
 */

/** Un vídeo tal y como se guarda y se pinta. */
export interface Video {
  id: number;
  /** El identificador de YouTube, once caracteres. */
  youtube_id: string;
  titulo: string;
  /** Orden en la fila. Menor, más a la izquierda. */
  orden: number;
  activo: boolean;
}

/**
 * Saca el identificador de cualquier forma en que se pegue una dirección.
 *
 * Acepta las cuatro que se usan —`/shorts/`, `/watch?v=`, `youtu.be/` y el
 * identificador pelado— porque quien copia del móvil, del navegador o del
 * botón de compartir obtiene una distinta cada vez, y exigir un formato
 * concreto convierte una tarea de dos segundos en un motivo de queja.
 *
 * Devuelve null si no hay nada reconocible: es mejor rechazarlo en el panel
 * que guardar una cadena rara y descubrirlo cuando la portada enseñe un hueco.
 */
export function idDeYoutube(entrada: string): string | null {
  const texto = entrada.trim();
  if (!texto) return null;

  /* Identificador pelado. Son once caracteres del alfabeto de URL. */
  if (/^[A-Za-z0-9_-]{11}$/.test(texto)) return texto;

  const patrones = [
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/watch\?(?:.*&)?v=([A-Za-z0-9_-]{11})/,
    /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
  ];

  for (const patron of patrones) {
    const encontrado = texto.match(patron);
    if (encontrado) return encontrado[1];
  }

  return null;
}

/**
 * La miniatura.
 *
 * `hqdefault` y no `maxresdefault`: el máximo no existe para todos los vídeos
 * —YouTube sólo lo genera si el original da resolución— y cuando falta
 * devuelve una imagen gris de 120×90 que en la fila se ve como un hueco roto.
 * `hqdefault` existe siempre.
 *
 * Sale 480×360, o sea apaisada, aunque el vídeo sea vertical: YouTube encaja
 * el fotograma vertical en el centro con franjas negras a los lados. Por eso
 * la tarjeta la recorta al centro con `object-cover` en vez de enseñarla
 * entera, y así se ve como lo que es.
 */
export function miniaturaDe(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

/**
 * La dirección del reproductor incrustado.
 *
 * `youtube-nocookie.com` y no `youtube.com`: es el dominio sin seguimiento, y
 * es además el que la política de contenido del diario tiene permitido en
 * `frame-src`. Con el otro, el navegador tiraría el marco.
 *
 * `enablejsapi=1` hace falta para los mandos de fuera. Los botones de silencio
 * y reproducción no tocan el reproductor por dentro —eso exigiría cargar el
 * script de YouTube, que la política de contenido tampoco permite—, sino que
 * le mandan órdenes con `postMessage`, que es lo que esta bandera habilita.
 *
 * Arranca SIN SONIDO a propósito. No es una preferencia: ningún navegador deja
 * que un vídeo empiece solo con audio, y sin `mute=1` el reproductor
 * sencillamente no arranca y el lector ve un cuadro negro.
 */
export function urlDeReproductor(youtubeId: string, origen: string): string {
  const parametros = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
    enablejsapi: '1',
    origin: origen,
  });
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?${parametros}`;
}

/**
 * Una orden para un reproductor incrustado que lleve `enablejsapi=1` («mute»,
 * «unMute», «pauseVideo»…). Con `postMessage` y no con la biblioteca de YouTube:
 * ver BloqueVideos.tsx.
 */
export function ordenarAlReproductor(marco: HTMLIFrameElement | null, funcion: string): void {
  marco?.contentWindow?.postMessage(
    JSON.stringify({ event: 'command', func: funcion, args: [] }),
    'https://www.youtube-nocookie.com'
  );
}

/** Para compartir y para el botón de «ver en YouTube». */
export function urlPublica(youtubeId: string): string {
  return `https://www.youtube.com/shorts/${youtubeId}`;
}

/** El canal del diario. Sale en el botón de la cabecera del bloque. */
export const CANAL_URL = 'https://www.youtube.com/@ActualidadAlmanzora';

/**
 * De dónde saca el panel los últimos vídeos del canal.
 *
 * Es el RSS público de YouTube: no pide clave ni tiene cuota. Se consulta
 * SÓLO desde el panel, nunca al pintar la portada, para que un tropiezo de
 * YouTube no pueda afectar a la página principal del diario.
 */
export const CANAL_ID = 'UCaCAlWPYcoN-zrNTlH2DAiw';
export const CANAL_FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${CANAL_ID}`;
