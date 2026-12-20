// Pruebas de las fotos reducidas (src/lib/fotos.ts y src/lib/fotosServidor.ts):
// qué direcciones se reducen, qué peticiones se aceptan y cómo se convierten.
// Uso: node --test scripts/probar-fotos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  ANCHOS_DE_FOTO,
  atributosDeFoto,
  fotoATamanoPropio,
  fotoReducida,
  origenDeFoto,
  pedidoDeFoto,
  propsDeFoto,
  srcsetDeFoto,
} from '../src/lib/fotos.ts';
import { comprobarEnGestor, crearReductor, reducirFoto } from '../src/lib/fotosServidor.ts';

const CMS = 'https://cms.actualidadalmanzora.es/wp-content/uploads';

test('una foto del gestor se pide a la web al ancho que toca', () => {
  assert.equal(fotoReducida(`${CMS}/2026/12/palomares-1024x610.png`, 480), '/foto/480/2026/12/palomares-1024x610.png');
  // Lo que ya va codificado en la dirección se queda igual: la web lo pide así a cms.
  assert.equal(fotoReducida(`${CMS}/2026/10/Cami%C3%B3n%20rojo.jpg?ver=2`, 320), '/foto/320/2026/10/Cami%C3%B3n%20rojo.jpg');
});

test('lo que no es una foto del gestor se deja como está', () => {
  for (const url of [
    'https://otra-web.example/wp-content/uploads/2026/08/cartel.jpg', // otro sitio
    'https://turismolevantealmeriense.es/wp-content/uploads/2026/08/cartel.jpg', // la de turismo, pero sin www: otro origen
    'http://www.turismolevantealmeriense.es/wp-content/uploads/2026/08/cartel.jpg', // sin https
    'https://cms.actualidadalmanzora.es/wp-content/plugins/x.png', // fuera de las subidas
    `${CMS}/2026/12/documento.pdf`, // no es una foto
    `${CMS}/2026/12/dibujo.svg`, // SVG: puede llevar código dentro
    '/img/respaldo.jpg', // de la propia web
    '',
    null,
    undefined,
  ]) {
    assert.equal(fotoReducida(url, 480), null, String(url));
    assert.equal(srcsetDeFoto(url), undefined, String(url));
  }
});

test('el srcset ofrece los anchos fijos, hasta el tope que se pida', () => {
  const url = `${CMS}/2026/12/a.jpg`;
  assert.equal(
    srcsetDeFoto(url, 640),
    '/foto/160/2026/12/a.jpg 160w, /foto/320/2026/12/a.jpg 320w, /foto/480/2026/12/a.jpg 480w, /foto/640/2026/12/a.jpg 640w'
  );
  assert.equal(srcsetDeFoto(url).split(', ').length, ANCHOS_DE_FOTO.filter((a) => a <= 1024).length);
});

test('los atributos salen listos para React y para Astro, y vacíos si la foto no es del gestor', () => {
  const url = `${CMS}/2026/12/a.jpg`;
  assert.deepEqual(propsDeFoto(url, '96px', 160), { srcSet: '/foto/160/2026/12/a.jpg 160w', sizes: '96px' });
  assert.deepEqual(atributosDeFoto(url, '96px', 160), { srcset: '/foto/160/2026/12/a.jpg 160w', sizes: '96px' });
  // Sin srcset tampoco va sizes: suelto no sirve de nada.
  assert.deepEqual(propsDeFoto('/img/respaldo.jpg', '96px'), {});
  assert.deepEqual(atributosDeFoto(null, '96px'), {});
});

