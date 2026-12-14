import { getPool } from '../db';
import { wordpress } from '../wordpress/cliente';
import { ajustesWP } from '../wordpress/portal';
import {
  AJUSTES_POR_DEFECTO,
  LIMITES_AJUSTES,
  TEXTOS_AJUSTES,
  acotarAjuste,
  type AjusteNumerico,
  type AjusteTexto,
  type AjustesSitio,
  type DefinicionAjuste,
  type DefinicionTexto,
} from './ajustesTipos';

/**
 * Lectura y escritura de los ajustes del sitio.
 *
 * Este módulo SÓLO debe importarse desde el servidor: arrastra `pg`. Los tipos
 * y los límites viven en ajustesTipos.ts, que sí es seguro para el navegador.
 *
 * La tabla es de clave y valor en lugar de columnas fijas, así añadir un ajuste
 * nuevo no obliga a migrar el esquema.
 */

export type { AjustesSitio };

/*
  La tabla se crea una vez por proceso y no en cada lectura.

  `create table if not exists` no cambia nada la segunda vez, pero sigue siendo
  un viaje a la base, y esto se llamaba en cada render. Con la bandera, el coste
  se paga en la primera petición tras arrancar y nunca más.
*/
let esquemaListo = false;

export async function ensureAjustesSchema(): Promise<void> {
  if (esquemaListo) return;
  await getPool().query(`
    create table if not exists ajustes (
      clave          text primary key,
      valor          text not null,
      actualizado_en timestamptz not null default now()
    )
  `);
  esquemaListo = true;
}

/**
 * Los ajustes, cacheados medio minuto.
 *
 * Hace falta por cuántas veces se piden. Una sola página vista los leía cuatro
 * veces —la maqueta, el pie, la hoja de estilos dinámica y, en las de
 * servidor, la propia página—, y cada lectura eran dos viajes a la base. Eso se
 * escribió cuando delante había un CDN que absorbía las repeticiones; desde que
 * el diario se sirve de un servidor propio no hay tal CDN, así que las
 * repeticiones llegaban todas abajo, a un pool de dos conexiones.
 *
 * Medio minuto es bastante para que la portada deje de castigar a la base y
 * poco para que quien está moviendo el tamaño del logo en el panel vea el
 * efecto. Y guardar no espera nada: escribir vacía la caché.
 */
const FRESCURA_MS = 30_000;
let cacheAjustes: { valor: AjustesSitio; caduca: number } | null = null;

/** Se llama al guardar: lo que hay en memoria ya no es lo que hay en la base. */
export function olvidarAjustesCacheados(): void {
  cacheAjustes = null;
}

export async function leerAjustes(): Promise<AjustesSitio> {
  if (wordpress) return ajustesWP();
  if (cacheAjustes && cacheAjustes.caduca > Date.now()) return cacheAjustes.valor;

  try {
    await ensureAjustesSchema();
    const { rows } = await getPool().query<{ clave: string; valor: string }>(
      'select clave, valor from ajustes'
    );
    const guardados = new Map(rows.map((r) => [r.clave, r.valor]));

    const ajustes: AjustesSitio = {
      ...(Object.fromEntries(
        Object.entries(LIMITES_AJUSTES).map(([nombre, def]) => {
          const bruto = guardados.get(def.clave);
          return [nombre, bruto === undefined ? def.porDefecto : acotarAjuste(Number(bruto), def)];
        })
      ) as Record<AjusteNumerico, number>),
      ...(Object.fromEntries(
        Object.entries(TEXTOS_AJUSTES).map(([nombre, def]) => {
          const bruto = guardados.get(def.clave);
          // Si lo guardado ya no pasa la validación se ignora en vez de
          // propagarse: un valor malo en la base no debe romper la cabecera.
          return [nombre, (bruto !== undefined && def.validar(bruto)) || def.porDefecto];
        })
      ) as Record<AjusteTexto, string>),
    };

    cacheAjustes = { valor: ajustes, caduca: Date.now() + FRESCURA_MS };
    return ajustes;
  } catch (error) {
    /*
      Los ajustes son cosmética: si la base falla, la web se pinta con los
      valores por defecto en vez de romperse.

      El fallo NO se cachea: si la base ha tenido un tropiezo y ya se ha
      recuperado, dejar los valores de fábrica pegados medio minuto haría creer
      que sigue rota. Se vuelve a intentar en la siguiente lectura.
    */
    console.warn('[ajustes] No se pudieron leer, se usan los de defecto:', (error as Error).message);
    return AJUSTES_POR_DEFECTO;
  }
}

export async function guardarAjustes(parche: Partial<AjustesSitio>): Promise<AjustesSitio> {
  await ensureAjustesSchema();

  const guardar = async (clave: string, valor: string) => {
    await getPool().query(
      `insert into ajustes (clave, valor) values ($1, $2)
       on conflict (clave) do update set valor = excluded.valor, actualizado_en = now()`,
      [clave, valor]
    );
  };

  const numericos = Object.entries(LIMITES_AJUSTES) as [AjusteNumerico, DefinicionAjuste][];
  for (const [nombre, def] of numericos) {
    if (!(nombre in parche)) continue;
    await guardar(def.clave, String(acotarAjuste(Number(parche[nombre]), def)));
  }

  const textos = Object.entries(TEXTOS_AJUSTES) as [AjusteTexto, DefinicionTexto][];
  for (const [nombre, def] of textos) {
    if (!(nombre in parche)) continue;
    const limpio = def.validar(String(parche[nombre] ?? ''));
    // Un valor inválido se rechaza con un error visible en el panel; guardarlo
    // en silencio dejaría al usuario creyendo que ha cambiado algo.
    if (limpio === null) throw new Error(`El valor de «${nombre}» no es válido`);
    await guardar(def.clave, limpio);
  }

  /* Lo de memoria ya no es lo de la base: se tira antes de releer, o el panel
     contestaría con los valores de hace un momento y parecería que no guardó. */
  olvidarAjustesCacheados();
  return leerAjustes();
}
