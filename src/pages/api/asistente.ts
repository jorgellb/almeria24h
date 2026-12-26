import type { APIRoute } from 'astro';
import { getNews } from '../../lib/news';
import { obtenerEntradaPorSlug } from '../../lib/cms/entradas';
import { toPlainText } from '../../lib/cms/sanitize';
import { consumir, origenDe } from '../../lib/limitador';
import { CAMPO_FICHA, comprobarFicha, RECHAZO } from '../../lib/turnstile';
import { CupoAgotadoError, SinClaveError } from '../../lib/asistente/openrouter';
import { CupoDeVisitanteError, hayRedactor, preguntarAlRedactor } from '../../lib/asistente/redactor';
import { clave as claveCache, guardar, huellaDe, leer } from '../../lib/asistente/cache';
import { buscarEnArchivo, paraElModelo } from '../../lib/asistente/buscar';
import { diaDe } from '../../lib/format';
import {
  esIdioma,
  explicarFacil,
  responderConArchivo,
  responderPregunta,
  traducir,
  type Idioma,
} from '../../lib/asistente/prompts';
import { CuerpoDemasiadoGrande, leerJSON, respuestaDemasiadoGrande, TOPE_FORMULARIO } from '../../lib/cuerpo';

export const prerender = false;

/**
 * Modo Servicio: el asistente de lectura.
 *
 * El cliente manda QUÉ pieza y QUÉ quiere, nunca el texto. El servidor lo saca
 * de lo publicado. Así se cumplen tres cosas de golpe:
 *
 *  1. El asistente sólo puede hablar de lo que el diario ha publicado. Es la
 *     regla que separa una herramienta periodística de una máquina de inventar.
 *  2. Nadie puede usar esta ruta como un modelo de lenguaje gratis mandándole
 *     su propio texto, que es lo que pasaría aceptándolo por parámetro.
 *  3. Viaja mucho menos por la red: un slug en vez de la noticia entera.
 */

/** Diez peticiones por minuto y origen. Leer no requiere más. */
const LIMITE = { maximo: 10, ventanaS: 60 };

/** Tope de la pregunta del lector. Más que esto no es una pregunta. */
const MAXIMO_PREGUNTA = 300;

interface Pieza {
  titulo: string;
  texto: string;
}

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/** Los fallos que tienen explicación para el lector; null si es otro, que va al registro. */
function respuestaAlFallo(error: unknown): Response | null {
  if (error instanceof CupoDeVisitanteError) {
    return json({ error: 'Desde esta conexión ya se han hecho 50 consultas en 24 horas. Podrás seguir más adelante.' }, 429);
  }
  if (error instanceof CupoAgotadoError) {
    return json({ error: 'El asistente está muy solicitado ahora mismo. Inténtalo dentro de un rato.' }, 503);
  }
  if (error instanceof SinClaveError) {
    return json({ error: 'El asistente no está configurado.' }, 503);
  }
  return null;
}

/** Busca la pieza entre lo publicado. Si no está, no hay nada de qué hablar. */
async function buscarPieza(tipo: string, slug: string): Promise<Pieza | null> {
  if (tipo === 'entrada') {
    const entrada = await obtenerEntradaPorSlug(slug);
    if (!entrada || entrada.estado !== 'publicada') return null;
    return {
      titulo: entrada.titulo,
      texto: [entrada.entradilla ?? '', toPlainText(entrada.cuerpoHtml)]
        .filter(Boolean)
        .join('\n\n'),
    };
  }

  const { articles } = await getNews();
  const noticia = articles.find((a) => a.slug === slug);
  if (!noticia) return null;

  return {
    titulo: noticia.title,
    texto: [noticia.subtitle, ...noticia.content].filter(Boolean).join('\n\n'),
  };
}

