import type { APIRoute } from 'astro';
import { guardarVersion } from '../../../lib/cms/versiones';
import { quienEdita } from '../../../lib/quienEdita';
import { requireAdmin } from '../../../lib/adminAuth';
import { ensureCmsSchema } from '../../../lib/cms/schema';
import {
  actualizarEntrada,
  borrarEntrada,
  borrarDeVerdad,
  restaurarEntrada,
  crearEntrada,
  listarEntradas,
  obtenerEntrada,
} from '../../../lib/cms/entradas';
import { ErrorValidacion, validarEntrada } from '../../../lib/cms/validar';
import { pedirReconstruccion } from '../../../lib/cms/reconstruir';

export const prerender = false;

function json(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function manejar(accion: () => Promise<unknown>) {
  try {
    await ensureCmsSchema();
    return json(await accion());
  } catch (error) {
    if (error instanceof ErrorValidacion) return json({ error: error.message }, 400);
    console.error('[api/entradas]', (error as Error).message);
    return json({ error: (error as Error).message }, 500);
  }
}

/** Con `?id=` devuelve una entrada; sin él, el listado completo. */
export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const idParam = new URL(context.request.url).searchParams.get('id');

  return manejar(async () => {
    if (idParam) {
      const entrada = await obtenerEntrada(Number(idParam));
      if (!entrada) throw new ErrorValidacion('La entrada no existe');
      return { entrada };
    }
    /*
      SIN CUERPO. La lista sólo pinta titular, estado y categorías, y traerse
      las 1.507 entradas enteras eran 4,3 MB de texto de artículos y más de
      tres segundos cada vez que alguien abría el panel. El editor sí lo
      necesita, pero lo pide de una en una por identificador, justo arriba.
    */
    /* La papelera se pide aparte: lo apartado no debe asomar en la lista
       normal ni por descuido. */
    const enPapelera = new URL(context.request.url).searchParams.get('papelera') === 'si';
    return { entradas: await listarEntradas({ sinCuerpo: true, enPapelera }) };
  });
};

export const POST: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  return manejar(async () => {
    const entrada = await crearEntrada(validarEntrada(cuerpo));
    // Sólo lo publicado cambia la portada; un borrador no la toca.
    if (entrada.estado === 'publicada') {
      await pedirReconstruccion(`nueva entrada «${entrada.titulo}»`);
    }
    return { entrada };
  });
};

export const PUT: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  let cuerpo: { id?: unknown; datos?: Record<string, unknown> };
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  const id = Number(cuerpo.id);
  if (!Number.isInteger(id)) return json({ error: 'Falta el identificador' }, 400);

  return manejar(async () => {
    const previa = await obtenerEntrada(id);

    /* La copia se guarda ANTES de escribir encima: lo que hace falta para
       volver es lo que está a punto de perderse. */
    if (previa) await guardarVersion(previa, await quienEdita(context));

    const entrada = await actualizarEntrada(id, validarEntrada(cuerpo.datos ?? {}));

    /*
      Se reconstruye si está publicada o si acaba de dejar de estarlo: retirar
      una entrada de la portada es tan urgente como ponerla.
    */
    if (entrada.estado === 'publicada' || previa?.estado === 'publicada') {
      await pedirReconstruccion(`cambio en «${entrada.titulo}»`);
    }
    return { entrada };
  });
};

/** Devolver una entrada de la papelera. */
export const PATCH: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const id = Number(new URL(context.request.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return json({ error: 'Falta el identificador' }, 400);

  return manejar(async () => {
    await restaurarEntrada(id);
    const entrada = await obtenerEntrada(id);
    /* Si vuelve publicada, la portada tiene que enterarse. */
    if (entrada?.estado === 'publicada') {
      await pedirReconstruccion(`recuperada «${entrada.titulo}»`);
    }
    return { entrada };
  });
};

export const DELETE: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const id = Number(new URL(context.request.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return json({ error: 'Falta el identificador' }, 400);

  return manejar(async () => {
    const previa = await obtenerEntrada(id);

    /*
      Definitivo sólo si se pide. Por defecto aparta a la papelera: borrar era
      irreversible y además se llevaba el historial de la entrada por delante.
    */
    const definitivo = new URL(context.request.url).searchParams.get('definitivo') === 'si';
    if (definitivo) await borrarDeVerdad(id);
    else await borrarEntrada(id);
    if (previa?.estado === 'publicada') {
      await pedirReconstruccion(`entrada borrada «${previa.titulo}»`);
    }
    return { ok: true };
  });
};