test('la web solo acepta los anchos de la lista y rutas limpias dentro de las subidas', () => {
  assert.deepEqual(pedidoDeFoto('/foto/480/2026/12/a.png'), { ancho: 480, ruta: '2026/12/a.png', fuente: 'cms' });
  assert.equal(origenDeFoto('2026/12/a.png'), `${CMS}/2026/12/a.png`);
  for (const pedido of [
    '/foto/481/2026/12/a.png', // ancho fuera de la lista: cada ancho nuevo sería otra conversión
    '/foto/480/../wp-config.php',
    '/foto/480/2026/%2e%2e/%2e%2e/wp-config.png',
    '/foto/480/2026/12/.oculta.png',
    '/foto/480/2026%2F12%2Fa.png',
    '/foto/480/2026/12/a.svg',
    '/foto/480/',
    '/foto/abc/2026/12/a.png',
    '/foto/480/2026//a.png',
    '/foto/otra/480/2026/12/a.png', // un origen que no está en la lista
    '/foto/turismo/481/2026/12/a.png',
    '/foto/turismo/480/../wp-config.png',
    '/foto/turismo/2026/12/a.png', // sin ancho
    '/foto/turismo/480/',
  ]) {
    assert.equal(pedidoDeFoto(pedido), null, pedido);
  }
});

const pngDe = (ancho, alto) =>
  sharp({ create: { width: ancho, height: alto, channels: 3, background: '#b33' } }).png().toBuffer();

test('la foto sale en WebP al ancho pedido, sin agrandar nunca la original', async () => {
  const grande = await reducirFoto(await pngDe(2000, 1000), 480);
  const meta = await sharp(grande).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, 480);
  assert.equal(meta.height, 240);

  const pequena = await sharp(await reducirFoto(await pngDe(300, 200), 800)).metadata();
  assert.equal(pequena.width, 300);
});

test('un GIF animado sigue animado', async () => {
  // Dos fotogramas de distinto color: el codificador de GIF junta los que son iguales.
  const cuadro = (color) => sharp({ create: { width: 200, height: 100, channels: 4, background: color } }).png().toBuffer();
  const animado = await sharp([await cuadro('#36c'), await cuadro('#c63')], { join: { animated: true } })
    .gif()
    .toBuffer();
  assert.equal((await sharp(animado, { animated: true }).metadata()).pages, 2);
  const meta = await sharp(await reducirFoto(animado, 160), { animated: true }).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.pages, 2);
});

test('cada foto se trae y se convierte una sola vez, aunque la pidan a la vez', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  let traidas = 0;
  const original = await pngDe(1200, 800);
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    traer: async () => {
      traidas++;
      return original;
    },
  });
  const [a, b] = await Promise.all([reductor.foto(480, '2026/12/a.png'), reductor.foto(480, '2026/12/a.png')]);
  assert.ok(a && b);
  assert.equal(traidas, 1);
  // Y la siguiente vez sale del disco.
  const c = await reductor.foto(480, '2026/12/a.png');
  assert.equal(traidas, 1);
  assert.deepEqual(c, a);
  assert.equal(readdirSync(dir).length, 1);
});

test('si cms no la da o no es una imagen, no hay foto y nada queda guardado', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const sinFoto = crearReductor({ dir, topeMB: 50, traer: async () => null });
  assert.equal(await sinFoto.foto(480, '2026/12/no-existe.png'), null);
  const noImagen = crearReductor({ dir, topeMB: 50, traer: async () => new TextEncoder().encode('<html>') });
  assert.equal(await noImagen.foto(480, '2026/12/no-imagen.png'), null);
  assert.equal(readdirSync(dir).length, 0);
});

test('el disco no pasa del tope: se van las copias menos usadas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  // Ruido: una foto que no se comprime, para que cada copia pese de verdad.
  const ruido = await sharp(Buffer.from(Array.from({ length: 800 * 800 * 3 }, () => Math.floor(Math.random() * 256))), {
    raw: { width: 800, height: 800, channels: 3 },
  })
    .png()
    .toBuffer();
  const reductor = crearReductor({ dir, topeMB: 0.4, traer: async () => ruido });
  for (let i = 0; i < 8; i++) await reductor.foto(800, `2026/12/f${i}.png`);
  const quedan = readdirSync(dir);
  assert.ok(quedan.length < 8, `quedan ${quedan.length}`);
  // La última se queda siempre, aunque ella sola pase del tope: es la que se acaba de pedir.
  assert.ok(quedan.length >= 1);
});

