import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { ensureCmsSchema } from '../../../lib/cms/schema';
import {
  actualizarCategoria,
  borrarCategoria,
  crearCategoria,
  listarCategorias,
} from '../../../lib/cms/categorias';
import { ErrorValidacion, validarCategoria } from '../../../lib/cms/validar';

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
    console.error('[api/categorias]', (error as Error).message);
    return json({ error: (error as Error).message }, 500);
  }
}

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;
  return manejar(async () => ({ categorias: await listarCategorias() }));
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

  return manejar(async () => ({ categoria: await crearCategoria(validarCategoria(cuerpo)) }));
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

  return manejar(async () => ({
    categoria: await actualizarCategoria(id, validarCategoria(cuerpo.datos ?? {})),
  }));
};

export const DELETE: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const id = Number(new URL(context.request.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return json({ error: 'Falta el identificador' }, 400);

  return manejar(async () => {
    await borrarCategoria(id);
    return { ok: true };
  });
};
