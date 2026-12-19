import type { APIRoute } from 'astro';
import { envSecreto } from '../../../../lib/env';
import { crearCamaras } from '../../../../lib/webcams';

export const prerender = false;

/**
 * Una imagen de una cámara del Ayuntamiento de Vera: /api/webcams/vera/<cámara>?ancho=480|960,
 * con vivo=1 en la vista grande (la imagen vale un segundo en vez de diez).
 * Ver src/lib/webcams.ts. La dirección de su servidor (con usuario y clave)
 * va en VERA_WEBCAMS_URL, nunca en el repositorio.
 */
const camaras = crearCamaras({ base: envSecreto('VERA_WEBCAMS_URL') ?? '' });

export const GET: APIRoute = ({ params, url }) =>
  camaras.servir(params.camara ?? '', url.searchParams.get('ancho'), url.searchParams.get('vivo') === '1');
