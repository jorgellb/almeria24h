// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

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

  // Build estático: el contenido se congela en cada despliegue y se refresca
  // con el rebuild programado (.github/workflows/rebuild.yml).
  output: 'static',

  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [react()]
});
