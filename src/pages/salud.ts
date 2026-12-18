import type { APIRoute } from 'astro';

export const prerender = false;

/**
 * La salud del contenedor, sin preguntar a nadie.
 *
 * La comprobación de Docker pedía la portada, que lee WordPress: si el gestor iba
 * lento, el contenedor salía «unhealthy», Traefik dejaba de mandarle lectores y el
 * periódico entero se caía, aunque podía seguir sirviendo lo que tiene guardado
 * (auditoría del 18-dic, hallazgo 13). Esto solo dice que el proceso contesta.
 */
export const GET: APIRoute = () =>
  new Response('ok', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
