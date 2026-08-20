import type { APIRoute } from 'astro';
import { consumir, origenDe } from '../../lib/limitador';

export const prerender = false;

/**
 * Buzón de avisos de la política de contenido.
 *
 * El navegador manda aquí lo que ha bloqueado (`report-uri` en astro.config).
 * Existe por una razón concreta: la política de contenido es lo único que puede
 * romper algo sin dejar rastro en el servidor. Si una directiva se queda corta,
 * el recurso no se carga en el navegador de UN LECTOR y aquí no pasa nada: no
 * hay error, no hay 500, no hay línea en el registro. El fallo se descubre por
 * una queja, o no se descubre.
 *
 * Con esto, lo que estorbe aparece en el registro del contenedor el primer día.
 *
 * Sólo escribe en el registro: no toca la base. Un buzón público que guardara
 * filas sería un grifo abierto para llenar el disco, que es justo lo que la
 * revisión venía a evitar.
 */

/* Sesenta por minuto y origen. Una página con un recurso bloqueado avisa una
   vez por recurso; más que esto es alguien apuntando un script. */
const LIMITE = { maximo: 60, ventanaS: 60 };

/** Lo que se escribe de cada aviso. Más que esto no cabe en una línea útil. */
const MAXIMO_CUERPO = 4000;

interface Aviso {
  'document-uri'?: string;
  'violated-directive'?: string;
  'effective-directive'?: string;
  'blocked-uri'?: string;
  'script-sample'?: string;
}

export const POST: APIRoute = async ({ request }) => {
  /* Siempre 204, pase lo que pase: es un buzón, no una API. Devolver detalles
     sólo serviría para que alguien tantease qué acepta. */
  const vacio = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

  if (!consumir(`csp:${origenDe(request.headers)}`, LIMITE).permitido) return vacio;

  try {
    const bruto = await request.text();
    if (!bruto || bruto.length > MAXIMO_CUERPO) return vacio;

    /* Los navegadores mandan `{"csp-report": {…}}` con `report-uri`. El formato
       nuevo de la Reporting API es una lista; se admiten los dos para no perder
       avisos según quién los envíe. */
    const datos = JSON.parse(bruto);
    const avisos: Aviso[] = Array.isArray(datos)
      ? datos.map((d) => d?.body ?? d)
      : [datos?.['csp-report'] ?? datos];

    for (const aviso of avisos.slice(0, 10)) {
      if (!aviso || typeof aviso !== 'object') continue;

      const directiva = aviso['effective-directive'] ?? aviso['violated-directive'] ?? '?';
      const bloqueado = aviso['blocked-uri'] ?? '?';
      const pagina = aviso['document-uri'] ?? '?';
      /* La muestra del script se recorta: puede traer el trozo de código que
         disparó el aviso, y un registro no es sitio para volcarlo entero. */
      const muestra = aviso['script-sample'] ? ` · «${String(aviso['script-sample']).slice(0, 80)}»` : '';

      console.warn(`[csp] ${directiva} bloqueó ${bloqueado} en ${pagina}${muestra}`);
    }

    return vacio;
  } catch {
    return vacio;
  }
};
