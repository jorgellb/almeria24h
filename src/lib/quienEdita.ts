import type { APIContext } from 'astro';
import { SESSION_COOKIE, USUARIO_MAESTRO, usuarioDeSesion } from './adminAuth';
import { obtenerUsuario } from './cms/usuarios';

/**
 * Quién está firmando el cambio, en texto y listo para guardar.
 *
 * Se resuelve a NOMBRE y no a identificador porque el historial tiene que
 * seguir diciendo quién fue aunque esa persona se dé de baja después. Guardar
 * sólo el número dejaría el historial lleno de huecos el día que alguien deje
 * la redacción, que es justo cuando más falta hace saber quién tocó qué.
 */
export async function quienEdita(context: APIContext): Promise<string> {
  const id = usuarioDeSesion(context.cookies.get(SESSION_COOKIE)?.value);
  if (id === null) return 'desconocido';
  if (id === USUARIO_MAESTRO) return 'clave maestra';

  try {
    /* Por identificador y no recorriendo la tabla entera: esto se llama en cada
       guardado, y traerse todos los usuarios para quedarse con un nombre es
       trabajo de más en el camino que más importa que sea rápido. */
    return (await obtenerUsuario(id))?.nombre ?? 'usuario retirado';
  } catch {
    return 'desconocido';
  }
}
