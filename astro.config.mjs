// @ts-check
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig, fontProviders } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

import node from '@astrojs/node';

/* ---------------------------------------------------------------------------
   Firmas de los scripts en línea, para la política de contenido (ver `csp`).

   Astro firma solo los scripts que genera él, pero NO los que llevan
   `is:inline`, que son los nuestros: el que resuelve el tema antes de pintar,
   el de estadísticas, el del reproductor y el filtro del archivo de podcast.
   Sin su firma, un `script-src` estricto los tira y el diario se queda sin
   tema, sin analítica y sin reproductor.

   Las firmas se calculan aquí LEYENDO EL FUENTE, en vez de estar escritas a
   mano en una lista. Es la diferencia entre una protección que se mantiene sola
   y una trampa: con la lista a mano, el día que alguien corrija una línea de
   uno de esos scripts la firma deja de cuadrar, el navegador lo bloquea sin
   decir nada en el servidor y lo que se ve es un diario que abre en blanco o
   una radio que no suena, sin ningún error que apunte al motivo. Calculándolas,
   editar el script actualiza su firma en la siguiente construcción.

   Comprobado que el cuerpo del fuente y el que acaba en el HTML son idénticos
   byte a byte, que es lo que hace que esto valga.
--------------------------------------------------------------------------- */

const DIR_SRC = fileURLToPath(new URL('./src', import.meta.url));

/**
 * Todos los .astro del proyecto, recorriendo subcarpetas.
 *
 * @param {string} carpeta
 * @returns {Generator<string>}
 */
function* ficherosAstro(carpeta) {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = join(carpeta, entrada.name);
    if (entrada.isDirectory()) yield* ficherosAstro(ruta);
    else if (entrada.name.endsWith('.astro')) yield ruta;
  }
}

const RE_SCRIPT = /<script([^>]*)>([\s\S]*?)<\/script>/g;

/*
  Las etiquetas que se cierran solas (`<script … />`) se quitan ANTES de buscar.

  Son las de los datos estructurados, que en Astro se escriben así porque el
  contenido llega por `set:html`. Sin quitarlas, la búsqueda de abajo abre en
  una de ellas y, como no tiene `</script>` propio, se come el script siguiente
  entero y firma el trozo equivocado. Pasó: el script del tema se quedaba sin
  firma y la portada abría sin resolverlo.
*/
const RE_AUTOCERRADO = /<script[^>]*\/>/g;

/**
 * Los tipos que el navegador NO ejecuta. Un `application/ld+json` es un bloque
 * de datos, no código: comprobado en Chrome que `script-src 'self'` ni lo
 * bloquea ni lo denuncia, así que los datos estructurados no necesitan firma.
 */
