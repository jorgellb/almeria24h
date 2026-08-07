import sanitizeHtml from 'sanitize-html';

/**
 * Saneado del HTML que produce el editor visual.
 *
 * Es obligatorio y va en el SERVIDOR. El editor genera HTML, y sin filtrarlo
 * cualquiera con acceso al panel —o cualquiera que consiga llamar a la API—
 * podría inyectar <script> en la portada del diario. Se usa una lista blanca:
 * lo que no esté permitido, fuera. Es más seguro que intentar enumerar lo
 * peligroso, porque la lista de lo peligroso nunca está completa.
 */

const CONFIG: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'h2', 'h3', 'h4',
    'ul', 'ol', 'li',
    'blockquote', 'a', 'img', 'figure', 'figcaption', 'hr',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
  },
  // Sin data: ni javascript:, que son las vías clásicas de colar código.
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  transformTags: {
    // Un enlace a otro sitio siempre con rel de seguridad: sin noopener, la
    // página de destino puede manipular la nuestra a través de window.opener.
    a: (tagName, attribs) => {
      const href = attribs.href ?? '';
      const externo = /^https?:\/\//i.test(href);
      return {
        tagName,
        attribs: {
          ...attribs,
          ...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
        },
      };
    },
  },
  // Se descarta el contenido de las etiquetas prohibidas, no sólo la etiqueta.
  nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript', 'iframe'],
};

export function sanitizeBody(html: string): string {
  return sanitizeHtml(html, CONFIG);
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
    /<\/(p|h[1-6]|li|div|blockquote|figcaption|tr)>|<br\s*\/?>/gi,
    ' '
  );

  return sanitizeHtml(conSeparadores, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}
