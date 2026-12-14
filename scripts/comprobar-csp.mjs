/**
 * Comprueba que la política de contenido cubre todo lo que se ha construido.
 *
 * Se ejecuta después de `astro build` y recorre el HTML ya generado buscando
 * scripts y hojas en línea que el navegador vaya a BLOQUEAR: los que no llevan
 * firma en el `script-src` / `style-src` de su propia página.
 *
 * Por qué hace falta, y no basta con calcular bien las firmas en la
 * configuración: un recurso bloqueado no genera ningún error en el servidor. No
 * hay 500, no hay línea en el registro, no falla el despliegue. El diario se
 * publica «correctamente» y lo que se rompe se rompe en el navegador de un
 * lector: el tema no se aplica, la radio no suena, las visitas dejan de
 * contarse. Nadie lo relaciona con un cambio en la seguridad.
 *
 * Ya pasó una vez mientras se montaba esto —el extractor de firmas confundía el
 * bloque de datos estructurados con el script del tema y firmaba el trozo
 * equivocado—, y sin esta comprobación el fallo habría llegado a producción con
 * el build en verde.
 *
 * Falla ruidosamente y dice qué fichero y qué le falta.
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR_CLIENTE = fileURLToPath(new URL('../dist/client', import.meta.url));

const RE_META = /<meta http-equiv="content-security-policy" content="([^"]*)">/i;
const RE_AUTOCERRADO = /<script[^>]*\/>/g;
const RE_SCRIPT = /<script([^>]*)>([\s\S]*?)<\/script>/g;
const RE_STYLE = /<style([^>]*)>([\s\S]*?)<\/style>/g;

/** Un `type` que el navegador no ejecuta convierte el bloque en datos. */
const ES_BLOQUE_DE_DATOS = /type\s*=\s*["'](?!module|text\/javascript|application\/javascript)/;

const firma = (cuerpo) =>
  `'sha256-${createHash('sha256').update(cuerpo, 'utf8').digest('base64')}'`;

function* paginas(carpeta) {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = join(carpeta, entrada.name);
    if (entrada.isDirectory()) yield* paginas(ruta);
    else if (entrada.name.endsWith('.html')) yield ruta;
  }
}

const problemas = [];
let paginasVistas = 0;
let bloquesComprobados = 0;

for (const pagina of paginas(DIR_CLIENTE)) {
  const html = readFileSync(pagina, 'utf8');
  const meta = html.match(RE_META);

  if (!meta) {
    problemas.push(`${pagina}\n    sin <meta> de política de contenido`);
    continue;
  }

  paginasVistas += 1;
  const politica = meta[1];
  const sinAutocerrados = html.replace(RE_AUTOCERRADO, '');

  for (const [, atributos, cuerpo] of sinAutocerrados.matchAll(RE_SCRIPT)) {
    if (!cuerpo.trim()) continue; // <script src="…">, lo cubre 'self'
    if (ES_BLOQUE_DE_DATOS.test(atributos)) continue; // no se ejecuta
    bloquesComprobados += 1;
    if (!politica.includes(firma(cuerpo))) {
      problemas.push(
        `${pagina}\n    <script> en línea sin firma en script-src` +
          `\n    empieza por: ${cuerpo.trim().slice(0, 70).replace(/\s+/g, ' ')}…` +
          `\n    le corresponde: ${firma(cuerpo)}`
      );
    }
  }

  for (const [, , cuerpo] of html.matchAll(RE_STYLE)) {
    if (!cuerpo.trim()) continue;
    bloquesComprobados += 1;
    if (!politica.includes(firma(cuerpo))) {
      problemas.push(
        `${pagina}\n    <style> en línea sin firma en style-src` +
          `\n    empieza por: ${cuerpo.trim().slice(0, 70).replace(/\s+/g, ' ')}…` +
          `\n    le corresponde: ${firma(cuerpo)}`
      );
    }
  }
}

if (problemas.length > 0) {
  console.error('\n[csp] El navegador va a bloquear esto:\n');
  for (const problema of problemas) console.error(`  · ${problema}\n`);
  console.error(
    '[csp] Si es un script propio con `is:inline`, su firma sale sola de\n' +
      '      astro.config.mjs; que falte significa que el extractor no lo ha\n' +
      '      visto. Si es de una biblioteca, añade su firma a mano en\n' +
      '      `security.csp.scriptDirective.hashes`.\n'
  );
  process.exit(1);
}

console.log(paginasVistas
  ? `[csp] ${paginasVistas} páginas revisadas, ${bloquesComprobados} bloques en línea, todos firmados.`
  : '[csp] Sin páginas estáticas. Para validar el HTML de servidor utiliza npm run test:wordpress.'
);