export const POST: APIRoute = async ({ request }) => {
  if (!hayRedactor()) {
    return json({ error: 'El asistente no está configurado.' }, 503);
  }

  const origen = origenDe(request.headers);
  const cupo = consumir(`asistente:${origen}`, LIMITE);
  if (!cupo.permitido) {
    return new Response(
      JSON.stringify({ error: 'Demasiadas peticiones seguidas. Espera un momento.' }),
      {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': String(cupo.esperaS) },
      }
    );
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await leerJSON<Record<string, unknown>>(request, TOPE_FORMULARIO);
  } catch (error) {
    if (error instanceof CuerpoDemasiadoGrande) return respuestaDemasiadoGrande();
    return json({ error: 'Petición mal formada.' }, 400);
  }

  const tipo = cuerpo.tipo === 'entrada' ? 'entrada' : 'noticia';
  const slug = typeof cuerpo.slug === 'string' ? cuerpo.slug.slice(0, 200) : '';
  const accion = String(cuerpo.accion ?? '');

  /*
    Antes de cualquier acción, que todas pueden acabar en el modelo: ¿pregunta
    una persona? Lo que ya está guardado («en fácil», traducciones) también
    pasa por aquí: un robot no tiene por qué recorrer el archivo a través del
    asistente.
  */
  if (!(await comprobarFicha(cuerpo[CAMPO_FICHA], 'asistente', origen))) {
    return json({ error: RECHAZO }, 403);
  }

  /*
    Buscar en el archivo va antes que todo lo demás: es la única acción que no
    trata sobre una noticia concreta, así que no necesita slug ni cargar la
    pieza abierta.
  */
  if (accion === 'buscar') {
    const consulta = String(cuerpo.pregunta ?? '').trim().slice(0, MAXIMO_PREGUNTA);
    if (!consulta) return json({ error: 'Escribe qué quieres buscar.' }, 400);

    try {
      const encontradas = await buscarEnArchivo(consulta, 5);

      /*
        Sin resultados no se llama al modelo. Es lo honrado —no lo hemos
        publicado— y de paso no se paga por una respuesta que sólo podría
        salir de inventarla.
      */
      if (encontradas.length === 0) {
        return json({ texto: 'No hemos publicado nada sobre eso.', fuentes: [], idioma: 'es' });
      }

      const texto = await preguntarAlRedactor(
        responderConArchivo(consulta, paraElModelo(encontradas)),
        origen
      );

      /*
        La búsqueda por palabras es generosa: para «receta de paella» encuentra
        cinco piezas que comparten alguna palabra suelta, y es el modelo quien
        se da cuenta de que ninguna responde. Cuando eso pasa, las fuentes
        sobran: enseñar «no hemos publicado nada» con cinco noticias debajo
        parece un error del programa.
      */
      if (/^no hemos publicado nada/i.test(texto.trim())) {
        return json({ texto: 'No hemos publicado nada sobre eso.', fuentes: [], idioma: 'es' });
      }

      /*
        Las preguntas de seguimiento viajan pegadas a la respuesta, en una
        última línea con formato fijo. Se piden en la misma llamada y no en
        otra aparte: son cuarenta palabras más y evitan pagar dos veces por
        mandarle al modelo las mismas cinco noticias.
      */
      const corte = texto.lastIndexOf('PREGUNTAS:');
      const siguientes =
        corte === -1
          ? []
          : texto
              .slice(corte + 'PREGUNTAS:'.length)
              .split('|')
              .map((p) => p.trim().replace(/^[-–—\d.\s]+/, ''))
              .filter((p) => p.length > 8)
              .slice(0, 3);

      return json({
        texto: corte === -1 ? texto : texto.slice(0, corte).trim(),
        siguientes,
        idioma: 'es',
        /*
          El municipio y la cabecera de origen viajan con cada fuente. En este
          periódico eso no es letra pequeña: son dos cabeceras distintas y la
          proximidad es lo que hace útil la respuesta. La sección de una noticia
          ingerida ya es el municipio o el tema concreto.
        */
        fuentes: encontradas.map((r) => ({
          titulo: r.titulo,
          href: r.href,
          fecha: r.fecha ? diaDe(r.fecha) : null,
          seccion: r.seccion,
          cabecera: r.origen,
        })),
      });
    } catch (error) {
      const conocido = respuestaAlFallo(error);
      if (conocido) return conocido;
      console.error('[asistente] Falló la búsqueda en el archivo:', (error as Error).message);
      return json({ error: 'El asistente no ha podido responder. Inténtalo otra vez.' }, 502);
    }
  }

  if (!slug) return json({ error: 'Falta la noticia.' }, 400);

  let pieza: Pieza | null = null;
  try {
    pieza = await buscarPieza(tipo, slug);
  } catch (error) {
    console.error('[asistente] No se pudo cargar la pieza:', (error as Error).message);
    return json({ error: 'No se ha podido leer la noticia ahora mismo.' }, 503);
  }

  if (!pieza || !pieza.texto.trim()) {
    return json({ error: 'Esa noticia no está publicada.' }, 404);
  }

  try {
    /* ---- Explicación en lenguaje llano ---- */
    if (accion === 'facil') {
      const llave = claveCache(tipo, slug, 'facil', undefined, huellaDe(pieza.titulo, pieza.texto));
      const guardado = await leer(llave);
      if (guardado) return json({ texto: guardado, deCache: true, idioma: 'es' });

      const texto = await preguntarAlRedactor(explicarFacil(pieza.titulo, pieza.texto), origen);
      // Sin esperar: el lector no aguarda a que el gestor lo guarde.
      void guardar(llave, texto);
      return json({ texto, deCache: false, idioma: 'es' });
    }

    /* ---- Traducción ---- */
    if (accion === 'traducir') {
      const idioma = cuerpo.idioma;
      if (!esIdioma(idioma)) return json({ error: 'Idioma no admitido.' }, 400);

      const llave = claveCache(tipo, slug, 'traducir', idioma, huellaDe(pieza.titulo, pieza.texto));
      const guardado = await leer(llave);
      if (guardado) return json({ texto: guardado, deCache: true, idioma });

      const texto = await preguntarAlRedactor(traducir(pieza.titulo, pieza.texto, idioma as Idioma), origen);
      // Sin esperar: el lector no aguarda a que el gestor lo guarde.
      void guardar(llave, texto);
      return json({ texto, deCache: false, idioma });
    }

    /* ---- Pregunta del lector sobre la noticia abierta ---- */
    if (accion === 'preguntar') {
      const pregunta = String(cuerpo.pregunta ?? '').trim().slice(0, MAXIMO_PREGUNTA);
      if (!pregunta) return json({ error: 'Escribe una pregunta.' }, 400);

      /*
        Sin caché: cada lector pregunta lo suyo. Y la pregunta no se guarda en
        ninguna parte —ni en la base ni en el registro—: es de él.
      */
      const texto = await preguntarAlRedactor(
        responderPregunta(pieza.titulo, pieza.texto, pregunta),
        origen
      );
      return json({ texto, deCache: false, idioma: 'es' });
    }

    return json({ error: 'Acción desconocida.' }, 400);
  } catch (error) {
    const conocido = respuestaAlFallo(error);
    if (conocido) return conocido;
    // El detalle va al registro del servidor; al lector, algo que entienda.
    console.error('[asistente] Falló la consulta al modelo:', (error as Error).message);
    return json({ error: 'El asistente no ha podido responder. Inténtalo otra vez.' }, 502);
  }
};
