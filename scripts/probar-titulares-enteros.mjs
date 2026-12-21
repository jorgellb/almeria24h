// Ningún titular de la web pública sale cortado (21-dic, el director: «Y los
// titulares… No pueden salir cortados»). Ese día, en la portada de escritorio
// había 31 de 63 terminados en «…», y también en las relacionadas de cada
// noticia, en Agricultura, en Entrevistas y en las páginas de pueblo.
//
// Se mira el código y no una página pintada: un recorte de tres líneas solo
// se nota con un titular largo, y la prueba tiene que fallar el día que
// alguien lo vuelva a poner, haya o no titulares largos ese día. Las
// entradillas sí pueden ir recortadas: el director habla de titulares.
// Uso: node --test scripts/probar-titulares-enteros.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const RECORTE = /\b(line-clamp-\d+|truncate)\b/;

/*
  Fuera de la regla, con su porqué:
  - admin/: el panel de la redacción, no la web que lee el público.
  - RadioPlayer: el nombre del programa en la barra fija de la radio, que no
    es un titular y no puede crecer sin tapar la página.
*/
const FUERA = [/\/admin\//, /\/RadioPlayer\.tsx$/];

function ficheros(dir) {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return ficheros(ruta);
    return /\.(tsx|astro)$/.test(nombre) ? [ruta] : [];
  });
}

/** La etiqueta de apertura completa desde `inicio`, saltando llaves y comillas de JSX. */
function etiqueta(texto, inicio) {
  let llaves = 0;
  let comilla = null;
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i];
    if (comilla) {
      if (c === comilla) comilla = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') comilla = c;
    else if (c === '{') llaves++;
    else if (c === '}') llaves--;
    else if (c === '>' && llaves === 0) return texto.slice(inicio, i + 1);
  }
  return texto.slice(inicio);
}

function titularesRecortados() {
  const hallados = [];
  for (const ruta of ficheros(join(RAIZ, 'src'))) {
    if (FUERA.some((r) => r.test(ruta))) continue;
    const texto = readFileSync(ruta, 'utf8');
    // Un titular es un h1-h6, o cualquier cosa con la letra de titular.
    for (const m of texto.matchAll(/<(h[1-6]|span|a|p|div)\b/g)) {
      const abierta = etiqueta(texto, m.index);
      const esTitular = m[1].startsWith('h') || /font-serif-title/.test(abierta);
      if (esTitular && RECORTE.test(abierta)) {
        const linea = texto.slice(0, m.index).split('\n').length;
        hallados.push(`${relative(RAIZ, ruta)}:${linea}`);
      }
    }
  }
  return hallados;
}

test('ningún titular de la web pública lleva line-clamp ni truncate', () => {
  assert.deepEqual(titularesRecortados(), []);
});

test('la última hora enseña el titular entero, aunque ocupe dos líneas en el móvil', () => {
  // Es una barra de una línea con texto corriente: aquí no hay nada que se pueda recortar.
  const ticker = readFileSync(join(RAIZ, 'src/components/BreakingNewsTicker.tsx'), 'utf8');
  assert.match(ticker, /\.title\}/, 'la barra pinta el titular');
  assert.doesNotMatch(ticker, /\b(truncate|line-clamp-\d+)\b/);
});