const espera = (ms) => new Promise((seguir) => setTimeout(seguir, ms));
const webps = (dir) => readdirSync(dir).filter((n) => n.endsWith('.webp'));

test('la descarga de la original también espera turno: nunca más de dos a la vez', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const original = await pngDe(300, 200);
  let dentro = 0;
  let maximo = 0;
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    traer: async () => {
      maximo = Math.max(maximo, ++dentro);
      await espera(30);
      dentro--;
      return original;
    },
  });
  const hechas = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => reductor.foto(160, `2026/12/f${i}.png`)));
  assert.ok(hechas.every(Boolean));
  assert.equal(maximo, 2);
});

test('con la cola llena no se espera: se sirve la original y no cuenta como fallo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const original = await pngDe(300, 200);
  let soltar;
  const parado = new Promise((seguir) => (soltar = seguir));
  const reductor = crearReductor({ dir, topeMB: 50, colaMaxima: 1, traer: () => parado.then(() => original) });
  // Dos con turno y una en la cola.
  const enMarcha = ['a', 'b', 'c'].map((n) => reductor.foto(160, `2026/12/${n}.png`));
  await espera(50);
  const cuarta = await Promise.race([reductor.foto(160, '2026/12/d.png'), espera(300).then(() => 'esperando')]);
  assert.equal(cuarta, null);
  soltar();
  assert.ok((await Promise.all(enMarcha)).every(Boolean));
  // Pasada la carga, la misma foto sale reducida: no quedó apuntada como fallo.
  assert.ok(await reductor.foto(160, '2026/12/d.png'));
});

test('la lista de fallos tiene tope: se olvidan los más viejos', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const pedidas = [];
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    maxFallos: 2,
    traer: async (ruta) => {
      pedidas.push(ruta);
      return null;
    },
  });
  for (const n of ['a', 'b', 'c']) await reductor.foto(160, `2026/12/${n}.png`);
  await reductor.foto(160, '2026/12/c.png'); // sigue apuntada: no se vuelve a pedir
  await reductor.foto(160, '2026/12/a.png'); // la más vieja se olvidó: se pide otra vez
  assert.deepEqual(pedidas, ['2026/12/a.png', '2026/12/b.png', '2026/12/c.png', '2026/12/a.png']);
});

test('una foto retirada del gestor deja de servirse y se borran todas sus copias', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const original = await pngDe(600, 400);
  let estado = 'vale';
  let comprobadas = 0;
  let traidas = 0;
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    vigenciaMs: 0,
    traer: async () => {
      traidas++;
      return original;
    },
    comprobar: async () => {
      comprobadas++;
      return estado;
    },
  });
  assert.ok(await reductor.foto(160, '2026/12/x.png'));
  assert.ok(await reductor.foto(320, '2026/12/x.png'));
  assert.equal(webps(dir).length, 2);
  // Sigue en cms: sale del disco, sin volver a traerla.
  assert.ok(await reductor.foto(160, '2026/12/x.png'));
  assert.equal(comprobadas, 1);
  assert.equal(traidas, 2);
  estado = 'retirada';
  assert.equal(await reductor.foto(160, '2026/12/x.png'), null);
  assert.deepEqual(webps(dir), []);
  assert.equal(await reductor.foto(320, '2026/12/x.png'), null);
  assert.equal(traidas, 2);
});

test('si cms no contesta al comprobar, la copia se sigue sirviendo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const original = await pngDe(600, 400);
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    vigenciaMs: 0,
    traer: async () => original,
    comprobar: async () => 'no se sabe',
  });
  const primera = await reductor.foto(160, '2026/12/y.png');
  assert.deepEqual(await reductor.foto(160, '2026/12/y.png'), primera);
  assert.equal(webps(dir).length, 1);
});

