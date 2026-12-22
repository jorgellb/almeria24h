import { defineMiddleware } from 'astro:middleware';
import { envSecreto } from './lib/env';
import { GestorCaido, GestorSaturado, wordpress } from './lib/wordpress/cliente';
import { redireccionAntigua, seccionDeCategoria, type ConsultasAntiguas } from './lib/direccionesAntiguas';
import { episodiosPublicos } from './lib/cms/episodios';
import { categoriasWP, entradasWP } from './lib/wordpress/noticias';
import { gestorActivo } from './lib/wordpress/gestor';
import { sinBarraFinal } from './lib/seo/barraFinal';
import { redireccionSeo } from './lib/seo/redirecciones';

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

/**
 * Lo que el panel necesita y el diario no.
 *
 * Cada entrada es una directiva y el permiso que se le AÑADE, nunca la
 * política entera: así, el día que alguien toque `astro.config` para el
 * diario, el panel hereda el cambio en vez de quedarse con una copia vieja.
 *
 *   · `script-src 'wasm-unsafe-eval'` — el gestor de medios compila
 *     WebAssembly: detección de caras, reconocimiento de texto y vídeo.
 *     NO es `'unsafe-eval'`.
 *
 *   · `frame-src 'self'` — la vista previa de la portada va en un <iframe> de
 *     esta misma casa. La política del diario abre `frame-src` sólo a YouTube,
 *     porque en una noticia lo único que se incrusta es un vídeo; un marco
 *     propio no tenía por qué caber ahí. Sin esto el navegador tira el marco y
 *     enseña «Este contenido está bloqueado», que es lo que hacía.
 *
 *     `frame-ancestors 'self'` no valía: ésa dice quién puede enmarcarnos a
 *     NOSOTROS, y la que decide qué podemos enmarcar es `frame-src`. Son dos
 *     preguntas distintas y se confunden con facilidad.
 */
const PERMISOS_DEL_PANEL: Array<{ directiva: string; permiso: string }> = [
  { directiva: 'script-src', permiso: "'wasm-unsafe-eval'" },
  { directiva: 'frame-src', permiso: "'self'" },
];

/** Qué rutas lo reciben. El panel y su API, y nada más. */
function esDelPanel(ruta: string): boolean {
  return ruta === '/admin' || ruta.startsWith('/admin/') || ruta.startsWith('/api/admin/');
}

/**
 * Añade un permiso a una directiva de la política, si no lo tenía ya.
 *
 * Trabaja sobre el trozo de la directiva y no sobre la cadena entera, que es
 * la diferencia entre comprobar bien y creer que se comprueba: `'self'` sale
 * media docena de veces en cualquier política, así que preguntar si la cadena
 * lo contiene diría que sí siempre y `frame-src` no llegaría a recibirlo nunca.
 *
 * Devuelve la política intacta si la directiva no existe o si el permiso ya
 * estaba, para que quien llama pueda comparar y no tocar la cabecera en vano.
 */
function conPermiso(politica: string, directiva: string, permiso: string): string {
  const partes = politica.split(';');

  const indice = partes.findIndex((parte) => parte.trim().startsWith(`${directiva} `));
  if (indice === -1) return politica;

  /* Se comparan piezas completas: sin esto, `'self'` daría por bueno un
     `'self-something'` y `script-src` daría por bueno el `'wasm-unsafe-eval'`
     que en realidad vive en otra directiva. */
  const piezas = partes[indice].trim().split(/\s+/);
  if (piezas.includes(permiso)) return politica;

  partes[indice] = ` ${directiva} ${permiso} ${piezas.slice(1).join(' ')}`;
  return partes.join(';');
}

/**
 * El frente de pruebas no debe salir en los buscadores. Con SIN_INDEXAR=1 toda
 * respuesta, redirecciones incluidas, lleva `X-Robots-Tag`. Se lee en cada
 * petición: quitarla en Coolify basta para indexar, sin volver a compilar.
 */
/** Lo que las direcciones antiguas preguntan al gestor (con la caché de siempre). */
const CONSULTAS_ANTIGUAS: ConsultasAntiguas = {
  // Cualquier sección de primer nivel, salga o no en el menú (lib/direccionesAntiguas.ts).
  seccionDe: async (slug) => seccionDeCategoria(await categoriasWP(), slug),
  direccionDeId: async (id) => {
    const [noticia] = await entradasWP({ ids: [id], limite: 1, sinCuerpo: true });
    if (noticia) return `/${noticia.slug}/`;
    // Los episodios ya están en memoria: la lista es la del archivo del podcast.
    const episodio = (await episodiosPublicos()).find((e) => e.id === id);
    return episodio ? `/podcast/${episodio.slug}` : null;
  },
};

