// Pruebas de wordpress/cms/traer-del-original.mjs: qué carpetas mira y qué ficheros copia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carpetasDelLote, separarFicheros } from '../wordpress/cms/traer-del-original.mjs';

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
