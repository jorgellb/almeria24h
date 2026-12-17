/**
 * La web en local, leyendo de cms por un túnel SSH.
 *
 * Desde el 17-dic-2026 la API de cms va detrás de Cloudflare Access: en
 * producción la web la lee por dentro del servidor, y desde un ordenador hay que
 * entrar por un túnel. Esto manda allí las conexiones a cms sin cambiar la
 * dirección, que sale en las fotos y en los enlaces.
 *
 *   ssh -N -L 8443:<ip del servidor>:443 almanzora
 *   NODE_OPTIONS="--require ./scripts/cms-por-tunel.cjs" \
 *     WORDPRESS_URL=https://cms.actualidadalmanzora.es WORDPRESS_PORTAL=1 npx astro dev
 */
const tls = require('node:tls');

const GESTOR = 'cms.actualidadalmanzora.es';
const PUERTO = Number(process.env.CMS_PUERTO ?? 8443);
const conectar = tls.connect;

tls.connect = function connect(opciones, ...resto) {
  if (opciones && typeof opciones === 'object' && (opciones.host ?? opciones.hostname) === GESTOR) {
    opciones = { ...opciones, host: '127.0.0.1', hostname: undefined, port: PUERTO, servername: GESTOR };
  }
  return conectar.call(this, opciones, ...resto);
};