test('mientras la copia está vigente no se pregunta a cms', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const original = await pngDe(600, 400);
  let comprobadas = 0;
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    traer: async () => original,
    comprobar: async () => {
      comprobadas++;
      return 'vale';
    },
  });
  await reductor.foto(160, '2026/12/z.png');
  await reductor.foto(160, '2026/12/z.png');
  await reductor.foto(160, '2026/12/z.png');
  assert.equal(comprobadas, 0);
});

test('al comprobar, una foto que cms redirige o da por perdida cuenta como retirada', async () => {
  const fetchDeVerdad = globalThis.fetch;
  const respuestas = [];
  globalThis.fetch = async (url, opciones) => {
    respuestas.push([String(url), opciones?.method]);
    const siguiente = estados.shift();
    if (siguiente === 'cae') throw new TypeError('fetch failed');
    const [status, location] = Array.isArray(siguiente) ? siguiente : [siguiente];
    return new Response(null, { status, headers: location ? { location } : {} });
  };
  const estados = [
    200,
    [301, 'https://cms.actualidadalmanzora.es/'],
    [302, '/'],
    404,
    410,
    503,
    403,
    'cae',
    // Una redirección a otro sitio (una página de acceso, un aviso del servidor) no dice que la foto ya no esté.
    [302, 'https://almanzora.cloudflareaccess.com/cdn-cgi/access/login'],
    [301, 'https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/a.jpeg'],
    301,
  ];
  try {
    const vistos = [];
    const total = estados.length;
    for (let i = 0; i < total; i++) vistos.push(await comprobarEnGestor('2026/12/a.jpg'));
    // 301 a la portada: Rank Math manda ahí cualquier dirección que no existe; una foto que está nunca redirige.
    assert.deepEqual(vistos, ['vale', 'retirada', 'retirada', 'retirada', 'retirada', 'no se sabe', 'no se sabe', 'no se sabe',
      'no se sabe', 'no se sabe', 'no se sabe']);
    assert.deepEqual(respuestas[0], ['https://cms.actualidadalmanzora.es/wp-content/uploads/2026/12/a.jpg', 'HEAD']);
  } finally {
    globalThis.fetch = fetchDeVerdad;
  }
});

test('las fotos del texto de la noticia salen comprimidas, al mismo tamaño', async () => {
  const { sanitizeBody, sanitizePagina } = await import('../src/lib/cms/sanitize.ts');
  const html = `<p>Antes</p><img src="${CMS}/2026/12/mapa.png" alt="Mapa"><img src="https://otro.example/x.jpg" alt="">`;
  const limpio = sanitizeBody(html, { fotosReducidas: true });
  // La del gestor pasa por la web (1600 = el mayor ancho; nunca se agranda, así que queda a su tamaño).
  assert.match(limpio, /<img src="\/foto\/1600\/2026\/12\/mapa\.png" alt="Mapa" \/>/);
  // La de otro sitio, tal cual.
  assert.match(limpio, /<img src="https:\/\/otro\.example\/x\.jpg" alt="" \/>/);
  // Sin pedirlo no se cambia nada: el limpiador también lo usa la importación, que guarda lo que sale.
  assert.match(sanitizeBody(html), /src="https:\/\/cms\.actualidadalmanzora\.es\/wp-content\/uploads\/2026\/12\/mapa\.png"/);
  assert.match(sanitizePagina(html, { fotosReducidas: true }), /src="\/foto\/1600\/2026\/12\/mapa\.png"/);
  // Y lo peligroso sigue fuera.
  assert.doesNotMatch(sanitizeBody('<img src="javascript:alert(1)" onerror="x()">', { fotosReducidas: true }), /javascript|onerror/);
});

