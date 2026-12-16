// Pruebas de wordpress/cms/traer-del-original.mjs: qué carpetas mira y qué ficheros copia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carpetasDelLote, encadenar, guionDeEscritura, queFalta, separarFicheros } from '../wordpress/cms/traer-del-original.mjs';

const foto = (ID, fichero) => ({ ID, fila: { post_type: 'attachment' }, meta: [['_wp_attached_file', fichero]] });

test('solo mira las carpetas de mes de las fotos y audios del lote, sin rutas raras', () => {
  const lote = {
    piezas: [
      foto(1, '2026/12/pateras.jpg'),
      foto(2, '2026/12/15-12-2026-INFORMATIVO.mp3'),
      foto(3, '2019/04/foto-editada-hoy.jpg'),
      foto(4, '../../wp-config.php'),
      foto(5, '2026/12/../../../etc/passwd'),
      foto(6, 'sin-carpeta.jpg'),
      { ID: 7, fila: { post_type: 'post' }, meta: [['_wp_attached_file', '2018/01/no-es-una-foto.jpg']] },
    ],
  };
  assert.deepEqual(carpetasDelLote(lote), ['2019/04', '2026/12']);
});

test('copia fotos, audios, vídeos y PDF; deja fuera lo que no es contenido', () => {
  const { copiar, fuera } = separarFicheros([
    './2026/12/pateras.jpg', './2026/12/pateras-300x200.jpg.webp', './2026/12/AUDIO.MP3', './2026/12/nota.ogg',
    './backup/2026/12/pateras.jpg', './2026/12/cuadernillo.pdf', './2026/12/video.mp4',
    './2026/12/shell.php', './2026/12/foto.jpg.php', './2026/12/.htaccess', './2026/12/raro.phtml', './2026/12/datos.json',
  ]);
  assert.deepEqual(copiar, [
    './2026/12/pateras.jpg', './2026/12/pateras-300x200.jpg.webp', './2026/12/AUDIO.MP3', './2026/12/nota.ogg',
    './backup/2026/12/pateras.jpg', './2026/12/cuadernillo.pdf', './2026/12/video.mp4',
  ]);
  assert.deepEqual(fuera, ['./2026/12/shell.php', './2026/12/foto.jpg.php', './2026/12/.htaccess', './2026/12/raro.phtml', './2026/12/datos.json']);
});

test('al desempaquetar en cms solo quedan ficheros normales: ni enlaces ni .php', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'probar-traer-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const origen = join(base, 'origen');
  const destino = join(base, 'uploads');
  mkdirSync(join(origen, '2026/12'), { recursive: true });
  mkdirSync(join(destino, '2026/12'), { recursive: true });
  writeFileSync(join(origen, '2026/12/pateras.jpg'), 'foto');
  writeFileSync(join(origen, '2026/12/colado.php'), '<?php');
  symlinkSync('/etc/hostname', join(origen, '2026/12/enlace.jpg'));
  writeFileSync(join(destino, '2026/12/ya-estaba.jpg'), 'vieja');
  const tar = execFileSync('tar', ['cf', '-', '-C', origen, '2026/12/pateras.jpg', '2026/12/colado.php', '2026/12/enlace.jpg']);
  execFileSync('sh', ['-c', guionDeEscritura(destino)], { input: tar });
  assert.deepEqual(readdirSync(join(destino, '2026/12')).sort(), ['pateras.jpg', 'ya-estaba.jpg']);
});

test('encadenar pasa el tar de un proceso al otro y avisa cuando los dos acaban', async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'probar-traer-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const [origen, destino] = [join(base, 'origen'), join(base, 'uploads')];
  mkdirSync(join(origen, '2026/12'), { recursive: true });
  mkdirSync(destino);
  writeFileSync(join(origen, '2026/12/informativo.mp3'), 'audio');
  writeFileSync(join(origen, '2026/12/foto.jpg'), 'foto');
  await encadenar(['tar', ['cf', '-', '-C', origen, '--null', '-T', '-']], ['sh', ['-c', guionDeEscritura(destino)]], '2026/12/informativo.mp3\0');
  assert.deepEqual(readdirSync(join(destino, '2026/12')), ['informativo.mp3']);
  await assert.rejects(encadenar(['false', []], ['cat', []], ''), /acabó con 1/);
});

test('copia lo que falta en cms o ha cambiado de tamaño, aunque sea de antes de la última vez', () => {
  // Pasó el 16-dic: una foto del 15-dic entró en cms en la segunda pasada, y como
  // solo se copiaba «lo modificado desde la última vez», se quedó sin sus .jpg.
  const original = ['81640 2026/12/IMG-WA0002-e1797339390250.jpg', '59088 2026/12/IMG-WA0002.jpg.webp',
    '120 2026/12/con espacio (1).jpg', '10 backup/2026/12/IMG-WA0002.jpg', 'sin-tamaño.jpg', 'x 2026/12/raro.jpg'];
  const cms = ['59088 2026/12/IMG-WA0002.jpg.webp', '100 2026/12/con espacio (1).jpg', '5 2026/12/solo-en-cms.jpg'];
  assert.deepEqual(queFalta(original, cms),
    ['2026/12/IMG-WA0002-e1797339390250.jpg', '2026/12/con espacio (1).jpg', 'backup/2026/12/IMG-WA0002.jpg']);
  assert.deepEqual(queFalta(original.slice(1, 2), cms), []);
  assert.deepEqual(queFalta([], cms), []);
});
