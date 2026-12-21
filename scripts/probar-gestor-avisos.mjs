/**
 * Los avisos del gestor a los demás:
 *   - a los buscadores (IndexNow), al publicar, corregir o retirar una pieza: sus pruebas
 *     en PHP (scripts/probar-gestor-avisos.php), con el `php` del sistema o la imagen
 *     oficial de Docker sin red, como scripts/probar-gestor-seguridad.mjs;
 *   - a la redacción, en el editor, cuando la foto destacada es pequeña para Discover
 *     (wordpress/almanzora-astro/foto-destacada.js), con un `wp` de mentira.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const FICHEROS = ['scripts/probar-gestor-avisos.php', 'wordpress/almanzora-astro/inc/indexnow.php'];

function hay(orden, args) {
  return spawnSync(orden, args, { stdio: 'ignore' }).status === 0;
}

test('el aviso a los buscadores pasa sus pruebas en PHP', (t) => {
  let salida;
  try {
    if (hay('php', ['-v'])) {
      salida = execFileSync('php', [FICHEROS[0]], { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } else if (hay('docker', ['image', 'inspect', 'php:8-cli'])) {
      const paquete = execFileSync('tar', ['-c', ...FICHEROS], { cwd: RAIZ });
      salida = execFileSync('docker', ['run', '-i', '--rm', '--network', 'none', 'php:8-cli', 'sh', '-c',
        `mkdir /app && cd /app && tar -x && php ${FICHEROS[0]}`], { input: paquete, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    } else {
      t.skip('ni php ni la imagen php:8-cli');
      return;
    }
  } catch (error) {
    assert.fail(`${error.stdout ?? ''}${error.stderr ?? ''}`);
  }
  const hechas = /^(\d+) pruebas, 0 fallos$/m.exec(salida);
  assert.ok(hechas && Number(hechas[1]) >= 35, salida);
});

test('la web sirve el fichero de la clave de IndexNow, con la misma clave que el gestor', () => {
  const clave = /const INDEXNOW_CLAVE = '([0-9a-f]{32})';/.exec(leer('wordpress/almanzora-astro/inc/indexnow.php'))?.[1];
  assert.ok(clave, 'el gestor declara su clave');
  const fichero = `public/${clave}.txt`;
  assert.ok(existsSync(new URL(`../${fichero}`, import.meta.url)), `falta ${fichero}`);
  assert.equal(leer(fichero), clave, 'el fichero contiene solo la clave');
});

test('el plugin carga el aviso a los buscadores y el de la foto destacada', () => {
  const principal = leer('wordpress/almanzora-astro/almanzora-astro.php');
  assert.match(principal, /require_once __DIR__ \. '\/inc\/indexnow\.php';/);
  assert.match(principal, /require_once __DIR__ \. '\/inc\/foto-destacada\.php';/);
  const carga = leer('wordpress/almanzora-astro/inc/foto-destacada.php');
  assert.match(carga, /enqueue_block_editor_assets/, 'solo en el editor de bloques');
  assert.match(carga, /foto-destacada\.js/);
  assert.match(carga, /'wp-data'/, 'depende de wp-data');
  assert.match(carga, /'wp-notices'/, 'y de wp-notices');
});

/* ---------------- El aviso de la foto destacada, con un editor de mentira ---------------- */

function editorDeMentira({ tipo = 'post', destacada = 0, medios = {} } = {}) {
  const oyentes = [];
  const avisos = new Map();
  const llamadas = [];
  const estado = { tipo, destacada, medios };
  const wp = {
    data: {
      subscribe(f) {
        oyentes.push(f);
        return () => {};
      },
      select(almacen) {
        if (almacen === 'core/editor') {
          return {
            getCurrentPostType: () => estado.tipo,
            getEditedPostAttribute: (campo) => (campo === 'featured_media' ? estado.destacada : undefined),
          };
        }
        if (almacen === 'core') return { getMedia: (id) => estado.medios[id] };
        throw new Error(`almacén inesperado: ${almacen}`);
      },
      dispatch(almacen) {
        assert.equal(almacen, 'core/notices');
        return {
          createWarningNotice: (texto, opciones) => {
            avisos.set(opciones.id, texto);
            llamadas.push(['crear', opciones.id]);
          },
          removeNotice: (id) => {
            avisos.delete(id);
            llamadas.push(['quitar', id]);
          },
        };
      },
    },
  };
  const contexto = vm.createContext({ wp });
  contexto.window = contexto;
  vm.runInContext(leer('wordpress/almanzora-astro/foto-destacada.js'), contexto);
  return { estado, avisos, llamadas, contexto, cambiar: () => oyentes.forEach((f) => f()) };
}

const foto = (ancho) => ({ id: 1, media_details: { width: ancho, height: Math.round(ancho * 0.66) } });

test('el texto del aviso: el ancho de la foto y el mínimo de Discover', () => {
  const { contexto } = editorDeMentira();
  const { mensaje } = contexto.almanzoraFotoDestacada;
  assert.match(mensaje(960), /960 px/);
  assert.match(mensaje(960), /1\.200 px/);
  assert.match(mensaje(960), /Discover/);
  assert.equal(mensaje(1200), null, 'justo 1.200 vale');
  assert.equal(mensaje(4000), null);
  assert.equal(mensaje(undefined), null, 'sin ancho conocido no se avisa');
  assert.equal(mensaje(0), null);
});

test('una foto destacada de 960 px en una noticia: un aviso, una sola vez', () => {
  const ed = editorDeMentira({ destacada: 5, medios: { 5: foto(960) } });
  ed.cambiar();
  assert.equal(ed.avisos.size, 1);
  assert.match([...ed.avisos.values()][0], /960 px/);
  ed.cambiar();
  ed.cambiar();
  assert.equal(ed.llamadas.filter(([q]) => q === 'crear').length, 1, 'no se repite a cada cambio del editor');
});

test('al cambiar por una foto grande, el aviso se va', () => {
  const ed = editorDeMentira({ destacada: 5, medios: { 5: foto(960), 6: foto(1600) } });
  ed.cambiar();
  assert.equal(ed.avisos.size, 1);
  ed.estado.destacada = 6;
  ed.cambiar();
  assert.equal(ed.avisos.size, 0);
});

test('al quitar la foto destacada, el aviso se va', () => {
  const ed = editorDeMentira({ destacada: 5, medios: { 5: foto(800) } });
  ed.cambiar();
  ed.estado.destacada = 0;
  ed.cambiar();
  assert.equal(ed.avisos.size, 0);
});

test('mientras el gestor no ha traído la foto no se avisa; cuando llega, sí', () => {
  const ed = editorDeMentira({ destacada: 7, medios: {} });
  ed.cambiar();
  assert.equal(ed.avisos.size, 0);
  ed.estado.medios[7] = foto(700);
  ed.cambiar();
  assert.equal(ed.avisos.size, 1);
});

test('si la redacción cierra el aviso, no vuelve mientras no cambie la foto', () => {
  const ed = editorDeMentira({ destacada: 5, medios: { 5: foto(960), 8: foto(900) } });
  ed.cambiar();
  ed.avisos.clear(); // la equis del aviso
  ed.cambiar();
  assert.equal(ed.avisos.size, 0);
  ed.estado.destacada = 8;
  ed.cambiar();
  assert.equal(ed.avisos.size, 1, 'con otra foto pequeña, sí');
});

test('fuera de las noticias (páginas, informativos) no se avisa', () => {
  const ed = editorDeMentira({ tipo: 'page', destacada: 5, medios: { 5: foto(600) } });
  ed.cambiar();
  assert.equal(ed.avisos.size, 0);
});