test('un anuncio del gestor tiene su WebP a su mismo tamaño; lo demás, nada', () => {
  // Las piezas de publicidad se suben al gestor, a uploads/piezas.
  assert.equal(fotoATamanoPropio(`${CMS}/piezas/c7f7ed21fa500f86.gif`), '/foto/1600/piezas/c7f7ed21fa500f86.gif');
  assert.equal(fotoATamanoPropio(`${CMS}/2026/12/a.jpg`), '/foto/1600/2026/12/a.jpg');
  assert.equal(fotoATamanoPropio('https://www.youtube.com/watch?v=abc'), null);
  assert.equal(fotoATamanoPropio('/img/comercial-vera/logo.jpg'), null);
  assert.equal(fotoATamanoPropio(`${CMS}/piezas/anuncio.mp4`), null);
  assert.equal(fotoATamanoPropio(undefined), null);
});

const TURISMO = 'https://www.turismolevantealmeriense.es/wp-content/uploads';

test('las fotos de la agenda (Turismo Levante Almeriense) también salen reducidas, con su prefijo', () => {
  // 17-dic: la agenda bajaba 4 MB en el móvil; las copias de la fuente son PNG.
  assert.equal(fotoReducida(`${TURISMO}/2026/12/MYC27.png`, 480), '/foto/turismo/480/2026/12/MYC27.png');
  assert.equal(
    srcsetDeFoto(`${TURISMO}/2026/12/MYC27.png`, 320),
    '/foto/turismo/160/2026/12/MYC27.png 160w, /foto/turismo/320/2026/12/MYC27.png 320w'
  );
  assert.deepEqual(pedidoDeFoto('/foto/turismo/480/2026/12/MYC27.png'), {
    ancho: 480,
    ruta: '2026/12/MYC27.png',
    fuente: 'turismo',
  });
  assert.equal(origenDeFoto('2026/12/MYC27.png', 'turismo'), `${TURISMO}/2026/12/MYC27.png`);
  // Las del gestor no cambian de dirección.
  assert.equal(origenDeFoto('2026/12/a.png', 'cms'), `${CMS}/2026/12/a.png`);
});

test('la misma ruta en dos orígenes son dos fotos: cada una se trae de su sitio y se guarda aparte', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const original = await pngDe(600, 400);
  const pedidas = [];
  const reductor = crearReductor({
    dir,
    topeMB: 50,
    traer: async (ruta, fuente) => {
      pedidas.push(`${fuente}:${ruta}`);
      return original;
    },
  });
  assert.ok(await reductor.foto(480, '2026/12/a.png'));
  assert.ok(await reductor.foto(480, '2026/12/a.png', 'turismo'));
  assert.deepEqual(pedidas, ['cms:2026/12/a.png', 'turismo:2026/12/a.png']);
  // La copia del gestor conserva su nombre de siempre: las que ya hay en disco siguen valiendo.
  const deSiempre = `480-${createHash('sha1').update('2026/12/a.png').digest('hex')}.webp`;
  assert.equal(webps(dir).length, 2);
  assert.ok(webps(dir).includes(deSiempre), webps(dir).join(' '));
});

test('al comprobar una foto de turismo, se pregunta a su web', async () => {
  const fetchDeVerdad = globalThis.fetch;
  const pedidas = [];
  globalThis.fetch = async (url) => {
    pedidas.push(String(url));
    return new Response(null, { status: 200 });
  };
  try {
    assert.equal(await comprobarEnGestor('2026/12/a.jpg', 'turismo'), 'vale');
    assert.deepEqual(pedidas, [`${TURISMO}/2026/12/a.jpg`]);
  } finally {
    globalThis.fetch = fetchDeVerdad;
  }
});

/*
  La carpeta permanente (volumen de Coolify) para que las copias no se pierdan
  al redesplegar. Lo que pide al código lo fijan las dos pruebas siguientes; lo
  que pide a la imagen, la última.
*/
test('con la carpeta permanente, tras reiniciar se sirven las copias guardadas sin volver a convertirlas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const original = await pngDe(600, 400);
  let traidas = 0;
  const opciones = {
    dir,
    topeMB: 50,
    traer: async () => {
      traidas++;
      return original;
    },
    comprobar: async () => 'vale',
  };
  const antes = await crearReductor(opciones).foto(320, '2026/12/p.png');
  // Otro reductor sobre la misma carpeta: lo que queda tras un despliegue.
  const despues = await crearReductor(opciones).foto(320, '2026/12/p.png');
  assert.equal(traidas, 1);
  assert.deepEqual(Buffer.from(despues), Buffer.from(antes));
});

