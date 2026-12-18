import sanitizeHtml from 'sanitize-html';
import { fotoATamanoPropio } from '../fotos.ts';

/**
 * Saneado del HTML que produce el editor visual.
 *
 * Es obligatorio y va en el SERVIDOR. El editor genera HTML, y sin filtrarlo
 * cualquiera con acceso al panel —o cualquiera que consiga llamar a la API—
 * podría inyectar <script> en la portada del diario. Se usa una lista blanca:
 * lo que no esté permitido, fuera. Es más seguro que intentar enumerar lo
 * peligroso, porque la lista de lo peligroso nunca está completa.
 */

/** Alineaciones admitidas. Cualquier otro valor de `style` se descarta. */
const ALINEACIONES = [/^left$/, /^center$/, /^right$/, /^justify$/];

/** Los dominios del propio periódico: un enlace a ellos se abre en la misma pestaña. */
const DOMINIOS_PROPIOS = new Set(['www.actualidadalmanzora.es', 'actualidadalmanzora.es']);

/**
 * Un enlace copiado del escritorio de WordPress (`/wp-admin/post.php?post=N&action=edit`):
 * al lector le pide la contraseña del gestor. Se cambia por el enlace corto
 * `/?p=N`, que esta web lleva con un 301 a la noticia (lib/direccionesAntiguas.ts).
 * Había 25 en el archivo (plan SEO, fase 2).
 */
const EDITOR_DE_WORDPRESS =
  /^(?:https?:)?\/\/(?:www\.|cms\.)?actualidadalmanzora\.es\/wp-admin\/post\.php\?(?:[^#]*&)?post=(\d+)(?:[&#]|$)/i;

/**
 * Enlaces sin nada dentro: no se ven, pero Google los lee como enlaces
 * ocultos. Había 60 a una web de publicidad, restos de un banner, en 34
 * noticias (plan SEO, fase 2). Solo los vacíos de verdad y con `href`: un
 * enlace con una foto dentro, aunque vaya envuelta en otra etiqueta, no lo es,
 * y un ancla de destino (`<a id="…"></a>`) tampoco.
 */
const ENLACE_VACIO = /<a\b(?=[^>]*\shref\s*=)[^>]*>(?:\s|&nbsp;|&#160;)*<\/a>/gi;

function esDelPeriodico(href: string): boolean {
  try {
    return DOMINIOS_PROPIOS.has(new URL(href, 'https://enlace.invalid').hostname);
  } catch {
    return false;
  }
}

const CONFIG: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'h2', 'h3', 'h4',
    'ul', 'ol', 'li',
    'blockquote', 'a', 'img', 'figure', 'figcaption', 'hr',
    // Formato fino: resaltado, sub/superíndice y código en línea.
    'mark', 'sub', 'sup', 'code', 'pre',
    // Tablas: resultados, presupuestos, horarios. Muy usadas en local.
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
    // Vídeo incrustado. Ver `allowedIframeHostnames`: sólo YouTube.
    'iframe',
    /*
      Audio y vídeo propios, servidos desde /medios/.

      Se añadieron al traer el archivo de Actualidad Almanzora: allí había 112
      audios y 22 vídeos subidos al propio WordPress —declaraciones de alcaldes,
      entrevistas grabadas—, y sin estas tres etiquetas el saneador los borraba
      enteros. En un medio local eso no es decoración: es la mitad de la
      información de la pieza.

      No abren agujero: no ejecutan nada, los atributos van en lista blanca
      —así que un `onerror` se cae solo— y el esquema queda limitado a http y
      https. `autoplay` se deja fuera a propósito: nadie quiere que una noticia
      empiece a hablarle sola.
    */
    'audio', 'video', 'source',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    // `colwidth` lo escribe el editor al arrastrar el borde de una columna.
    td: ['colspan', 'rowspan', 'colwidth', 'style'],
    th: ['colspan', 'rowspan', 'colwidth', 'style'],
    col: ['style', 'width'],
    p: ['style'],
    h2: ['style'],
    h3: ['style'],
    h4: ['style'],
    li: ['style'],
    iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'title'],
    audio: ['src', 'controls', 'preload', 'loop'],
    video: ['src', 'controls', 'preload', 'poster', 'width', 'height', 'loop', 'playsinline'],
    source: ['src', 'type'],
  },
  /*
    De `style` sólo sobrevive la alineación, y sólo con los cuatro valores de
    siempre. Dejar el atributo entero abriría la puerta a `position: fixed` con
    un enlace superpuesto sobre el resto de la página, que es una técnica de
    engaño conocida, y a cargar recursos externos con `background-image`.
  */
  allowedStyles: {
    '*': { 'text-align': ALINEACIONES },
  },
  /*
    Sólo se admite incrustar vídeo de YouTube, y por su dominio sin cookies de
    seguimiento. Un iframe libre permitiría empotrar cualquier página ajena
    dentro del diario.
  */
  allowedIframeHostnames: ['www.youtube-nocookie.com', 'youtube-nocookie.com'],
  allowIframeRelativeUrls: false,
  // Sin data: ni javascript:, que son las vías clásicas de colar código.
  allowedSchemes: ['http', 'https', 'mailto'],
  /*
    Nada de `//sitio.com`, que es una dirección sin protocolo.

    `sanitize-html` las admite por defecto y NO las considera absolutas, así que
    se colaban por dos sitios a la vez: no las tocaba la comprobación de
    esquemas —no tienen esquema que comprobar— y aquí abajo tampoco contaban
    como enlace externo, de modo que salían sin el `rel` de seguridad. El
    navegador, en cambio, las resuelve al protocolo de la página: en producción,
    `//sitio.com` ES `https://sitio.com`.

    Escribir el enlace entero no cuesta nada y deja claro adónde lleva.
  */
  allowProtocolRelative: false,
  allowedSchemesByTag: {
    img: ['http', 'https'],
    iframe: ['https'],
    audio: ['http', 'https'],
    video: ['http', 'https'],
    source: ['http', 'https'],
  },
  transformTags: {
    // Un enlace a otro sitio siempre con rel de seguridad: sin noopener, la
    // página de destino puede manipular la nuestra a través de window.opener.
    a: (tagName, attribs) => {
      const editor = EDITOR_DE_WORDPRESS.exec(attribs.href ?? '');
      const href = editor ? `/?p=${editor[1]}` : (attribs.href ?? '');
      /* `//sitio.com` cuenta como externo aunque no lleve protocolo: el
         navegador le pone el de la página y sale del diario igual. Con
         `allowProtocolRelative: false` ya no debería llegar ninguno, pero la
         cuenta de qué es externo no debe depender de eso. */
      /* Un enlace absoluto al propio periódico no es externo: abría otra
         pestaña en mitad de la lectura (plan SEO, 18-dic). */
      const externo = /^(https?:)?\/\//i.test(href) && !esDelPeriodico(href);
      return {
        tagName,
        attribs: {
          ...attribs,
          ...(editor ? { href } : {}),
          ...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
        },
      };
    },
  },
  /*
    Se descarta el contenido de las etiquetas prohibidas, no sólo la etiqueta.
    `iframe` ya no está en esta lista porque ahora se admite para YouTube; el
    filtro que lo protege es `allowedIframeHostnames`, no la prohibición.
  */
  nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript'],
  /*
    Un iframe de dominio no permitido pierde el `src` pero la etiqueta queda,
    y como el cuerpo le da proporción 16:9 el resultado era un rectángulo en
    blanco de media pantalla en mitad de la noticia. Si no tiene origen no
    pinta nada: fuera.
  */
  exclusiveFilter: (frame) => frame.tag === 'iframe' && !frame.attribs.src,
};

