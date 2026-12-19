// Para las pruebas: lo que se arranque con `node --import ./scripts/lib/sin-red.mjs`
// no puede abrir conexiones fuera de la máquina. La web de verdad pediría el tiempo
// a MET Norway (y lo que venga después) en cada prueba; aquí la conexión falla al
// momento, como un corte de red, y se avisa por stderr con «[sin-red] <host>».
import net from 'node:net';
import tls from 'node:tls';

const LOCALES = new Set(['127.0.0.1', 'localhost', '::1', '']);

/** El destino de net.connect / tls.connect, en cualquiera de sus formas de llamada. */
function destino(args) {
  const [a, b] = args;
  if (a && typeof a === 'object') return a.path ? '' : String(a.host ?? a.hostname ?? 'localhost');
  if (typeof a === 'string' && Number.isNaN(Number(a))) return ''; // ruta de socket
  return typeof b === 'string' ? b : 'localhost';
}

for (const [modulo, nombre] of [[net, 'connect'], [net, 'createConnection'], [tls, 'connect']]) {
  const original = modulo[nombre];
  modulo[nombre] = function (...args) {
    const host = destino(args).replace(/^\[|\]$/g, '');
    if (LOCALES.has(host)) return original.apply(this, args);
    process.stderr.write(`[sin-red] ${host}\n`);
    // Un enchufe que falla después, como una red caída: quien llama ya ha puesto sus escuchas.
    const enchufe = new net.Socket();
    setImmediate(() => enchufe.destroy(Object.assign(new Error(`sin red en las pruebas: ${host}`), { code: 'ENETUNREACH' })));
    return enchufe;
  };
}
