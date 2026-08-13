/**
 * Servidor del portal. Es la única forma admitida de arrancarlo: tanto el
 * contenedor como `npm start` pasan por aquí.
 *
 * Existe por las cabeceras de seguridad. El servidor que genera Astro atiende
 * por un lado las páginas estáticas —la portada y las 300 noticias, o sea casi
 * todo el diario— y por otro las rutas que necesitan servidor. El middleware de
 * Astro sólo alcanza a las segundas, así que las cabeceras se estaban poniendo
 * en /seccion, /admin y la API, y faltaban justo donde entra el lector. Medido:
 *
 *   /                      — ninguna —
 *   /noticia/…             — ninguna —
 *   /seccion/sucesos       las seis
 *
 * Poniéndolas aquí, delante de todo, no hay respuesta que se escape.
 */

import http from 'node:http';

// El módulo de Astro arranca su propio servidor al importarlo si no se le dice
// lo contrario, y entonces sobraría este.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';

const { handler } = await import('./dist/server/entry.mjs');

const CABECERAS = {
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

const servidor = http.createServer((peticion, respuesta) => {
  for (const [clave, valor] of Object.entries(CABECERAS)) {
    respuesta.setHeader(clave, valor);
  }

  // El panel y la API no aportan nada a un buscador.
  const ruta = (peticion.url ?? '/').split('?')[0];
  const esPanel = ruta === '/admin' || ruta.startsWith('/admin/');
  if (esPanel || ruta.startsWith('/api/')) {
    respuesta.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }

  /*
    El panel no se guarda en ninguna caché intermedia. Lo declaraba vercel.json,
    que fuera de Vercel no lee nadie; al mudarse el portal se quedó sin esta
    cabecera y nada avisaba. Las respuestas de la API ya la traen puesta una a
    una, pero el HTML del panel no.
  */
  if (esPanel) {
    respuesta.setHeader('Cache-Control', 'no-store');
  }

  handler(peticion, respuesta);
});

const puerto = Number(process.env.PORT ?? 4321);
// 0.0.0.0 y no localhost: dentro de un contenedor, escuchar sólo en localhost
// deja el servidor inalcanzable desde fuera aunque el puerto esté publicado.
const anfitrion = process.env.HOST ?? '0.0.0.0';

servidor.listen(puerto, anfitrion, () => {
  console.log(`[portal] escuchando en http://${anfitrion}:${puerto}`);
  precalentar();
});

/**
 * Pide un par de páginas a sí mismo nada más arrancar.
 *
 * Las secciones y la Agenda salen a buscar fuera —a WordPress y Blogger las
 * unas, a Turismo Levante la otra— y guardan el resultado en memoria. Como esa
 * memoria nace vacía en cada despliegue, el primero que entraba pagaba la
 * espera entera: 3,4 s en una sección y 2,7 s en la Agenda, medidos.
 *
 * Haciéndolo aquí, esa espera la paga el contenedor mientras nadie mira. Si
 * falla no importa: es un adelanto, no un requisito, y la página volverá a
 * intentarlo cuando llegue el primer lector de verdad.
 */
function precalentar() {
  const rutas = ['/seccion/noticias', '/agenda'];

  for (const ruta of rutas) {
    fetch(`http://127.0.0.1:${puerto}${ruta}`, {
      headers: { 'User-Agent': 'Almeria24h/precalentado' },
      signal: AbortSignal.timeout(20_000),
    })
      .then((r) => console.log(`[portal] precalentado ${ruta} (${r.status})`))
      .catch((error) => console.warn(`[portal] no se pudo precalentar ${ruta}:`, error.message));
  }
}

/*
  Al desplegar, Coolify manda SIGTERM y espera. Sin esto el proceso muere de
  golpe y corta la petición que estuviera sirviendo —o la emisión de la radio—
  en mitad de la frase.
*/
for (const señal of ['SIGTERM', 'SIGINT']) {
  process.on(señal, () => {
    servidor.close(() => process.exit(0));
    // Si alguna conexión se resiste (la radio no termina nunca), no se espera
    // eternamente.
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}
