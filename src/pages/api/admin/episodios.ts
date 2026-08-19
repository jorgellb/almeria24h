import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import {
  actualizarEpisodio,
  borrarEpisodio,
  crearEpisodio,
  listarEpisodios,
  obtenerEpisodio,
  resumenPorMes,
  type EstadoEpisodio,
  type TipoEpisodio,
} from '../../../lib/cms/episodios';

export const prerender = false;

/**
 * Los episodios del podcast, desde el panel.
 *
 * GET                lista completa y recuento por mes
 * GET    ?id=<n>     un episodio con su descripción
 * POST               da de alta uno nuevo
 * PUT                cambia uno
 * DELETE ?id=<n>     borra la ficha, no el audio
 *
 * El audio NO se sube por aquí: va por `/api/admin/medios`, que ya sabe
 * guardarlo en el volumen con su carpeta de año y mes y devolver la ruta. Aquí
 * sólo se guarda esa ruta. Así hay un único sitio en todo el proyecto que
 * escribe ficheros, que es el que está revisado contra rutas con `..`.
 */

const json = (datos: unknown, estado = 200) =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

async function manejar(tarea: () => Promise<unknown>) {
  try {
    return json(await tarea());
  } catch (error) {
    return json({ error: (error as Error).message }, 400);
  }
}

const TIPOS: TipoEpisodio[] = ['informativo', 'agenda', 'otro'];
const ESTADOS: EstadoEpisodio[] = ['publicado', 'borrador'];

const comoTipo = (v: unknown): TipoEpisodio | undefined =>
  TIPOS.includes(v as TipoEpisodio) ? (v as TipoEpisodio) : undefined;

const comoEstado = (v: unknown): EstadoEpisodio | undefined =>
  ESTADOS.includes(v as EstadoEpisodio) ? (v as EstadoEpisodio) : undefined;

/** Number pero admitiendo `null` explícito, que aquí significa «vacíalo». */
const comoNumero = (v: unknown): number | null | undefined => {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const id = new URL(context.request.url).searchParams.get('id');
  if (id) {
    return manejar(async () => {
      const episodio = await obtenerEpisodio(Number(id));
      if (!episodio) throw new Error('El episodio no existe.');
      return { episodio };
    });
  }

  return manejar(async () => {
    const [episodios, meses] = await Promise.all([listarEpisodios(), resumenPorMes()]);
    return { episodios, meses };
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

  return manejar(async () => ({
    episodio: await crearEpisodio({
      titulo: String(cuerpo.titulo ?? ''),
      tipo: comoTipo(cuerpo.tipo),
      estado: comoEstado(cuerpo.estado),
      descripcion: cuerpo.descripcion === undefined ? null : String(cuerpo.descripcion),
      ruta: cuerpo.ruta === undefined || cuerpo.ruta === null ? null : String(cuerpo.ruta),
      bytes: comoNumero(cuerpo.bytes) ?? null,
      duracionS: comoNumero(cuerpo.duracionS) ?? null,
      publicadoEn: cuerpo.publicadoEn ? String(cuerpo.publicadoEn) : null,
    }),
  }));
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
  const d = cuerpo.datos ?? {};

  return manejar(async () => ({
    episodio: await actualizarEpisodio(id, {
      titulo: d.titulo === undefined ? undefined : String(d.titulo),
      slug: d.slug === undefined ? undefined : String(d.slug),
      tipo: comoTipo(d.tipo),
      estado: comoEstado(d.estado),
      descripcion: d.descripcion === undefined ? undefined : String(d.descripcion),
      ruta: d.ruta === undefined ? undefined : d.ruta === null ? null : String(d.ruta),
      bytes: comoNumero(d.bytes),
      duracionS: comoNumero(d.duracionS),
      publicadoEn: d.publicadoEn === undefined ? undefined : String(d.publicadoEn),
    }),
  }));
};

export const DELETE: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const id = Number(new URL(context.request.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return json({ error: 'Falta el identificador' }, 400);

  return manejar(async () => {
    await borrarEpisodio(id);
    return { ok: true };
  });
};
