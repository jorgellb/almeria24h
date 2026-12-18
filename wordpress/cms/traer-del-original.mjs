#!/usr/bin/env node
/**
 * Trae al gestor (cms, en galeon) lo que la redacción ha publicado o cambiado
 * en la web de siempre (actualidadalmanzora.es) desde la última vez: noticias,
 * podcasts (informativos y agenda cultural), fotos, audios y el orden de
 * «Entradas → Ordenar». Se puede repetir: lo ya traído se actualiza, no se duplica.
 *
 *   node wordpress/cms/traer-del-original.mjs --lote /ruta/lote.json            # solo leer y resumir
 *   node wordpress/cms/traer-del-original.mjs --lote … --simular               # probar en cms sin guardar
 *   node wordpress/cms/traer-del-original.mjs --lote … --copia --ficheros --aplicar
 *
 * --copia     copia de la base de cms en galeon antes de tocar nada
 * --ficheros  copia los ficheros nuevos de uploads (fotos, audios) a cms
 * --desde     «AAAA-MM-DD HH:MM:SS» (UTC); por defecto, donde lo dejó la última vez
 *
 * Del original solo se lee: consultas SELECT por ssh (`ssh almanzora`) y un tar
 * a la salida estándar. Lo que se hace con el lote está en
 * wordpress/almanzora-astro/inc/original.php (`wp almanzora original aplicar`).
 */
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/*
 * Lo que se copia de uploads: fotos, audios, vídeos y PDF. Nada que el servidor
 * pueda ejecutar (.php, .phtml, .htaccess…), por si el original tuviera algo
 * colado entre los ficheros subidos: se deja fuera y se avisa.
 */
const CONTENIDO = /\.(jpe?g|png|gif|webp|avif|mp3|ogg|oga|opus|m4a|aac|wav|mp4|m4v|mov|webm|pdf)$/i;

/** Las carpetas de mes (AAAA/MM) de las fotos y audios del lote: ahí están sus ficheros nuevos. */
export function carpetasDelLote(lote) {
  const carpetas = new Set();
  for (const { fila, meta } of lote.piezas) {
    if (fila.post_type !== 'attachment') continue;
    for (const [clave, valor] of meta) {
      const carpeta = clave === '_wp_attached_file' && /^(\d{4}\/\d{2})\/[^/]+$/.exec(String(valor))?.[1];
      if (carpeta) carpetas.add(carpeta);
    }
  }
  return [...carpetas].sort();
}

/**
 * Lo que hay que copiar a cms: lo que tiene la original y cms no, o tiene con
 * otro tamaño. Cada lista son líneas «tamaño ruta» (`find -printf '%s %p'`).
 *
 * Antes se copiaba «lo modificado desde la última vez», y una foto antigua que
 * entraba tarde en cms (16-dic, la del alcalde de Garrucha) se quedaba sin sus
 * ficheros. Comparando las dos carpetas se rellena cualquier hueco.
 */
export function queFalta(original, cms) {
  const leer = (linea) => {
    const corte = linea.indexOf(' ');
    const tamano = linea.slice(0, corte);
    return corte > 0 && /^\d+$/.test(tamano) ? [linea.slice(corte + 1), tamano] : null;
  };
  const enCms = new Map(cms.map(leer).filter(Boolean));
  return original.map(leer).filter(Boolean).filter(([ruta, tamano]) => enCms.get(ruta) !== tamano).map(([ruta]) => ruta);
}

/** Separa los ficheros que se copian de los que no son contenido. */
export function separarFicheros(nombres) {
  return {
    copiar: nombres.filter((n) => CONTENIDO.test(n)),
    fuera: nombres.filter((n) => !CONTENIDO.test(n)),
  };
}

/**
 * El guion (sh) que desempaqueta en `destino` el tar que llega por la entrada.
 * Primero en una carpeta aparte, donde se borra todo lo que no sea un fichero o
 * una carpeta normal (un enlace podría apuntar a wp-config.php), y después se
 * copia a uploads. Sin comillas simples: va dentro de `sh -c '…'`.
 */
