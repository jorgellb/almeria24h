// Compila la pantalla de publicidad del gestor (wordpress/publicidad-panel/) en
// wordpress/almanzora-astro/build/publicidad.{js,css}. React, los componentes y
// la API los pone WordPress (wp.element, wp.apiFetch, wp.media): no se empaqueta
// ninguna librería. Lo llama wordpress/cms/desplegar.sh antes de copiar.
import { build } from 'esbuild';

await build({
  entryPoints: [new URL('../wordpress/publicidad-panel/index.jsx', import.meta.url).pathname],
  outfile: new URL('../wordpress/almanzora-astro/build/publicidad.js', import.meta.url).pathname,
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  jsxFactory: 'wp.element.createElement',
  jsxFragment: 'wp.element.Fragment',
  logLevel: 'warning',
});
