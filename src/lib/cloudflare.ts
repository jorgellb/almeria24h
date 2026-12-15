/**
 * Las direcciones desde las que Cloudflare llama al servidor.
 *
 * Con la web detrás de Cloudflare, la conexión que llega a Traefik es de un
 * servidor de Cloudflare, no del lector. Saber si un salto es de Cloudflare
 * permite fiarse de la cabecera `CF-Connecting-IP` solo cuando la puso
 * Cloudflare: si llega de cualquier otro sitio, la pudo escribir cualquiera.
 *
 * Copiada de https://www.cloudflare.com/ips-v4 y /ips-v6 el 15-dic-2026.
 * Cloudflare la cambia muy de tarde en tarde; si añade rangos, las visitas que
 * entren por ellos cuentan con la IP de Cloudflare hasta que se copie aquí.
 */
import { BlockList, isIP } from 'node:net';

export const RANGOS_CLOUDFLARE: readonly string[] = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

const lista = new BlockList();
for (const rango of RANGOS_CLOUDFLARE) {
  const [red, bits] = rango.split('/');
  lista.addSubnet(red, Number(bits), red.includes(':') ? 'ipv6' : 'ipv4');
}

export function esDeCloudflare(ip: string): boolean {
  // Una IPv4 escrita como IPv6 («::ffff:162.158.1.1») es la misma dirección.
  const limpia = ip.trim().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');
  const version = isIP(limpia);
  if (!version) return false;
  return lista.check(limpia, version === 4 ? 'ipv4' : 'ipv6');
}
