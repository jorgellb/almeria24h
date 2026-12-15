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
  // JSX clásico con el React de WordPress. El tsconfig.json de la web se ignora a
  // propósito: su "jsx": "react-jsx" manda sobre las opciones de aquí y mete dentro
  // el React del proyecto (19), que el de WordPress (18) no entiende, y la pantalla
  // se queda en «Cargando la publicidad…».
  tsconfigRaw: {},
  jsx: 'transform',
  jsxFactory: 'wp.element.createElement',
  jsxFragment: 'wp.element.Fragment',
  logLevel: 'warning',
});
