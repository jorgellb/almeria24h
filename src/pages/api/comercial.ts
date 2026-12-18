import type { APIRoute } from 'astro';
import { consumir, origenDe } from '../../lib/limitador';
import { CAMPO_FICHA, comprobarFicha, RECHAZO } from '../../lib/turnstile';
import { CupoAgotadoError, hayClave, preguntarParaLector, SinClaveError } from '../../lib/asistente/openrouter';
import { consultaComercial } from '../../lib/comercial/prompts';
import { esServicio } from '../../lib/comercial/servicios';
import { leerAjustes } from '../../lib/cms/ajustes';
import { AJUSTES_POR_DEFECTO } from '../../lib/cms/ajustesTipos';
import { CuerpoDemasiadoGrande, leerJSON, respuestaDemasiadoGrande, TOPE_FORMULARIO } from '../../lib/cuerpo';

export const prerender = false;

/**
 * El agente de la página de contacto.
 *
 * Va aparte de /api/asistente y no como una acción suya, aunque los dos hablen
 * con OpenRouter. Son dos productos distintos y mezclarlos sería un error de
 * diseño con consecuencias:
 *
 *   · El de lectura trabaja SOBRE UNA NOTICIA PUBLICADA y su regla es no salirse
 *     de ella. Éste trabaja sobre el catálogo comercial y su regla es no dar
 *     precios. Son instrucciones incompatibles en un mismo sistema.
 *   · Sus límites son distintos: leer una noticia son diez peticiones por
 *     minuto; conversar sobre una compra, menos y más caras.
 *   · Si algún día hay que apagar uno —porque se dispara el gasto o porque el
 *     agente dice algo que no debe—, se apaga sin tocar el otro.
 *
 * El historial lo manda el navegador y no se guarda en ninguna parte. Es una
 * conversación comercial de alguien que aún no es cliente: lo que quiera que
 * conste, lo escribe en el formulario. Guardar por si acaso lo que la gente
 * teclea en un chat es recoger datos que nadie ha pedido.
 */

/**
 * Seis por minuto y origen. Menos que el asistente de lectura, y a propósito:
 * cada turno aquí arrastra el catálogo entero en el contexto, así que cuesta
 * bastante más que resumir una noticia. Seis da para una conversación normal y
 * corta en seco a quien apunte un script.
 */
const LIMITE = { maximo: 6, ventanaS: 60 };

const MAXIMO_PREGUNTA = 500;
/** Turnos de contexto. Más allá, la conversación ya no aporta y sí cuesta. */
const MAXIMO_HISTORIAL = 6;

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/** Saca una línea con formato `CLAVE: valor` del final y la separa del texto. */
function extraer(texto: string, clave: string): { texto: string; valor: string } {
  const corte = texto.lastIndexOf(`${clave}:`);
  if (corte === -1) return { texto, valor: '' };
  return {
    texto: texto.slice(0, corte).trimEnd(),
    valor: texto.slice(corte + clave.length + 1).trim(),
  };
}

export const POST: APIRoute = async ({ request }) => {
  if (!hayClave()) {
    return json({ error: 'El asistente no está disponible ahora mismo.' }, 503);
  }

  const cupo = consumir(`comercial:${origenDe(request.headers)}`, LIMITE);
  if (!cupo.permitido) {
    return new Response(
      JSON.stringify({
        error: 'Vas muy rápido. Espera unos segundos, o déjanos tus datos en el formulario.',
      }),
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

  const pregunta = String(cuerpo.pregunta ?? '').trim().slice(0, MAXIMO_PREGUNTA);
  if (!pregunta) return json({ error: 'Escribe tu consulta.' }, 400);

  // Antes de despertar al modelo, que cada respuesta cuesta: ¿escribe una persona?
  if (!(await comprobarFicha(cuerpo[CAMPO_FICHA], 'comercial', origenDe(request.headers)))) {
    return json({ error: RECHAZO }, 403);
  }

  /*
    El historial llega del navegador, así que se trata como lo que es: entrada
    de fuera. Se acota el número de turnos, la longitud de cada uno y el papel
    de quien habla. Sin esto, cualquiera podría mandar un historial inventado
    con un turno del «agente» diciendo un precio y pedirle después que lo
    confirme, que es la forma más simple de sacarle una cifra al modelo.
  */
  const historial = Array.isArray(cuerpo.historial)
    ? (cuerpo.historial as unknown[])
        .slice(-MAXIMO_HISTORIAL)
        .map((m) => {
          const t = m as { de?: unknown; texto?: unknown };
          return {
            de: t.de === 'agente' ? ('agente' as const) : ('cliente' as const),
            texto: String(t.texto ?? '').slice(0, 600),
          };
        })
        .filter((m) => m.texto)
    : [];

  /* Los datos de la casa salen de los ajustes: si el correo cambia en el
     panel, el agente lo dice bien sin tocar el prompt. */
  let ajustes = AJUSTES_POR_DEFECTO;
  try {
    ajustes = await leerAjustes();
  } catch {
    /* Sin ajustes se sigue: el agente dirá que use el formulario, que es la
       vía que siempre funciona. Quedarse mudo por no saber el teléfono sería
       peor que no darlo. */
  }

  try {
    const bruto = await preguntarParaLector(
      consultaComercial(pregunta, historial, {
        correo: ajustes.contactoEmail,
        telefono: ajustes.contactoTelefono,
        frecuencia: ajustes.radioFrecuencia,
      })
    );

    /* Las dos líneas de cola se separan del texto que ve el cliente. */
    const conPreguntas = extraer(bruto, 'PREGUNTAS');
    const conServicio = extraer(conPreguntas.texto, 'SERVICIO');

    const siguientes = conPreguntas.valor
      .split('|')
      .map((p) => p.trim().replace(/^[-–—\d.\s]+/, ''))
      .filter((p) => p.length > 8)
      .slice(0, 2);

    /*
      El servicio sugerido se comprueba contra el catálogo antes de devolverlo.
      El modelo puede escribir un id que no existe —o el nombre en vez del id—,
      y con eso el formulario se abriría con una opción inválida seleccionada.
      Si no cuadra, no se sugiere nada: es mejor que el cliente elija.
    */
    const servicio = esServicio(conServicio.valor) ? conServicio.valor : null;

    const texto = conServicio.texto.trim();
    if (!texto) {
      return json({ error: 'No he sabido responder a eso. Prueba a preguntarlo de otra forma.' }, 502);
    }

    return json({ texto, siguientes, servicio });
  } catch (error) {
    if (error instanceof CupoAgotadoError) {
      return json({ error: 'El asistente está muy solicitado ahora mismo. Déjanos tus datos en el formulario y te llamamos.' }, 503);
    }
    if (error instanceof SinClaveError) {
      return json({ error: 'El asistente no está disponible ahora mismo.' }, 503);
    }
    console.error('[comercial] Falló la consulta:', (error as Error).message);
    return json(
      { error: 'No he podido responder. Prueba otra vez, o déjanos tus datos en el formulario.' },
      502
    );
  }
};
