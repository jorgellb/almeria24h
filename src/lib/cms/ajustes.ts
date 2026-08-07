import { getPool } from '../db';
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

export async function ensureAjustesSchema(): Promise<void> {
  await getPool().query(`
    create table if not exists ajustes (
      clave          text primary key,
      valor          text not null,
      actualizado_en timestamptz not null default now()
    )
  `);
}

export async function leerAjustes(): Promise<AjustesSitio> {
  try {
    await ensureAjustesSchema();
    const { rows } = await getPool().query<{ clave: string; valor: string }>(
      'select clave, valor from ajustes'
    );
    const guardados = new Map(rows.map((r) => [r.clave, r.valor]));

    return {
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
  } catch (error) {
    /*
      Los ajustes son cosmética: si la base falla, la web se pinta con los
      valores por defecto en vez de romperse.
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

  return leerAjustes();
}