export function guionDeEscritura(destino) {
  return [
    'set -e',
    'T=$(mktemp -d)',
    'tar xf - -C "$T" --no-same-owner --exclude="*.php*" --exclude="*.phtml" --exclude=".htaccess" --exclude=".user.ini"',
    'find "$T" ! -type f ! -type d -print -delete',
    `cp -R --preserve=timestamps "$T"/. "${destino}"/`,
    'find "$T" -delete',
  ].join('; ');
}

/*
 * Espera a que acabe un proceso; falla si no acaba bien o no arranca. Con 'exit'
 * y no 'close': la salida del primero se la queda el segundo y su 'close' no
 * llegaría nunca (node acababa con el await sin resolver).
 */
const fin = (proceso, nombre) =>
  new Promise((bien, mal) => {
    proceso.on('error', mal);
    proceso.on('exit', (codigo) => (codigo === 0 ? bien() : mal(new Error(`${nombre} acabó con ${codigo}`))));
  });

/** Pasa la salida de un proceso a la entrada de otro, sin shell; `entrada` va al primero. */
export async function encadenar([orden1, args1], [orden2, args2], entrada) {
  const primero = spawn(orden1, args1, { stdio: ['pipe', 'pipe', 'inherit'] });
  const segundo = spawn(orden2, args2, { stdio: [primero.stdout, 'inherit', 'inherit'] });
  // Si el primero sale sin leer su entrada, escribirle da EPIPE: lo que cuenta es su código de salida.
  primero.stdin.on('error', () => {});
  primero.stdin.end(entrada);
  await Promise.all([fin(primero, orden1), fin(segundo, orden2)]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await principal();

async function principal() {
  /*
    YA NO SE USA (17-dic-2026). La web de siempre (el Plesk) se formateó y `ssh almanzora`
    es ahora el servidor de PRODUCCIÓN: este guion trataría a producción como «el original».
    Se queda como historia de la migración (y sus piezas, con sus pruebas), pero no arranca.
  */
  console.error('traer-del-original: la web de siempre ya no existe y «ssh almanzora» es producción; este guion no se usa desde el 17-dic-2026.');
  process.exit(1);
  const { values: op } = parseArgs({
    options: {
      lote: { type: 'string' },
      desde: { type: 'string' },
      copia: { type: 'boolean', default: false },
      ficheros: { type: 'boolean', default: false },
      simular: { type: 'boolean', default: false },
      aplicar: { type: 'boolean', default: false },
      'usar-lote': { type: 'boolean', default: false },
    },
  });

  /** El último ID de la copia del 14-dic (LIMITE_COPIA en original.php). */
  const LIMITE_COPIA = 23661;
  const P = 'TCJR0_';
  const TIPOS = ['post', 'podcast', 'attachment', 'page', 'aa_edicion', 'aal_flipbook'];
  const TAXONOMIAS = ['category', 'post_tag', 'author', 'series', 'post_format'];
  const COLUMNAS = [
    'post_author', 'post_date', 'post_date_gmt', 'post_content', 'post_title', 'post_excerpt', 'post_status',
    'comment_status', 'ping_status', 'post_password', 'post_name', 'to_ping', 'pinged', 'post_modified',
    'post_modified_gmt', 'post_content_filtered', 'post_parent', 'guid', 'menu_order', 'post_type',
    'post_mime_type', 'comment_count',
  ];
  const UPLOADS_ORIGINAL = '/var/www/vhosts/actualidadalmanzora.es/httpdocs/wp-content/uploads';
  const WP_CMS = 'wordpress-v23z2qomfrwqlvvjvqm5nja0';
  const BD_CMS = 'mariadb-v23z2qomfrwqlvvjvqm5nja0';
  const FECHA = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/;

  const ssh = (host, orden, input) =>
    execFileSync('ssh', [host, orden], { input, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'inherit'] });
  const wp = (args, input) => ssh('galeon', `sudo -n /root/migracion-almanzora/wp.sh ${args}`, input);
  const lista = (xs) => xs.map((x) => `'${x}'`).join(', ');

  if (!op.lote) throw new Error('Falta --lote <fichero> (dónde guardar o leer el lote).');

  let lote;
  if (op['usar-lote']) {
    lote = JSON.parse(readFileSync(op.lote, 'utf8'));
  } else {
    const desde = op.desde ?? wp('almanzora original desde').trim();
    if (!FECHA.test(desde)) throw new Error(`Fecha «desde» rara: ${desde}`);
    const cuales = `select ID from ${P}posts where post_type in (${lista(TIPOS)}) and post_status <> 'auto-draft'
      and (post_modified_gmt >= '${desde}' or ID > ${LIMITE_COPIA})`;
    // Solo SELECT. Cada línea lleva delante qué es; JSON_OBJECT escapa saltos y tabuladores.
    const sql = `
      select concat('hasta\t', utc_timestamp());
      select concat('pieza\t', json_object('ID', ID, ${COLUMNAS.map((c) => `'${c}', ${c}`).join(', ')}))
        from ${P}posts where ID in (${cuales}) order by ID;
      select concat('meta\t', json_object('id', post_id, 'k', meta_key, 'v', meta_value))
        from ${P}postmeta where post_id in (${cuales}) and meta_key <> '_edit_lock' order by meta_id;
      select concat('termino\t', json_object('id', tr.object_id, 'tax', tt.taxonomy, 'slug', t.slug))
        from ${P}term_relationships tr join ${P}term_taxonomy tt on tt.term_taxonomy_id = tr.term_taxonomy_id
        join ${P}terms t on t.term_id = tt.term_id where tr.object_id in (${cuales}) order by tr.object_id, tr.term_order;
      select concat('definicion\t', json_object('id', t.term_id, 'tax', tt.taxonomy, 'slug', t.slug, 'name', t.name,
        'desc', tt.description, 'padre', coalesce(p.slug, '')))
        from ${P}term_taxonomy tt join ${P}terms t on t.term_id = tt.term_id left join ${P}terms p on p.term_id = tt.parent
        where tt.taxonomy in (${lista(TAXONOMIAS)});
      select concat('orden\t', ID, '\t', menu_order) from ${P}posts
        where post_status = 'publish' and post_type in ('post', 'podcast', 'aa_edicion', 'aal_flipbook');
      select concat('existe\t', ID) from ${P}posts where post_type in ('post', 'podcast') and ID <= ${LIMITE_COPIA};
    `;
    const salida = ssh('almanzora', 'mariadb aa_zora -N -r --default-character-set=utf8mb4', sql);
    lote = { version: 1, desde, hasta: '', piezas: [], definiciones: {}, terminos_por_id: {}, orden: {}, existentes: [] };
    const porId = new Map();
    for (const linea of salida.split('\n')) {
      if (!linea) continue;
      const corte = linea.indexOf('\t');
      const [tipo, resto] = [linea.slice(0, corte), linea.slice(corte + 1)];
      if (tipo === 'hasta') lote.hasta = resto;
      else if (tipo === 'pieza') {
        const { ID, ...fila } = JSON.parse(resto);
        const pieza = { ID, fila, meta: [], terminos: {} };
        porId.set(ID, pieza);
        lote.piezas.push(pieza);
      } else if (tipo === 'meta') {
        const { id, k, v } = JSON.parse(resto);
        porId.get(id)?.meta.push([k, v ?? '']);
      } else if (tipo === 'termino') {
        const { id, tax, slug } = JSON.parse(resto);
        const pieza = porId.get(id);
        if (pieza) (pieza.terminos[tax] ??= []).push(slug);
      } else if (tipo === 'definicion') {
        const { id, tax, slug, name, desc, padre } = JSON.parse(resto);
        (lote.definiciones[tax] ??= {})[slug] = { name, desc, padre };
        lote.terminos_por_id[id] = [tax, slug];
      } else if (tipo === 'orden') {
        const [id, orden] = resto.split('\t');
        lote.orden[id] = Number(orden);
      } else if (tipo === 'existe') lote.existentes.push(Number(resto));
    }
    if (!FECHA.test(lote.hasta) || lote.existentes.length < 100) throw new Error('La lectura del original ha salido incompleta.');
    writeFileSync(op.lote, JSON.stringify(lote));
  }

  // Las fechas acaban dentro de órdenes de shell (find, nombre de la copia): solo valen con su forma exacta.
  if (!FECHA.test(lote.desde) || !FECHA.test(lote.hasta)) throw new Error('El lote no trae fechas válidas.');

  const cuenta = {};
  for (const { ID, fila } of lote.piezas) {
    const clave = `${fila.post_type}${ID > LIMITE_COPIA ? ' nueva' : ''}`;
    cuenta[clave] = (cuenta[clave] ?? 0) + 1;
  }
  console.log('Del original, desde %s hasta %s (UTC):', lote.desde, lote.hasta, cuenta);
  for (const { ID, fila } of lote.piezas.filter((p) => ['post', 'podcast'].includes(p.fila.post_type))) {
    console.log(`  ${ID} ${fila.post_type} ${fila.post_status} ${fila.post_name || '(sin slug)'}`);
  }

  if (op.copia) {
    const fichero = `/root/migracion-almanzora/db/cms-antes-de-traer-${lote.hasta.replace(/[ :]/g, '-')}.sql.gz`;
    // La clave va por variable dentro del contenedor: ni en la orden ni en pantalla.
    ssh('galeon', `set -o pipefail; sudo -n docker exec ${BD_CMS} sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -uroot --single-transaction --quick "$MARIADB_DATABASE"' | gzip | sudo -n tee ${fichero} > /dev/null && sudo -n ls -la ${fichero}`);
    console.log(`Copia de la base de cms: ${fichero}`);
  }

  if (op.ficheros) {
    // Solo las carpetas de mes de las fotos y audios del lote, y sus copias de Imagify (backup/).
    const carpetas = carpetasDelLote(lote).flatMap((c) => [c, `backup/${c}`]);
    // Se listan las dos (tamaño y ruta) y se copia lo que falta o ha cambiado en cms.
    const listar = carpetas.map((c) => `if [ -d ${c} ]; then find ${c} -maxdepth 1 -type f -printf '%s %p\\0'; fi`).join('; ');
    const lineas = (salida) => salida.split('\0').filter(Boolean);
    const nombres = carpetas.length ? queFalta(
      lineas(ssh('almanzora', `cd ${UPLOADS_ORIGINAL} && ${listar}`)),
      // En cms la orden va por la entrada: así no pasa por tres niveles de comillas (ssh, sudo y el contenedor).
      lineas(ssh('galeon', `sudo -n docker exec -i ${WP_CMS} sh -s`, `cd /var/www/html/wp-content/uploads && ${listar}\n`)),
    ) : [];
    const { copiar, fuera } = separarFicheros(nombres);
    if (fuera.length) console.log('No se copian (no son fotos, audios, vídeos ni PDF):', fuera);
    if (copiar.length) {
      // Del original a cms sin pasar por un shell local: la lista entra por la entrada del tar.
      await encadenar(
        ['ssh', ['almanzora', `cd ${UPLOADS_ORIGINAL} && tar cf - --null -T -`]],
        ['ssh', ['galeon', `sudo -n docker exec -i -u www-data ${WP_CMS} sh -c '${guionDeEscritura('/var/www/html/wp-content/uploads')}'`]],
        copiar.join('\0'),
      );
    }
    console.log(`Ficheros copiados a cms: ${copiar.length}.`);
  }

  if (op.simular || op.aplicar) {
    console.log(wp(`almanzora original aplicar -${op.aplicar ? '' : ' --simular'}`, JSON.stringify(lote)));
  }
}
