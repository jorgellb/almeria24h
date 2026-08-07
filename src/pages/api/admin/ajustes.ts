import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { guardarAjustes, leerAjustes, type AjustesSitio } from '../../../lib/cms/ajustes';
import { pedirReconstruccion } from '../../../lib/cms/reconstruir';

export const prerender = false;

function json(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async (context) => {
  const denegado = requireAdmin(context);
  if (denegado) return denegado;

  try {
    return json({ ajustes: await leerAjustes() });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
};

export const PUT: APIRoute = async (context) => {
  const denegado = requireAdmin(context);
  if (denegado) return denegado;

  let cuerpo: Partial<AjustesSitio>;
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  try {
    const previos = await leerAjustes();
    // Los límites se aplican en la capa de datos, no aquí: así valen igual
    // venga la petición del panel o de cualquier otro sitio.
    const ajustes = await guardarAjustes(cuerpo);

    /*
      Sólo la apertura obliga a reconstruir: cambia el contenido de la portada,
      que es estática. El tamaño del logo y el municipio del tiempo se sirven en
      caliente, así que lanzar un despliegue por mover un deslizador sería
      gastar un build por nada.
    */
    if (ajustes.portadaSlug !== previos.portadaSlug) {
      await pedirReconstruccion(
        ajustes.portadaSlug ? `apertura fijada en «${ajustes.portadaSlug}»` : 'apertura automática'
      );
    }

    return json({ ajustes });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
};
