import { rutaPropia } from './subidas.ts';

/**
 * Los audios de cms en el texto de una noticia (`<audio src>` y `<source src>`), por
 * su dirección propia `/audio/…` (lib/subidas.ts): así suenan aunque cms no se pueda
 * alcanzar desde fuera (bloqueo de LaLiga, 20-dic). Va después del saneado. Lo que no
 * es un audio de la biblioteca de cms —otros sitios, vídeos, enlaces de descarga— se
 * queda como estaba.
 */
export function audiosDeLaWeb(html: string, cms: string): string {
  return html.replace(/<(audio|source)\b[^>]*>/gi, (etiqueta) =>
    etiqueta.replace(/(\ssrc=")([^"]*)"/i, (entero, antes: string, src: string) => {
      const propia = rutaPropia(src.replace(/&amp;/g, '&'), cms, 'audio');
      return propia ? `${antes}${propia}"` : entero;
    }),
  );
}
