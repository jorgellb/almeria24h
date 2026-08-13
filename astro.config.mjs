// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

import node from '@astrojs/node';

/**
 * URL pública del sitio. Hace falta para el canonical, el RSS y el sitemap, y
 * se lee AL CONSTRUIR: en el contenedor tiene que llegar como build-arg, no
 * sólo como variable de entorno (ver el Dockerfile).
 *
 * Sin ella se cae a localhost, que sirve para trabajar en local y se nota
 * enseguida en producción porque los canónicos salen apuntando ahí.
 */
const site = process.env.SITE_URL ?? 'http://localhost:4321';

/*
  Dominio propio para autorizar las cabeceras del proxy (ver `security` abajo).
  Si SITE_URL viniera mal escrita, un fallo aquí es preferible a construir una
  web con los canónicos apuntando a cualquier sitio.
*/
const dominio = new URL(site).hostname;

// https://astro.build/config
export default defineConfig({
  site,

  /*
    La portada sigue siendo estática: se congela en cada despliegue. Quien pide
    el siguiente es el propio panel al publicar (lib/cms/reconstruir.ts), que es
    lo único que sabe cuándo hay algo nuevo desde que el diario dejó de ingerir
    de fuentes ajenas.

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

  /*
    El TLS lo termina el proxy de Coolify, así que al servidor de Node la
    petición le llega por HTTP plano y con el original contado en cabeceras
    `x-forwarded-*`. Astro no se las cree si no se le dice qué dominio son de
    fiar, y entonces `Astro.url` sale como http://. Dos consecuencias, las dos
    medidas contra el servidor de producción antes de esto:

      · La cookie de sesión del panel se emitía SIN `Secure`, porque el flag se
        decide con `url.protocol` (src/pages/api/admin/login.ts).
      · El cierre de sesión respondía 403. El navegador manda
        `Origin: https://…` y el chequeo de origen de Astro lo comparaba contra
        http://, así que no coincidía nunca.

    En Vercel no se notaba: allí el protocolo era https de verdad. Apareció al
    mudarse a un servidor propio, que es cuando aparecen estas cosas.

    Se autoriza sólo el dominio del sitio y no cualquiera (`[{}]`, que también
    vale): pinchando el hostname, una cabecera `x-forwarded-host` falsificada
    no puede cambiar `Astro.url` para colar enlaces a otro dominio.
  */
  security: {
    allowedDomains: [{ hostname: dominio, protocol: 'https' }],
  },

  vite: {
    plugins: [tailwindcss()],
    // pg es un cliente de Node: no debe intentar empaquetarse para el navegador.
    ssr: { external: ['pg'] },
  },

  integrations: [react()]
});
