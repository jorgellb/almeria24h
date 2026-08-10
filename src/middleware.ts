import type { MiddlewareHandler } from 'astro';

/**
 * Cabeceras de seguridad para todas las respuestas.
 *
 * Estaban en vercel.json, que fuera de Vercel no lo lee nadie. Al mover el
 * portal a un servidor propio se irían en silencio: la web seguiría
 * funcionando y nadie notaría que ha dejado de protegerse.
 */

const CABECERAS: Record<string, string> = {
  // Obliga a HTTPS durante un año.
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  // El navegador no adivina el tipo de un fichero.
  'X-Content-Type-Options': 'nosniff',
  // Al salir a otro sitio sólo se manda el dominio, no la ruta leída.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  /*
    Nadie puede meter el diario en un marco salvo él mismo. Evita el secuestro
    de clics: una capa invisible encima que convierte un clic normal en otra
    cosa.
  */
  'Content-Security-Policy': "frame-ancestors 'self'",
  'X-Frame-Options': 'SAMEORIGIN',
  // Se renuncia a permisos que esta web no usa; si un anuncio de terceros
  // pidiera cámara o localización, el navegador se lo niega.
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

export const onRequest: MiddlewareHandler = async (contexto, siguiente) => {
  const respuesta = await siguiente();

  for (const [clave, valor] of Object.entries(CABECERAS)) {
    respuesta.headers.set(clave, valor);
  }

  // El panel y la API no aportan nada a un buscador.
  const ruta = contexto.url.pathname;
  if (ruta.startsWith('/admin') || ruta.startsWith('/api/')) {
    respuesta.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return respuesta;
};
