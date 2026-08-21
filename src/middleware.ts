import { defineMiddleware } from 'astro:middleware';

/**
 * Política de contenido ampliada SÓLO para el panel.
 *
 * El gestor de medios necesita WebAssembly: la detección de caras, el
 * reconocimiento de texto y el tratamiento de vídeo corren sobre él. Y la
 * política del diario lo prohíbe —comprobado: `WebAssembly.compile()` responde
 * `CompileError … violates the following CSP directive`—, que es exactamente lo
 * que debe hacer.
 *
 * La tentación es añadir `'wasm-unsafe-eval'` en astro.config y seguir. Sería
 * abrirlo en TODAS las páginas: la portada, las 300 noticias y las tres legales,
 * que las lee cualquiera y donde ese permiso no hace ninguna falta. El panel lo
 * usan seis personas identificadas y con sesión; el periódico, el mundo. No son
 * la misma superficie y no deben tener la misma política.
 *
 * Aquí se toma la que Astro ya ha puesto y se le AÑADE el permiso, en vez de
 * escribir una nueva. Escribiéndola entera habría dos políticas que mantener a
 * la vez, y el día que alguien añadiera una directiva en astro.config, el panel
 * se quedaría sin ella sin que nada avisara.
 *
 * Sólo alcanza a las páginas de servidor, que es donde vive el panel. Las
 * estáticas llevan su política en un <meta> y no pasan por aquí, lo cual está
 * bien: ninguna de ellas es el panel.
 */

/** El permiso mínimo para compilar WebAssembly. NO es `'unsafe-eval'`. */
const PERMISO_WASM = "'wasm-unsafe-eval'";

/** Qué rutas lo reciben. El panel y su API, y nada más. */
function esDelPanel(ruta: string): boolean {
  return ruta === '/admin' || ruta.startsWith('/admin/') || ruta.startsWith('/api/admin/');
}

export const onRequest = defineMiddleware(async (context, next) => {
  const respuesta = await next();

  if (!esDelPanel(context.url.pathname)) return respuesta;

  const politica = respuesta.headers.get('content-security-policy');
  /* Sin política que ampliar no se inventa una: significaría que Astro no la
     ha puesto, y escribir aquí una a medias sería peor que no tocar nada. */
  if (!politica) return respuesta;
  if (politica.includes(PERMISO_WASM)) return respuesta;

  /*
    Se inserta en `script-src`, que es la directiva que gobierna WebAssembly.
    Si no la hubiera —no debería pasar— se deja como está en vez de añadirla al
    final, donde no haría nada y daría la falsa impresión de estar puesto.
  */
  const ampliada = politica.replace(
    /(^|;)(\s*script-src\s)/,
    (todo) => `${todo}${PERMISO_WASM} `
  );

  if (ampliada === politica) return respuesta;

  /* La cabecera se reescribe sobre una copia: la respuesta puede venir con las
     cabeceras inmutables según cómo la haya construido la ruta. */
  const cabeceras = new Headers(respuesta.headers);
  cabeceras.set('content-security-policy', ampliada);

  return new Response(respuesta.body, {
    status: respuesta.status,
    statusText: respuesta.statusText,
    headers: cabeceras,
  });
});