const ES_BLOQUE_DE_DATOS = /type\s*=\s*["'](?!module|text\/javascript|application\/javascript)/;

function hashesDeScriptsEnLinea() {
  const hashes = new Set();

  for (const fichero of ficherosAstro(DIR_SRC)) {
    // El compilador y el navegador normalizan los saltos de línea del HTML.
    const fuente = readFileSync(fichero, 'utf8').replace(/\r\n?/g, '\n').replace(RE_AUTOCERRADO, '');

    for (const [, atributos, cuerpo] of fuente.matchAll(RE_SCRIPT)) {
      if (!atributos.includes('is:inline')) continue; // lo empaqueta Astro: ya lo firma él
      if (ES_BLOQUE_DE_DATOS.test(atributos)) continue; // no se ejecuta
      if (!cuerpo.trim()) continue; // <script src="…">: lo cubre 'self'
      hashes.add(`sha256-${createHash('sha256').update(cuerpo, 'utf8').digest('base64')}`);
    }
  }

  return [...hashes];
}

/* ---------------------------------------------------------------------------
   Firma de la hoja de estilos que mete page-flip, el que pasa las páginas del
   libro de las ferias (src/lib/flipbook/visor.ts).

   La librería no trae su hoja aparte: al cargarse crea un <style> con ella. Un
   bloque <style> sin firma lo tira la política de contenido, y el libro se
   queda sin el aspecto que necesita para doblar la hoja. Se firma ESE texto,
   sacado del mismo fichero que se envía al navegador: si un día page-flip lo
   cambia, la firma cambia con él, y si deja de estar donde se busca, la
   construcción falla en vez de salir un libro roto sin ningún aviso.

   Va también la firma del texto VACÍO: page-flip mete primero el <style> sin
   nada y después le pone la hoja. Sin ella, cada libro deja un bloqueo en el
   registro (visto en Chrome el 16-dic). Un <style> vacío no hace nada.
--------------------------------------------------------------------------- */
/** @returns {Array<`sha256-${string}`>} */
function firmasEstiloPageFlip() {
  const fichero = fileURLToPath(new URL('./node_modules/page-flip/dist/js/page-flip.module.js', import.meta.url));
  const codigo = readFileSync(fichero, 'utf8');
  const inicio = codigo.indexOf('(".stf__parent');
  if (inicio === -1 || codigo.indexOf('(".stf__parent', inicio + 1) !== -1) {
    throw new Error('page-flip: no se encuentra, o no una sola vez, la hoja de estilos que inserta');
  }
  // El texto es una cadena de JavaScript entre comillas dobles: hasta la comilla sin escapar.
  let fin = inicio + 2;
  while (codigo[fin] !== '"') fin += codigo[fin] === '\\' ? 2 : 1;
  const hoja = JSON.parse(codigo.slice(inicio + 1, fin + 1));
  return [hoja, ''].map((texto) => /** @type {`sha256-${string}`} */ (`sha256-${createHash('sha256').update(texto, 'utf8').digest('base64')}`));
}

/**
 * URL pública del sitio. Hace falta para el canonical, el RSS y el sitemap, y
 * se lee AL CONSTRUIR: en el contenedor tiene que llegar como build-arg, no
 * sólo como variable de entorno (ver el Dockerfile).
 *
 * Sin ella se cae a localhost, que sirve para trabajar en local y se nota
 * enseguida en producción porque los canónicos salen apuntando ahí.
 */
const site = process.env.SITE_URL ?? 'http://localhost:4321';
/** La web de verdad (https): ahí la política de contenido cierra imágenes y audio a https. */
const sitioSeguro = site.startsWith('https:');

/*
  Dominio propio para autorizar las cabeceras del proxy (ver `security` abajo).
  Si SITE_URL viniera mal escrita, un fallo aquí es preferible a construir una
  web con los canónicos apuntando a cualquier sitio.
*/
const dominio = new URL(site).hostname;

/*
  Desde qué navegadores tiene que funcionar la web. Vite parte de Safari 16.4 y deja en el
  CSS condiciones como `(width >= 640px)`, que un iPhone con iOS 15 —un 6s, un 7 o un SE de
  los primeros, que no pasan de ahí— se salta enteras (23-dic). Por debajo de 15.4 no se
  puede: Tailwind usa capas (@layer), que llegaron con esa versión.
*/
const NAVEGADORES = ['es2021', 'chrome107', 'edge107', 'firefox104', 'safari15.4', 'ios15.4'];

// https://astro.build/config
/*
  LAS CUATRO LETRAS DEL DIARIO, SERVIDAS DESDE LA PROPIA WEB.

  Antes venían de Google Fonts: cada visita abría conexión con Google (y le
  daba su IP) y la página se pintaba primero con la letra del sistema. Al
  llegar la buena, el texto cambiaba de ancho y se recolocaba: en una noticia
  en el móvil, un salto de 0,098 (Google da por regular desde 0,1).

  Ahora Astro las descarga al compilar, las sirve desde /_astro/fonts/ y
  genera una letra de reserva con las medidas ajustadas a cada una, así que
  el cambio apenas mueve el texto.

  Son las mismas quince caras que pedía la web a Google, medidas en 21 páginas
  el 17-dic, y las tres finas de Playfair (400, 500 y 400 cursiva) de la banda
  de la Mancomunidad. Las rectas van en el mismo fichero; la cursiva, al llevar
  dos grosores, pasa de 23 a 39 KB. Cada combinación de
  grosor y estilo va en su propia entrada porque Google no las sirve en
  cuadrícula: de Merriweather y Playfair solo hay una cursiva.
  Cambiar una cara aquí obliga a cambiarla en scripts/probar-fuentes.mjs.
*/
/**
 * @param {string} name
 * @param {`--${string}`} cssVariable
 * @param {[string, ...string[]]} fallbacks
 * @param {[number, ...number[]]} weights
 * @param {['normal' | 'italic', ...('normal' | 'italic')[]]} [styles]
 */
const letra = (name, cssVariable, fallbacks, weights, styles = ['normal']) => ({
  name,
  cssVariable,
  provider: fontProviders.google(),
  weights,
  styles,
  subsets: /** @type {['latin']} */ (['latin']),
  fallbacks,
});

export default defineConfig({
  site,

  fonts: [
    letra('Playfair Display', '--fuente-titulares', ['serif'], [400, 500, 700, 800, 900]),
    letra('Playfair Display', '--fuente-titulares', ['serif'], [400, 700], ['italic']),
    letra('Merriweather', '--fuente-cuerpo', ['serif'], [300, 400, 700]),
    letra('Merriweather', '--fuente-cuerpo', ['serif'], [300], ['italic']),
    letra('Inter', '--fuente-interfaz', ['sans-serif'], [400, 500, 600, 700, 800]),
    letra('IBM Plex Mono', '--fuente-rotulos', ['monospace'], [400, 500]),
  ],

  // El contenido y los índices se actualizan desde WordPress en ejecución.
  output: 'server',
  /*
    Servidor de Node en contenedor, en lugar del adaptador de Vercel. `standalone`
    genera un servidor que arranca solo con `node ./dist/server/entry.mjs`, que es
    lo que espera Coolify.
  */
  /*
    Tope de cuerpo de 1 MB (el adaptador trae 1 GiB): lo mayor que llega de verdad es la
    foto reducida que manda el gestor para el texto alternativo (unos 540 KB). Las rutas
    públicas tienen además su tope propio (src/lib/cuerpo.ts). Auditoría del 18-dic,
    hallazgo 10.
  */
  adapter: node({ mode: 'standalone', bodySizeLimit: 1_000_000 }),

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
    allowedDomains: [
      { hostname: dominio, protocol: 'https' },
      /*
        La web también se sirve en www (Coolify tiene los dos nombres). Desde Astro 7.5,
        un Host que no esté aquí hace que la petición se tome como de localhost: se
        rechazarían los envíos de los navegadores que no mandan Sec-Fetch-Site y las
        visitas que vienen de la propia web contarían como enlaces de fuera.
      */
      { hostname: 'www.' + dominio.replace(/^www\./, ''), protocol: 'https' },
    ],

    /*
      Política de contenido: de qué sitios se deja cargar cada cosa.

      Es lo que convierte un fallo de saneado en un susto en vez de en un
      desastre. El diario tiene dos puntos por donde entra HTML que no escribe
      el programa —el cuerpo de las entradas, que pasa por `sanitize-html`, y el
      campo HTML de los anuncios, que NO pasa por nada— y hasta ahora la única
      línea de defensa era ese saneado. Con esto, aunque un día se cuele un
      `<script>` por cualquiera de los dos, el navegador se niega a ejecutarlo.

      Como todo se pinta en el servidor, Astro la manda como cabecera con cada
      página (comprobado en producción el 18-dic), `frame-ancestors` incluido.
      servidor.mjs pone una mínima para lo que Astro no pinta: el volumen de
      medios y las respuestas de error.

      No hay 'unsafe-inline' en `script-src`: los scripts propios van firmados
      (ver arriba) y los de Astro los firma él. Es la diferencia entre una
      política que protege y una que sólo lo parece.
    */
    csp: {
      algorithm: 'SHA-256',
      directives: [
        // Todo lo que no se nombre abajo, sólo del propio diario.
        "default-src 'self'",

        /*
          Las imágenes vienen de donde diga cada pieza: el archivo propio, las
          que se trajeron de WordPress y Blogger, y las de una campaña. Aquí se
          es ancho a propósito —una foto no ejecuta nada— y `data:` hace falta
          para los marcadores de posición en línea. En la web de verdad, solo por
          https (auditoría del 18-dic): lo que venga en http lo sube antes
          upgrade-insecure-requests. Una compilación para probar en local por
          http sigue como antes, para no romper sus propios recursos.
        */
        sitioSeguro ? "img-src 'self' https: data: blob:" : 'img-src * data: blob:',

        /*
          Audio y vídeo, por lo mismo: el archivo de declaraciones, los
          informativos y la emisión. En la web de verdad solo https: el Icecast
          sirve en claro, pero en una página https la emisión va siempre por el
          puente de mismo origen (/radio/stream, ver src/lib/radioStream.ts). En
          local por http se le apunta directamente, y por eso ahí sigue abierto.
        */
        sitioSeguro ? "media-src 'self' https: blob:" : 'media-src * blob:',

        // Un enlace http que se cuele en una noticia vieja se pide por https.
        ...(sitioSeguro ? /** @type {const} */ (['upgrade-insecure-requests']) : []),

        // Tipografías: solo las que sirve el propio diario (ver `fonts`).
        "font-src 'self' data:",

        /*
          Las peticiones del navegador van todas a la propia API: analítica,
          buscador, anuncios, tiempo y el asistente. Ninguna sale fuera (la
          comprobación anti-robots habla con Cloudflare desde su propio marco,
          no desde la página).
        */
        "connect-src 'self'",

        /*
          Vídeo incrustado. Es la misma lista blanca que ya aplica el saneador
          del cuerpo y de los anuncios: solo youtube-nocookie (www.youtube.com
          sobraba, ningún marco lo usa; revisión del 20-dic). Y el marco de
          Cloudflare Turnstile, la comprobación anti-robots de los formularios
          (ver src/lib/turnstile-navegador.ts).
        */
        'frame-src https://www.youtube-nocookie.com https://challenges.cloudflare.com',

        // El diario no usa Flash, Java ni <object>: se cierra del todo.
        "object-src 'none'",

        /*
          Sin esto, un <base href="https://…"> colado en el cuerpo de una
          entrada reescribe TODOS los enlaces y recursos relativos de la página
          hacia otro dominio. Es un secuestro completo de la página con una sola
          etiqueta que no ejecuta nada, así que el saneador de HTML no lo ve
          como peligroso.
        */
        "base-uri 'self'",

        // Ningún formulario del diario envía fuera; el del panel, menos.
        "form-action 'self'",

        // Solo vale en cabecera (un <meta> lo ignora), que es como sale.
        "frame-ancestors 'self'",

        "worker-src 'self' blob:",
        "manifest-src 'self'",

        /*
          Dónde avisa el navegador de lo que ha bloqueado.

          Va porque una política de contenido es lo único de esta revisión que
          puede romper algo sin dar la cara: lo que se bloquea no deja rastro en
          el servidor y el síntoma aparece en el navegador de un lector, no
          aquí. Con esto, lo que estorbe sale en el registro del contenedor el
          primer día en vez de descubrirse por una queja.
        */
        'report-uri /api/csp-informe',
      ],

      scriptDirective: {
        hashes: hashesDeScriptsEnLinea(),
        resources: [
          /*
            `'self'` VA EXPRESAMENTE: en cuanto se le dan `resources`, Astro deja
            de poner los suyos, y sin él el diario bloquearía sus propios guiones.
          */
          "'self'",
          /*
            El guion de Cloudflare Turnstile, la comprobación anti-robots de los
            formularios. Solo se carga al abrir el asistente o al escribir en
            contacto (ver src/lib/turnstile-navegador.ts).
          */
          'https://challenges.cloudflare.com',
        ],
      },

      styleDirective: {
        resources: [
          /*
            `'self'` VA EXPRESAMENTE, y no sobra.

            En cuanto se le dan `resources` propios, Astro deja de poner los
            suyos: sin esta línea, `style-src` se queda con la fuente de Google y
            las firmas, y el diario bloquea SUS PROPIAS hojas de estilo —las de
            /_astro/ y la de /api/estilos.css—, o sea que se queda sin maqueta
            ninguna. Se vio al reconstruir, comparando con lo que salía antes.
          */
          "'self'",

          /*
            Ya no hace falta abrir la hoja de las tipografías de Google: desde
            el 17-dic las cuatro letras las sirve la propia web (ver `fonts`).
            Si algún día vuelven a venir de fuera, hay que abrirla aquí: sin
            ella el diario pierde SUS CUATRO LETRAS y cae a las del sistema, y
            desde el servidor no se nota (lo caza el `report-uri` de arriba).
          */

          /*
            `'unsafe-inline'` SÓLO para el atributo `style`, no para bloques
            <style>.

            Hace falta porque diez componentes de React pintan medidas
            calculadas —el ancho de una barra, el desplazamiento de un
            carrusel— con `style={{…}}`, y eso sale como atributo. Firmar
            atributos uno a uno no es posible: el valor cambia en cada render.

            El reparto importa: los bloques <style> siguen exigiendo firma, que
            es donde se colaría una hoja entera ajena. Un atributo suelto no
            puede cargar nada de fuera ni ejecutar código.
          */
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
        hashes: firmasEstiloPageFlip(),
      },
    },
  },

  /*
    El diario no tiene Markdown: el contenido llega de WordPress ya en HTML. Shiki,
    el resaltador que Astro trae encendido, pinta con atributos `style` que la
    política de contenido no admite, y Astro avisaba de ello en cada construcción.
  */
  markdown: { syntaxHighlight: false },

  vite: {
    plugins: [tailwindcss()],
    // El trabajador de PDF.js (lib/flipbook/trabajador.ts) carga piezas sueltas con `import()`.
    worker: { format: 'es' },
    // pg es un cliente de Node: no debe intentar empaquetarse para el navegador.
    ssr: { external: ['pg'] },
    environments: {
      client: {
        build: {
          // El CSS va aparte, abajo: lo genera también la parte del servidor. Aquí no puede ir
          // en `build` general, porque Astro junta la lista dos veces y Vite no admite repetidos.
          target: NAVEGADORES,
        },
      },
    },
    build: {
      cssTarget: NAVEGADORES,
      /*
        Dos trozos pasan de los 500 kB del aviso, y los dos a sabiendas: el panel
        de administración, que lleva el editor Tiptap entero (~720 kB), y el visor
        de los cuadernillos, que lleva pdf.js (~500 kB). Cada uno se carga sólo en
        su página, nunca en la portada ni en una noticia. El tope queda justo por
        encima para que avise si crece cualquier otro.
      */
      chunkSizeWarningLimit: 800,
    },
  },

  integrations: [react()]
});
