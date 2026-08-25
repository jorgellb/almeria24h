import { getPool } from '../db';

/**
 * Los contactos que llegan por /contacto.
 *
 * Antes esta página era un `mailto:`. Para un medio que vive de la publicidad,
 * eso es el embudo más permeable que se puede montar: quien quería comprar
 * abría su cliente de correo —o no lo tenía configurado, que en un móvil es lo
 * normal— y ahí se acababa. Sin registro, sin seguimiento, y sin manera de
 * saber cuántos hubo. Un contacto comercial perdido no deja hueco: no se sabe
 * que existió.
 *
 * Guardarlo cambia tres cosas de golpe: se puede responder aunque el correo
 * rebote, se sabe qué servicio pide la gente —que es lo que dice dónde está el
 * negocio— y hay un estado que impide que una petición se quede sin contestar
 * porque quien la leyó estaba de vacaciones.
 *
 * NO HAY ENVÍO DE CORREO, y conviene que quede dicho: el proyecto no tiene
 * salida SMTP. El aviso a la redacción es el propio panel. Si algún día se
 * quiere notificación por correo, es añadir un proveedor aquí, no rehacer
 * nada: el contacto ya está guardado antes de avisar a nadie.
 */

export type EstadoContacto = 'nuevo' | 'en-curso' | 'cerrado' | 'descartado';

export const ESTADOS: EstadoContacto[] = ['nuevo', 'en-curso', 'cerrado', 'descartado'];

export function esEstado(valor: string): valor is EstadoContacto {
  return (ESTADOS as string[]).includes(valor);
}

export interface Contacto {
  id: number;
  intencion: string;
  nombre: string;
  email: string;
  telefono: string | null;
  empresa: string | null;
  /** Id del servicio del catálogo, cuando la intención es anunciarse. */
  servicio: string | null;
  presupuesto: string | null;
  mensaje: string;
  estado: EstadoContacto;
  /** Notas internas de quien lo atiende. No las ve el cliente. */
  nota: string | null;
  creado_en: string;
  /** De qué página venía. Dice qué contenido trae clientes. */
  origen: string | null;
}

export interface NuevoContacto {
  intencion: string;
  nombre: string;
  email: string;
  telefono?: string | null;
  empresa?: string | null;
  servicio?: string | null;
  presupuesto?: string | null;
  mensaje: string;
  origen?: string | null;
}

let esquemaListo = false;

export async function ensureContactosSchema(): Promise<void> {
  if (esquemaListo) return;
  await getPool().query(`
    create table if not exists contactos (
      id          serial primary key,
      intencion   text not null,
      nombre      text not null,
      email       text not null,
      telefono    text,
      empresa     text,
      servicio    text,
      presupuesto text,
      mensaje     text not null,
      estado      text not null default 'nuevo',
      nota        text,
      origen      text,
      creado_en   timestamptz not null default now()
    )
  `);
  /*
    El índice es por estado y fecha porque es LA consulta del panel: «los
    nuevos, los más recientes primero». Sin él, cada visita a la pestaña
    recorrería la tabla entera, y una tabla de contactos sólo crece.
  */
  await getPool().query(
    `create index if not exists contactos_estado_fecha on contactos (estado, creado_en desc)`
  );
  esquemaListo = true;
}

export async function guardarContacto(datos: NuevoContacto): Promise<number> {
  await ensureContactosSchema();

  const { rows } = await getPool().query<{ id: number }>(
    `insert into contactos
       (intencion, nombre, email, telefono, empresa, servicio, presupuesto, mensaje, origen)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     returning id`,
    [
      datos.intencion,
      datos.nombre,
      datos.email,
      datos.telefono ?? null,
      datos.empresa ?? null,
      datos.servicio ?? null,
      datos.presupuesto ?? null,
      datos.mensaje,
      datos.origen ?? null,
    ]
  );

  return rows[0].id;
}

export async function listarContactos(opciones?: {
  estado?: EstadoContacto;
  limite?: number;
}): Promise<Contacto[]> {
  await ensureContactosSchema();

  const limite = Math.min(300, Math.max(1, opciones?.limite ?? 100));

  const { rows } = opciones?.estado
    ? await getPool().query<Contacto>(
        `select * from contactos where estado = $1 order by creado_en desc limit $2`,
        [opciones.estado, limite]
      )
    : await getPool().query<Contacto>(
        `select * from contactos order by creado_en desc limit $1`,
        [limite]
      );

  return rows;
}

/** Cuántos hay sin atender. Va al rótulo de la pestaña del panel. */
export async function contarNuevos(): Promise<number> {
  await ensureContactosSchema();
  const { rows } = await getPool().query<{ n: string }>(
    `select count(*)::text as n from contactos where estado = 'nuevo'`
  );
  return Number(rows[0]?.n ?? 0);
}

export async function actualizarContacto(
  id: number,
  cambios: { estado?: EstadoContacto; nota?: string }
): Promise<void> {
  await ensureContactosSchema();

  /*
    Se construye la consulta con los campos que vengan, pero los NOMBRES de
    columna son literales del código y nunca del cliente: lo que llega de fuera
    viaja siempre como parámetro. Es la diferencia entre armar una consulta y
    dejar que la arme quien la llama.
  */
  const trozos: string[] = [];
  const valores: unknown[] = [];

  if (cambios.estado !== undefined) {
    valores.push(cambios.estado);
    trozos.push(`estado = $${valores.length}`);
  }
  if (cambios.nota !== undefined) {
    valores.push(cambios.nota.slice(0, 2000) || null);
    trozos.push(`nota = $${valores.length}`);
  }
  if (trozos.length === 0) return;

  valores.push(id);
  await getPool().query(
    `update contactos set ${trozos.join(', ')} where id = $${valores.length}`,
    valores
  );
}

/**
 * Cuántos contactos por servicio en los últimos noventa días.
 *
 * Es el dato que dice DÓNDE ESTÁ EL NEGOCIO, y no lo da ninguna otra pantalla:
 * si en tres meses han pedido nueve veces cuña de radio y ninguna banda
 * central, el catálogo está mal ordenado y la portada está vendiendo lo que
 * nadie quiere.
 */
export async function demandaPorServicio(): Promise<Array<{ servicio: string; n: number }>> {
  await ensureContactosSchema();
  const { rows } = await getPool().query<{ servicio: string; n: string }>(
    `select servicio, count(*)::text as n
       from contactos
      where servicio is not null
        and creado_en > now() - interval '90 days'
      group by servicio
      order by count(*) desc`
  );
  return rows.map((r) => ({ servicio: r.servicio, n: Number(r.n) }));
}
