// Banco de fotos de la pantalla «Estadísticas» sin el gestor: monta la pantalla
// compilada con datos de ejemplo (scripts/fixtures/informe-estadisticas.mjs) y
// saca fotos con Chrome sin ventana, sin cookies de nadie.
//
//   node scripts/banco-estadisticas.mjs [carpeta]
//
// Deja en la carpeta (por defecto $TMPDIR/banco-estadisticas) la página y las
// fotos: ordenador y móvil, con 30 días, con 365 y con un periodo vacío.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repo = new URL('..', import.meta.url).pathname;
const carpeta = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), 'banco-estadisticas'));
mkdirSync(path.join(carpeta, 'pagina'), { recursive: true });

execFileSync(process.execPath, [path.join(repo, 'scripts/compilar-estadisticas.mjs')], { stdio: 'inherit' });
cpSync(path.join(repo, 'wordpress/almanzora-astro/build/estadisticas.css'), path.join(carpeta, 'build/estadisticas.css'));
cpSync(path.join(repo, 'wordpress/almanzora-astro/fuentes'), path.join(carpeta, 'fuentes'), { recursive: true });

// La pantalla con el React 19 del proyecto haciendo de wp.element y una API de mentira.
await build({
  stdin: {
    contents: `
      import * as React from 'react';
      import { createRoot } from 'react-dom/client';
      import { informeEjemplo, informeVacio } from './fixtures/informe-estadisticas.mjs';
      import { App } from '../wordpress/estadisticas-panel/App.jsx';
      const vacio = new URLSearchParams(location.search).has('vacio');
      globalThis.wp = {
        element: { ...React, createRoot },
        apiFetch: async ({ path }) => {
          const dias = Number(new URL(path, location.href).searchParams.get('dias'));
          return vacio ? informeVacio(dias) : informeEjemplo({ dias });
        },
      };
      const raiz = document.getElementById('almanzora-estadisticas');
      createRoot(raiz).render(React.createElement(App, { raiz }));
    `,
    resolveDir: path.join(repo, 'scripts'),
    loader: 'jsx',
  },
  outfile: path.join(carpeta, 'banco.js'),
  bundle: true,
  format: 'iife',
  jsxFactory: 'wp.element.createElement',
  jsxFragment: 'wp.element.Fragment',
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});

// Como el escritorio de WordPress: fondo gris y la carcasa .wrap.
writeFileSync(path.join(carpeta, 'pagina/index.html'), `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="../build/estadisticas.css">
<style>body{background:#f0f0f1;margin:0;font-family:sans-serif}.wrap{margin:10px 20px 0 12px}</style></head>
<body><div class="wrap"><div id="almanzora-estadisticas" data-csv-url="#" data-csv-nonce="x" data-hoy="2026-12-15">Cargando las estadísticas…</div></div>
<script src="../banco.js"></script></body></html>`);

const chrome = process.env.CHROME ?? 'google-chrome';
const fotos = [
  ['ordenador-30', 1400, 3600, '?dias=30'],
  ['ordenador-365', 1400, 3600, '?dias=365'],
  ['movil-30', 375, 7800, '?dias=30'],
  ['movil-365', 375, 7800, '?dias=365'],
  ['ordenador-vacio', 1400, 2600, '?dias=30&vacio'],
];
for (const [nombre, ancho, alto, consulta] of fotos) {
  const destino = path.join(carpeta, `${nombre}.png`);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--allow-file-access-from-files',
    `--user-data-dir=${path.join(carpeta, 'perfil')}`, `--window-size=${ancho},${alto}`, '--virtual-time-budget=4000',
    `--screenshot=${destino}`, `file://${path.join(carpeta, 'pagina/index.html')}${consulta}`], { stdio: 'ignore' });
  console.log(destino);
}
