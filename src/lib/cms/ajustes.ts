import { getPool } from '../db';
import {
  AJUSTES_POR_DEFECTO,
  LIMITES_AJUSTES,
  acotarAjuste,
  type AjustesSitio,
  type DefinicionAjuste,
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

    return Object.fromEntries(
      Object.entries(LIMITES_AJUSTES).map(([nombre, def]) => {
        const bruto = guardados.get(def.clave);
        return [nombre, bruto === undefined ? def.porDefecto : acotarAjuste(Number(bruto), def)];
      })
    ) as AjustesSitio;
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

  const entradas = Object.entries(LIMITES_AJUSTES) as [keyof AjustesSitio, DefinicionAjuste][];

  for (const [nombre, def] of entradas) {
    if (!(nombre in parche)) continue;
    const valor = acotarAjuste(Number(parche[nombre]), def);

    await getPool().query(
      `insert into ajustes (clave, valor) values ($1, $2)
       on conflict (clave) do update set valor = excluded.valor, actualizado_en = now()`,
      [def.clave, String(valor)]
    );
  }

  return leerAjustes();
}
