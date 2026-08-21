import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { consumir, origenDe } from '../../../lib/limitador';
import { hayClave, preguntarAlModelo, SinClaveError } from '../../../lib/asistente/openrouter';
import { describirImagen, limpiarAlt } from '../../../lib/medios/altAsistido';

export const prerender = false;

/**
 * Borrador de texto alternativo para una fotografía.
 *
 * La imagen llega YA REDUCIDA desde el navegador, como `data:`. Es a propósito:
 * reducirla en el servidor exigiría un decodificador de imágenes en Node —una
 * dependencia más para algo que el navegador ya sabe hacer— y mandarla entera
 * significaría pagar por que el modelo mire doce megapíxeles cuando con 768 px
 * describe igual.
 *
 * NO GUARDA NADA. Devuelve la frase y ya; escribirla en el campo y decidir si
 * vale es cosa de quien está delante.
 */

/*
  Freno propio, y más apretado que el de las rutas de lectura.

  Aquí cada llamada CUESTA DINERO. El resto de la API se protege de que alguien
  la use de más; ésta, además, de que un bucle mal escrito en el panel —o una
  tanda lanzada dos veces— se convierta en una factura. Sesenta por minuto da de
  sobra para ir describiendo el archivo a buen ritmo y corta cualquier
  desbocamiento en un minuto.
*/
const LIMITE = { maximo: 60, ventanaS: 60 };

/* Tope del `data:` que se acepta. Una foto a 768 px en JPEG ronda los 100 KB;
   con 400 KB cabe de sobra y no se puede colar un vídeo por aquí. */
const MAXIMO_IMAGEN = 400_000;

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export const POST: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  if (!hayClave()) {
    return json({ error: 'El asistente no está configurado: falta OPENROUTER_API_KEY.' }, 503);
  }

  const cupo = consumir(`alt:${origenDe(context.request.headers)}`, LIMITE);
  if (!cupo.permitido) {
    return json(
      { error: 'Demasiadas descripciones seguidas. Espera un momento.' },
      429
    );
  }

  let cuerpo: { imagen?: unknown; contexto?: unknown };
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición mal formada.' }, 400);
  }

  const imagen = typeof cuerpo.imagen === 'string' ? cuerpo.imagen : '';
  /* Sólo imágenes, y sólo en `data:`. Aceptar una URL cualquiera convertiría
     esto en un recadero que se trae lo que le pidan desde el servidor. */
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(imagen)) {
    return json({ error: 'Falta la imagen, o no llega en el formato esperado.' }, 400);
  }
  if (imagen.length > MAXIMO_IMAGEN) {
    return json({ error: 'La imagen llega demasiado grande; redúcela antes.' }, 413);
  }

  const contexto =
    typeof cuerpo.contexto === 'string' ? cuerpo.contexto.trim().slice(0, 200) : '';

  try {
    const { sistema, usuario } = describirImagen(contexto || undefined);
    const bruto = await preguntarAlModelo({
      sistema,
      usuario,
      imagen,
      /* Una frase no necesita más, y el tope es también un freno de gasto. */
      maximoTokens: 120,
      /* Describir lo que se ve no admite creatividad. */
      temperatura: 0,
    });

    const alt = limpiarAlt(bruto);
    if (!alt) return json({ error: 'El modelo no devolvió una descripción.' }, 502);

    return json({ alt });
  } catch (error) {
    if (error instanceof SinClaveError) {
      return json({ error: 'El asistente no está configurado.' }, 503);
    }
    console.error('[api/alt]', (error as Error).message);
    return json({ error: 'No se pudo describir la foto. Inténtalo otra vez.' }, 502);
  }
};
