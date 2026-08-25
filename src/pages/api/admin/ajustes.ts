import type { APIRoute } from 'astro';
import { requireAdmin, requireRol } from '../../../lib/adminAuth';
import { guardarAjustes, leerAjustes, type AjustesSitio } from '../../../lib/cms/ajustes';
import { pedirReconstruccion, type ResultadoDespliegue } from '../../../lib/cms/reconstruir';

export const prerender = false;

/**
 * Lo único que aquí es trabajo de redacción.
 *
 * La apertura del diario la elige quien cierra la portada, y para eso está la
 * pestaña de Portada, que usa este mismo endpoint. Todo lo demás —el director,
 * la razón social, el NIF, el domicilio, los tamaños del logo— son datos de la
 * empresa editora y de la identidad del medio: eso lo firma quien administra.
 */
const DE_REDACCION = new Set<keyof AjustesSitio>([
  'portadaSlug',
  'portadaEstilo',
  'portadaContrasteColor',
]);

function json(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  try {
    return json({ ajustes: await leerAjustes() });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
};

export const PUT: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  let cuerpo: Partial<AjustesSitio>;
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  /* Se mira lo que trae el parche, no la pestaña desde la que viene: la API se
     alcanza con curl y la pestaña no protege nada por sí sola. */
  const tocaAdministracion = Object.keys(cuerpo).some(
    (campo) => !DE_REDACCION.has(campo as keyof AjustesSitio)
  );
  if (tocaAdministracion) {
    const sinMando = await requireRol(context, 'admin');
    if (sinMando) return sinMando;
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
    /*
      El resultado del despliegue viaja al panel.

      Antes se pedía y se olvidaba. Si el servidor no tiene DEPLOY_HOOK_URL
      —o el webhook contesta con un error— no pasa nada y no se entera nadie:
      el panel dice «Guardado», el director se queda tranquilo y la portada,
      que es estática, sigue exactamente igual. Devolviéndolo, el panel puede
      distinguir «guardado y en camino» de «guardado, pero esto no se va a ver».
    */
    let despliegue: ResultadoDespliegue | null = null;

    if (ajustes.portadaSlug !== previos.portadaSlug) {
      despliegue = await pedirReconstruccion(
        ajustes.portadaSlug ? `apertura fijada en «${ajustes.portadaSlug}»` : 'apertura automática'
      );
    }

    /*
      El estilo de la apertura también: la maqueta se elige al armar la
      portada, que es estática. Va en su propio `if` y no unido al anterior
      porque son dos cambios independientes —se puede cambiar el estilo sin
      tocar la apertura— y el motivo que se registra debe decir cuál de los
      dos ha sido.
    */
    if (ajustes.portadaEstilo !== previos.portadaEstilo) {
      despliegue = await pedirReconstruccion(`estilo de portada «${ajustes.portadaEstilo}»`);
    }

    /* El color del panel de Contraste también se congela en el build. */
    if (ajustes.portadaContrasteColor !== previos.portadaContrasteColor) {
      despliegue = await pedirReconstruccion(
        `color de portada «${ajustes.portadaContrasteColor}»`
      );
    }

    return json({ ajustes, despliegue });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
};
