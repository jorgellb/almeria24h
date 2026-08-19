import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { obtenerEstadisticas } from '../../../lib/stats/consultar';

export const prerender = false;

/** Rangos que ofrece el panel. Se acota para que nadie pida cinco años. */
const DIAS_VALIDOS = [1, 7, 30, 90, 365];

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const pedido = Number(new URL(context.request.url).searchParams.get('dias'));
  const dias = DIAS_VALIDOS.includes(pedido) ? pedido : 30;

  try {
    return new Response(JSON.stringify(await obtenerEstadisticas(dias)), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[api/estadisticas]', (error as Error).message);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
};