export const onRequest = defineMiddleware(async (context, next) => {
  let respuesta: Response;
  try {
    respuesta = await responder(context, next);
  } catch (error) {
    // El gestor no da abasto (lib/wordpress/cliente.ts): que vuelvan en un momento.
    // Caído y sin copia que servir: 503, nunca un 404, que es decirle a Google que ya no existe.
    if (error instanceof GestorCaido) {
      console.error('[wordpress] 503 en', context.url.pathname, error.message);
      return new Response('Ahora mismo no podemos cargar esta página. Vuelve a intentarlo en unos minutos.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60', 'Cache-Control': 'no-store' },
      });
    }
    if (!(error instanceof GestorSaturado)) throw error;
    return new Response('Hay mucha gente leyendo ahora mismo. Vuelve a cargar la página en unos segundos.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '10', 'Cache-Control': 'no-store' },
    });
  }
  /*
    Un fichero de _astro que no está nunca se guarda en Cloudflare. Durante el
    relevo de contenedores de un despliegue, el viejo contesta 404 a los ficheros
    del nuevo; sin esta cabecera el borde se quedaba ese 404 unos minutos y la web
    salía sin estilos ni JavaScript (19-dic).
  */
  if (respuesta.status === 404 && context.url.pathname.startsWith('/_astro/')) {
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.set('Cache-Control', 'no-store');
    respuesta = new Response(respuesta.body, { status: 404, statusText: respuesta.statusText, headers: cabeceras });
  }
  if (envSecreto('SIN_INDEXAR') !== '1') return respuesta;
  /* Sobre una copia, como la CSP: una redirección trae las cabeceras inmutables. */
  const cabeceras = new Headers(respuesta.headers);
  cabeceras.set('x-robots-tag', 'noindex, nofollow');
  return new Response(respuesta.body, {
    status: respuesta.status,
    statusText: respuesta.statusText,
    headers: cabeceras,
  });
});

async function responder(
  context: Parameters<Parameters<typeof defineMiddleware>[0]>[0],
  next: Parameters<Parameters<typeof defineMiddleware>[0]>[1],
): Promise<Response> {
  if (wordpress) {
    const ruta = context.url.pathname;
    // La salud del contenedor no espera a nada (src/pages/salud.ts).
    if (ruta === '/salud') return next();
    if (ruta === '/admin' || ruta === '/admin/') return context.redirect(wordpress + '/wp-admin/', 302);
    if (esDelPanel(ruta) || ruta === '/api/admin') return new Response(null, { status: 404 });
    // Sin el plugin o sin la clave no hay dónde guardar: el formulario manda al correo.
    if (ruta === '/api/contacto' && !gestorActivo()) return new Response(null, { status: 404 });
    if (/^\/podcasts\/actualidad-almanzora\/?$/.test(ruta)) return context.redirect('/podcast', 301);
    // Una sola dirección por sección, episodio y página suelta: sin la barra final (lib/seo/barraFinal.ts).
    const sinBarra = sinBarraFinal(ruta);
    if (sinBarra) return context.redirect(sinBarra + context.url.search, 301);
    // Noticias publicadas dos veces y fichas de municipio (lib/seo/redirecciones.ts).
    const seo = redireccionSeo(ruta);
    if (seo) return context.redirect(seo + context.url.search, 301);
    // Lo que servía el WordPress de siempre y aquí no existe (fotos, escritorio, mapas, paginación…).
    const antigua = await redireccionAntigua(context.url, wordpress, CONSULTAS_ANTIGUAS);
    if (antigua) return context.redirect(antigua.destino, antigua.estado);
    if (context.originPathname.startsWith('/entrada/') && /^\/entrada\/[a-z\d_%-]+\/?$/i.test(ruta)) {
      return context.redirect('/' + ruta.split('/')[2] + '/' + context.url.search, 301);
    }
    return next();
  }
  const respuesta = await next();

  if (!esDelPanel(context.url.pathname)) return respuesta;

  const politica = respuesta.headers.get('content-security-policy');
  /* Sin política que ampliar no se inventa una: significaría que Astro no la
     ha puesto, y escribir aquí una a medias sería peor que no tocar nada. */
  if (!politica) return respuesta;

  /*
    Se van insertando uno a uno, cada permiso dentro de SU directiva.

    Si una directiva no está en la política, se deja como está en vez de
    añadirla al final: escribirla entera aquí significaría mantener dos
    políticas en paralelo, y un permiso suelto al final no gobierna nada pero
    da la falsa impresión de estar puesto.
  */
  let ampliada = politica;
  for (const { directiva, permiso } of PERMISOS_DEL_PANEL) {
    ampliada = conPermiso(ampliada, directiva, permiso);
  }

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
}
