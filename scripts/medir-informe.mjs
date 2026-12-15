// Mide lo que tarda el informe de estadísticas con el tráfico del periódico real
// (unas 37.000 páginas vistas y 30.000 sesiones al mes), en una MariaDB local
// con datos sintéticos. Solo toca el contenedor que se le da.
//
//   1. Sacar de cms las consultas del informe y la forma de las tablas, en JSON:
//      {"construir": [...], "consultas": [...], "sesiones": "CREATE TABLE …", "visitas": "CREATE TABLE …",
//       "totales": ["CREATE TABLE …dias", "…dias_repartos", "…dias_paginas"]}
//      (wp eval-file con add_filter('query', …) dentro de una transacción que se deshace: una primera
//      vuelta de informe_estadisticas sin totales, «construir», y una segunda que solo los lee, «consultas»).
//   2. docker run -d --name medir-informe -e MARIADB_ROOT_PASSWORD=medir -e MARIADB_DATABASE=medir \
//        mariadb:12.3 --innodb-buffer-pool-size=128M
//   3. node scripts/medir-informe.mjs capturado.json --preparar   (crea y llena las tablas)
//      node scripts/medir-informe.mjs capturado.json              (mide)
//
// --preparar crea las tablas, las llena y construye los totales por día con las consultas de
// «construir» (lo que paga una sola vez el primer informe). Después, cada consulta de «consultas»
// corre tres veces y cuenta la mediana; el total es la suma.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const [fichero, ...opciones] = process.argv.slice(2);
if (!fichero) {
  console.error('Uso: node scripts/medir-informe.mjs capturado.json [--preparar]');
  process.exit(2);
}
const CONTENEDOR = process.env.CONTENEDOR ?? 'medir-informe';
const capturado = JSON.parse(readFileSync(fichero, 'utf8'));

