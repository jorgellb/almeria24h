import type { APIRoute } from 'astro';
import { wordpress } from '../../lib/wordpress/cliente';
import { categoriasWP } from '../../lib/wordpress/noticias';

export const GET: APIRoute = async ({ params, url, redirect }) => {
  if (!wordpress) return new Response(null, { status: 404 });
  const categorias = await categoriasWP();
  const pueblos = categorias.find(c => c.slug === 'pueblos');
  const pueblo = pueblos && categorias.find(c => c.padreId === pueblos.id && c.slugWP === params.slug);
  if (!pueblo) return new Response(null, { status: 404 });
  return redirect('/seccion/' + pueblo.slug + url.search, 301);
};
