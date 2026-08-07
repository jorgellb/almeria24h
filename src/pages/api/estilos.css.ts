import type { APIRoute } from 'astro';
import { leerAjustes } from '../../lib/cms/ajustes';
import { AJUSTES_POR_DEFECTO } from '../../lib/cms/ajustesTipos';

export const prerender = false;

/**
 * Hoja de estilos con los ajustes visuales del panel.
 *
 * Existe por un problema concreto: la portada se construye por adelantado, así
 * que las variables incrustadas en su HTML se congelan en el momento del build.
 * Cambiar el tamaño del logo en el panel no se veía en portada hasta el
 * siguiente despliegue, aunque en las páginas de servidor sí cambiaba al
 * momento. Resultado incoherente y desconcertante.
 *
 * Al servirlas como hoja de estilos enlazada, hasta las páginas estáticas las
 * piden en cada visita. Y como una hoja de estilos bloquea el pintado, el
 * tamaño correcto se aplica ANTES del primer render: no hay parpadeo ni salto
 * de maqueta, que es lo que pasaría cargándolas con JavaScript.
 */
export const GET: APIRoute = async () => {
  let ajustes = AJUSTES_POR_DEFECTO;
  try {
    ajustes = await leerAjustes();
  } catch (error) {
    console.warn('[estilos] Se usan los ajustes por defecto:', (error as Error).message);
  }

  const css = `:root{--logo-alto-escritorio:${ajustes.logoAltoEscritorio}px;--logo-alto-movil:${ajustes.logoAltoMovil}px;--logo-alto-pie:${ajustes.logoAltoPie}px}`;

  return new Response(css, {
    headers: {
      'Content-Type': 'text/css; charset=utf-8',
      // Media hora en el navegador es demasiado para un ajuste que se está
      // tanteando; 30 segundos en el CDN bastan para no castigar a la base.
      'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=300',
    },
  });
};