function mariadb(sql, ...extra) {
  return execFileSync('docker', ['exec', '-i', CONTENEDOR, 'mariadb', '-uroot', '-pmedir', 'medir', ...extra], {
    input: sql, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
}

const VISITAS = 520_000;
const SESIONES = 410_000;
const DIAS = 400;

if (opciones.includes('--preparar')) {
  const prefijo = capturado.sesiones.match(/CREATE TABLE `(\w+)almanzora_sesiones`/)[1];
  const t = (nombre) => `${prefijo}almanzora_${nombre}`;
  // Hora de lectura parecida a la real: poca de madrugada, picos a las 8 y a las 21.
  const hora = (n) => `ELT(1 + ${n} % 40, 0,1,6,7,7,8,8,8,9,9,10,10,11,11,12,12,13,13,14,14,15,16,17,18,18,19,19,20,20,20,21,21,21,21,22,22,22,23,23,9)`;
  const momento = (n, total) => `TIMESTAMP(CURDATE() - INTERVAL ${DIAS - 1} DAY)
      + INTERVAL (${n} * ${DIAS} DIV ${total}) DAY + INTERVAL ${hora(n)} HOUR + INTERVAL (${n} % 3600) SECOND`;
  mariadb(`
    DROP TABLE IF EXISTS ${t('sesiones')}, ${t('visitas')}, ${t('anuncios')}, ${t('dias')}, ${t('dias_repartos')}, ${t('dias_paginas')};
    ${capturado.sesiones};
    ${capturado.visitas};
    ${(capturado.totales ?? []).map((sql) => sql + ';').join('\n')}
    CREATE TABLE ${t('anuncios')} (fecha date NOT NULL, hueco varchar(40) NOT NULL, anunciante varchar(120) NOT NULL DEFAULT '',
      impresiones int unsigned NOT NULL DEFAULT 0, clics int unsigned NOT NULL DEFAULT 0, PRIMARY KEY (fecha, hueco, anunciante));
    INSERT INTO ${t('sesiones')} (id, visitante, inicio, ultima_actividad, fecha, paginas, segundos, referente, referente_tipo,
        utm_source, utm_medium, utm_campaign, pais, region, ciudad, navegador, sistema, dispositivo, idioma, ancho)
      SELECT LPAD(HEX(seq), 40, '0'), MD5(seq), m, m, DATE(m + INTERVAL 1 HOUR), 1 + (seq % 3 = 0) + (seq % 7 = 0), seq % 400,
        ELT(1 + seq % 6, 'google.com', 'facebook.com', NULL, NULL, 't.co', 'almeria360.com'),
        ELT(1 + seq % 5, 'Buscador', 'Redes', 'Directo', 'Enlace', NULL),
        IF(seq % 50 = 0, 'boletin', NULL), IF(seq % 50 = 0, 'email', NULL), IF(seq % 100 = 0, 'navidad', NULL),
        IF(seq % 20 = 0, NULL, IF(seq % 10 < 8, 'ES', CONCAT('P', seq % 40))), CONCAT('Región ', seq % 30), CONCAT('Ciudad ', seq % 300),
        ELT(1 + seq % 5, 'Chrome', 'Safari', 'Firefox', 'Edge', 'Samsung Internet'), ELT(1 + seq % 4, 'Android', 'iOS', 'Windows', 'macOS'),
        ELT(1 + seq % 3, 'Móvil', 'Escritorio', 'Tablet'), ELT(1 + seq % 4, 'es-ES', 'es', 'en-GB', 'fr-FR'), 390
      FROM (SELECT seq, ${momento('seq', SESIONES)} AS m FROM seq_1_to_${SESIONES}) s;
    INSERT INTO ${t('visitas')} (sesion_id, visitante, ruta, titulo, seccion, segundos, profundidad, creada_en, fecha)
      SELECT LPAD(HEX(1 + seq * ${SESIONES} DIV ${VISITAS}), 40, '0'), MD5(1 + seq * ${SESIONES} DIV ${VISITAS}),
        CONCAT('/noticia-', a, '/'), CONCAT('Titular de la noticia número ', a),
        IF(seq % 10 < 3, NULL, CONCAT('Sección ', seq % 15)), seq % 300, seq % 101, m, DATE(m + INTERVAL 1 HOUR)
      FROM (SELECT seq, m, GREATEST(0, (seq * ${DIAS} DIV ${VISITAS}) * 12 + 11 - FLOOR(POW((seq * 7919 % 1000) / 1000, 6) * 3000)) AS a
        FROM (SELECT seq, ${momento('seq', VISITAS)} AS m FROM seq_1_to_${VISITAS}) x) v;
    INSERT INTO ${t('anuncios')}
      SELECT CURDATE() - INTERVAL d.seq DAY, CONCAT('hueco-', h.seq), CONCAT('Empresa ', h.seq % 7), 400 + d.seq % 50, d.seq % 9
      FROM seq_0_to_799 d, seq_1_to_22 h;
    ANALYZE TABLE ${t('sesiones')}, ${t('visitas')}, ${t('anuncios')};
  `);
  const inicio = performance.now();
  for (const sql of (capturado.construir ?? []).filter((q) => /^\s*INSERT/i.test(q))) mariadb(sql + ';');
  console.log(`Totales por día construidos en ${Math.round(performance.now() - inicio)} ms (lo que paga una vez el primer informe).`);
  console.log(mariadb(`SELECT (SELECT COUNT(*) FROM ${t('visitas')}) AS visitas, (SELECT COUNT(*) FROM ${t('sesiones')}) AS sesiones,
    (SELECT COUNT(DISTINCT fecha, ruta) FROM ${t('visitas')}) AS dia_ruta, (SELECT COUNT(*) FROM ${t('dias_paginas')}) AS dias_paginas,
    (SELECT COUNT(*) FROM ${t('dias_repartos')}) AS dias_repartos, (SELECT MIN(fecha) FROM ${t('visitas')}) AS desde,
    (SELECT MAX(fecha) FROM ${t('visitas')}) AS hasta`, '--table'));
  process.exit(0);
}

const mediana = (t) => [...t].sort((a, b) => a - b)[1];
let total = 0;
const filas = [];
for (const consulta of capturado.consultas) {
  // -vvv hace que el cliente diga lo que tardó cada sentencia: «(0.045 sec)».
  const salida = mariadb(`${consulta};\n`.repeat(3), '-vvv');
  const tiempos = [...salida.matchAll(/\((\d+\.\d+) sec\)/g)].map((m) => Number(m[1]) * 1000);
  if (tiempos.length !== 3) throw new Error('No se pudo cronometrar: ' + consulta.slice(0, 120));
  const ms = mediana(tiempos);
  total += ms;
  filas.push([ms, consulta.replace(/\s+/g, ' ').slice(0, 110)]);
}
for (const [ms, texto] of filas.sort((a, b) => b[0] - a[0])) console.log(`${String(Math.round(ms)).padStart(6)} ms  ${texto}`);
console.log(`${String(Math.round(total)).padStart(6)} ms  TOTAL (${filas.length} consultas, mediana de 3)`);
