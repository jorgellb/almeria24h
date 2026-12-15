/**
 * Marca los audios propios para pedirlos con permiso (`crossorigin="anonymous"`).
 *
 * El reproductor de las noticias (ReproductorAudio.astro) pasa el sonido por un
 * analizador para pintar las barras. Si el audio viene de otro dominio —cms, o la
 * descarga del informativo, que acaba allí— y se pidió sin permiso, el navegador
 * le da silencio al analizador y no se oye nada: es lo que pasó el 15-dic, cuando
 * los audios dejaron de servirse desde la propia web.
 *
 * Solo se marcan los de la propia web (dirección relativa) y los de `origenes`,
 * que son los que dan el permiso (cms lo da a sus audios). Un audio de otro sitio
 * se deja como está: pedido con permiso y sin que ese sitio lo dé, no cargaría.
 * El reproductor solo mide los que llevan la marca.
 */
export function audiosConPermiso(html: string, origenes: string[]): string {
  const propios = new Set(origenes.map((o) => o.replace(/\/+$/, '')));
  const esPropio = (src: string) => {
    if (src.startsWith('/') && !src.startsWith('//')) return true;
    try {
      return propios.has(new URL(src).origin);
    } catch {
      return false;
    }
  };
  return html.replace(/<audio\b([^>]*)>([\s\S]*?)<\/audio>/gi, (entero, atributos: string, dentro: string) => {
    if (/\bcrossorigin\b/i.test(atributos)) return entero;
    const src = /\bsrc="([^"]*)"/i.exec(atributos)?.[1] ?? /<source\b[^>]*\bsrc="([^"]*)"/i.exec(dentro)?.[1];
    if (!src || !esPropio(src)) return entero;
    return `<audio crossorigin="anonymous"${atributos}>${dentro}</audio>`;
  });
}
