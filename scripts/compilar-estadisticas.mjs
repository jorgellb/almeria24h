// Compila la pantalla «Estadísticas» del gestor (wordpress/estadisticas-panel/)
// a wordpress/almanzora-astro/build/estadisticas.js y .css, igual que
// compilar-publicidad.mjs: con el React que trae WordPress (wp.element), sin
// meter el del proyecto. Las fuentes se quedan donde están
// (wordpress/almanzora-astro/fuentes/): el CSS las pide como ../fuentes/.
// Uso: npm run build:estadisticas
import { build } from 'esbuild';

await build({
  entryPoints: [new URL('../wordpress/estadisticas-panel/index.jsx', import.meta.url).pathname],
  outfile: new URL('../wordpress/almanzora-astro/build/estadisticas.js', import.meta.url).pathname,
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  // Sin el tsconfig del proyecto: su "jsx": "react-jsx" metería el React 19 del
  // proyecto, que el de WordPress no entiende (ver compilar-publicidad.mjs).
  tsconfigRaw: {},
  jsx: 'transform',
  jsxFactory: 'wp.element.createElement',
  jsxFragment: 'wp.element.Fragment',
  external: ['*.woff2'],
  logLevel: 'warning',
});
