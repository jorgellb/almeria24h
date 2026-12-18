/**
 * Lanza las pruebas en PHP de seguridad del gestor (candado de Access, ubicación de los vídeos).
 * Usa el `php` del sistema si lo hay; si no, la imagen oficial de Docker (php:8-cli), sin red.
 * A Docker los ficheros le llegan por la entrada estándar: montar la carpeta obligaría a
 * cambiar sus etiquetas de SELinux. Sin php ni Docker, la prueba se salta y lo dice.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const FICHEROS = ['scripts/probar-gestor-seguridad.php', 'wordpress/almanzora-astro/inc/acceso.php', 'wordpress/almanzora-astro/inc/medios-video.php', 'wordpress/almanzora-astro/inc/purga.php'];

function hay(orden, args) {
  return spawnSync(orden, args, { stdio: 'ignore' }).status === 0;
}

test('el candado y la ubicación de los vídeos del gestor pasan sus pruebas en PHP', (t) => {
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
  // Que haya corrido todo: un `exit` temprano también sale con 0 y sin decir nada.
  const hechas = /^(\d+) pruebas, 0 fallos$/m.exec(salida);
  assert.ok(hechas && Number(hechas[1]) >= 25, salida);
});