test('tras reiniciar, el tope cuenta las copias que ya había en la carpeta', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'probar-fotos-'));
  const ruido = await sharp(Buffer.from(Array.from({ length: 800 * 800 * 3 }, () => Math.floor(Math.random() * 256))), {
    raw: { width: 800, height: 800, channels: 3 },
  })
    .png()
    .toBuffer();
  const holgado = crearReductor({ dir, topeMB: 50, traer: async () => ruido });
  for (let i = 0; i < 6; i++) await holgado.foto(800, `2026/12/r${i}.png`);
  assert.equal(webps(dir).length, 6);
  // Tras el reinicio no sabe cuánto hay hasta contarlo: al guardar la primera, barre.
  const ajustado = crearReductor({ dir, topeMB: 0.4, traer: async () => ruido });
  await ajustado.foto(800, '2026/12/r6.png');
  assert.ok(webps(dir).length < 7, `quedan ${webps(dir).length}`);
  assert.ok(webps(dir).some((n) => n === `800-${createHash('sha1').update('2026/12/r6.png').digest('hex')}.webp`));
});

test('en la imagen, las fotos reducidas van a una carpeta de node, fuera del temporal y de los medios', () => {
  const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
  const etapa = dockerfile.slice(dockerfile.indexOf('AS runtime'));
  const carpeta = /^ENV FOTOS_DIR=(\S+)$/m.exec(etapa)?.[1];
  assert.ok(carpeta, 'la imagen fija FOTOS_DIR');
  assert.ok(!carpeta.startsWith('/tmp') && !carpeta.startsWith('/img'), carpeta);
  // Docker estrena el volumen con el dueño que la carpeta tenga en la imagen.
  assert.ok(etapa.includes(`mkdir -p ${carpeta}`), 'la imagen crea la carpeta');
  const dueno = etapa.indexOf(`chown node:node ${carpeta}`);
  assert.ok(dueno > -1, 'la carpeta es de node');
  assert.ok(dueno < etapa.indexOf('USER node'), 'y se le da antes de dejar de ser root');
});

test('ningún componente pide ficheros a /medios/, el volumen del gestor antiguo (17-dic)', () => {
  // El servidor definitivo no lleva ese volumen: lo que se pida ahí da 404.
  // El retrato de la serie de la portada salía de él hasta la mudanza.
  const carpeta = new URL('../src/components/', import.meta.url);
  const culpables = readdirSync(carpeta, { recursive: true })
    .filter((f) => /\.(?:tsx?|astro)$/.test(f) && !f.startsWith('admin/'))
    .filter((f) => /['"`(]\/medios\//.test(readFileSync(new URL(f, carpeta), 'utf8')));
  assert.deepEqual(culpables, []);
});

test('las fotos de la página de Maraú se reducen como las del resto: cada <img> lleva su srcset y su sizes', () => {
  const pagina = readFileSync(new URL('../src/pages/marau-9-aniversario.astro', import.meta.url), 'utf8');
  const imagenes = pagina.match(/<img\b[\s\S]*?\/>/g) ?? [];
  assert.ok(imagenes.length >= 3, `se encuentran las fotos (${imagenes.length})`);
  for (const img of imagenes) assert.match(img, /\{\.\.\.atributosDeFoto\([^)]+\)\}/, img.replace(/\s+/g, ' ').slice(0, 90));
  // La portada se ve a todo lo ancho; las caras, a su medida fija.
  assert.match(pagina, /atributosDeFoto\(portada, '100vw', 1600\)/);
  assert.match(pagina, /atributosDeFoto\(v\.foto, '64px'\)/);
  assert.match(pagina, /atributosDeFoto\(v\.foto, '80px'\)/);
});
