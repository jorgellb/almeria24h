import type { NuevoContacto } from '../cms/contactos';
import { pedirAlGestor } from './gestor';

/** Guarda un contacto en «Mensajes» del gestor. Espera 10 s como mucho y lanza un error si no se guardó. */
export async function guardarContactoWP(datos: NuevoContacto): Promise<number> {
  const respuesta = await pedirAlGestor('contacto', { metodo: 'POST', cuerpo: datos, esperaMs: 10_000 });
  if (!respuesta.ok) throw new Error(`el gestor respondió ${respuesta.status}`);
  const { id } = (await respuesta.json()) as { id?: unknown };
  if (typeof id !== 'number') throw new Error('el gestor no devolvió el número del mensaje');
  return id;
}