interface Ajustes {
  /**
   * Las fotos del gestor, por la web: comprimidas en WebP (ver lib/fotos.ts).
   * Solo al pintar la página, nunca al guardar: la importación también limpia
   * con esto y lo que sale se queda en los datos.
   */
  fotosReducidas?: boolean;
}

/*
  Las fotos del texto casi nunca traen su ancho escrito (1 de 261 el 17-dic),
  y se pintan a su tamaño natural con la columna como tope. Con un srcset el
  navegador les daría el ancho de `sizes` y estiraría las pequeñas, así que
  van sin él: la misma foto al mismo tamaño, pero en WebP (fotoATamanoPropio).
*/

function conFotosReducidas(config: sanitizeHtml.IOptions): sanitizeHtml.IOptions {
  return {
    ...config,
    transformTags: {
      ...config.transformTags,
      img: (tagName, attribs) => {
        // Solo acepta fotos de las subidas de cms; lo demás sigue igual y lo filtra el saneado.
        const src = fotoATamanoPropio(attribs.src);
        return { tagName, attribs: src ? { ...attribs, src } : attribs };
      },
    },
  };
}

const CONFIG_CON_FOTOS = conFotosReducidas(CONFIG);

export function sanitizeBody(html: string, { fotosReducidas = false }: Ajustes = {}): string {
  return sanitizeHtml(html.replace(ENLACE_VACIO, ''), fotosReducidas ? CONFIG_CON_FOTOS : CONFIG);
}

/**
 * Texto plano del cuerpo: sirve para la entradilla automática y el buscador.
 *
 * Antes de quitar las etiquetas hay que separar los bloques. Si no,
 * "<h2>Titular</h2><p>Texto" se convierte en "TitularTexto": una palabra
 * inventada que ni se lee bien en la entradilla ni se encuentra al buscar.
 */
export function toPlainText(html: string): string {
  const conSeparadores = html.replace(
    /<\/(p|h[1-6]|li|div|blockquote|figcaption|tr|td|th|caption)>|<br\s*\/?>/gi,
    ' '
  );

  return sanitizeHtml(conSeparadores, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

/*
  Las páginas especiales del gestor (ferias, fiestas, cuadernillos) traen
  bloques que la noticia no necesita: la tarjeta del PDF, la rejilla de
  cuadernillos y el envoltorio del vídeo. Se admiten `div` y `span`, y de
  `class` solo estos nombres: con cualquier otra clase se podría vestir un
  trozo de la página como si fuera del diario. `almanzora-flipbook` marca la
  tarjeta del PDF que el visor convierte en el libro de la feria.
*/
const CONFIG_PAGINA: sanitizeHtml.IOptions = {
  ...CONFIG,
  allowedTags: [...(CONFIG.allowedTags as string[]), 'div', 'span'],
  allowedClasses: {
    div: ['wp-block-file', 'almanzora-flipbook', 'almanzora-cuadernillos', 'wp-block-embed__wrapper'],
    figure: ['almanzora-cuadernillo', 'wp-block-embed'],
    a: ['wp-block-file__button'],
  },
};

const CONFIG_PAGINA_CON_FOTOS = conFotosReducidas(CONFIG_PAGINA);

export function sanitizePagina(html: string, { fotosReducidas = false }: Ajustes = {}): string {
  return sanitizeHtml(html.replace(ENLACE_VACIO, ''), fotosReducidas ? CONFIG_PAGINA_CON_FOTOS : CONFIG_PAGINA);
}
