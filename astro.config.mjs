// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

import node from '@astrojs/node';

/**
 * URL pública del sitio. Hace falta para el canonical, el RSS y el sitemap.
 * En Vercel se resuelve sola con VERCEL_PROJECT_PRODUCTION_URL; en local o
 * con dominio propio se fija con SITE_URL.
 */
const site =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:4321');

// https://astro.build/config
export default defineConfig({
  site,

  /*
    Las noticias siguen siendo estáticas: se congelan en cada despliegue y se
    refrescan con el rebuild programado (.github/workflows/rebuild.yml).

    El adaptador está para las rutas que sí necesitan servidor —el panel y su
    API—, que se marcan una a una con `export const prerender = false`. Los
    anuncios se leen así en tiempo de ejecución: cambiarlos no exige un build.
  */
  output: 'static',
  /*
    Servidor de Node en contenedor, en lugar del adaptador de Vercel. `standalone`
    genera un servidor que arranca solo con `node ./dist/server/entry.mjs`, que es
    lo que espera Coolify.
  */
  adapter: node({ mode: 'standalone' }),

  vite: {
    plugins: [tailwindcss()],
    // pg es un cliente de Node: no debe intentar empaquetarse para el navegador.
    ssr: { external: ['pg'] },
  },

  integrations: [react()]
});
