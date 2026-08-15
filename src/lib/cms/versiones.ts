import { getPool } from '../db';
import type { Entrada } from './types';

/**
 * Historial de cambios de una entrada.
 *
 * No había ninguno: si alguien pisaba un titular o borraba un párrafo, no había
 * vuelta atrás sobre mil quinientos artículos.
 *
 * Se guarda el estado ANTERIOR al cambio, no el nuevo. Es lo que hace falta
 * para volver: cuando alguien dice «lo he estropeado», lo que quiere es lo que
 * había antes, y eso es justo lo que se está a punto de perder al escribir
 * encima. El estado nuevo ya vive en la propia entrada.
 *
 * Se conservan las VEINTE últimas por entrada. Sin tope, un artículo que se
 * toque a diario acumularía copias de su cuerpo para siempre; con veinte se
 * cubre de sobra el «deshacer lo de esta semana», que es para lo que se usa.
 */

export const VERSIONES_QUE_SE_GUARDAN = 20;

export interface Version {
  id: number;
  entradaId: number;
  titulo: string;
  estado: string;
  guardadoPor: string;
  creadaEn: string;
}

export interface VersionCompleta extends Version {
  entradilla: string | null;
  cuerpoHtml: string | null;
  imagenUrl: string | null;
  imagenPie: string | null;
  imagenAlt: string | null;
  autor: string | null;
  publicadaEn: string | null;
}

interface Fila {
  id: number;
  entrada_id: number;
  titulo: string;
  entradilla: string | null;
  cuerpo_html: string | null;
  imagen_url: string | null;
  imagen_pie: string | null;
  imagen_alt: string | null;
  autor: string | null;
  estado: string;
  publicada_en: Date | null;
  guardado_por: string;
  creada_en: Date;
}

const aVersion = (f: Fila): VersionCompleta => ({
  id: f.id,
  entradaId: f.entrada_id,
  titulo: f.titulo,
  entradilla: f.entradilla,
  cuerpoHtml: f.cuerpo_html,
  imagenUrl: f.imagen_url,
  imagenPie: f.imagen_pie,
  imagenAlt: f.imagen_alt,
  autor: f.autor,
  estado: f.estado,
  publicadaEn: f.publicada_en ? f.publicada_en.toISOString() : null,
  guardadoPor: f.guardado_por,
  creadaEn: f.creada_en.toISOString(),
});

export async function ensureVersionesSchema(): Promise<void> {
  await getPool().query(`
    create table if not exists entrada_versiones (
      id           serial primary key,
      entrada_id   integer not null references entradas(id) on delete cascade,
      titulo       text not null,
      entradilla   text,
      cuerpo_html  text,
      imagen_url   text,
      imagen_pie   text,
      imagen_alt   text,
      autor        text,
      estado       text not null,
      publicada_en timestamptz,
      guardado_por text not null default 'desconocido',
      creada_en    timestamptz not null default now()
    )
  `);
  /* Se consulta siempre por entrada y por fecha; sin índice, cada apertura del
     historial recorrería la tabla entera. */
  await getPool().query(
    `create index if not exists entrada_versiones_entrada_fecha
       on entrada_versiones (entrada_id, creada_en desc)`
  );
}

/**
 * Guarda cómo estaba una entrada ANTES de escribir encima.
 *
 * Nunca hace fallar el guardado: si el historial no se puede escribir se anota
 * y se sigue. Perder una copia de seguridad es un fastidio; impedir que la
 * redacción publique porque el historial falla sería mucho peor.
 */
export async function guardarVersion(previa: Entrada, quien: string): Promise<void> {
  try {
    await ensureVersionesSchema();
    await getPool().query(
      `insert into entrada_versiones
         (entrada_id, titulo, entradilla, cuerpo_html, imagen_url, imagen_pie,
          imagen_alt, autor, estado, publicada_en, guardado_por)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        previa.id,
        previa.titulo,
        previa.entradilla ?? null,
        previa.cuerpoHtml ?? null,
        previa.imagenUrl ?? null,
        previa.imagenPie ?? null,
        previa.imagenAlt ?? null,
        previa.autor ?? null,
        previa.estado,
        previa.publicadaEn ?? null,
        quien,
      ]
    );

    /* Fuera las que pasen del tope, empezando por las más viejas. */
    await getPool().query(
      `delete from entrada_versiones
        where entrada_id = $1
          and id not in (
            select id from entrada_versiones
             where entrada_id = $1
             order by creada_en desc
             limit $2
          )`,
      [previa.id, VERSIONES_QUE_SE_GUARDAN]
    );
  } catch (error) {
    console.error('[versiones] No se pudo guardar la copia:', (error as Error).message);
  }
}

/** El historial de una entrada, sin los cuerpos: la lista sólo pinta fechas. */
export async function listarVersiones(entradaId: number): Promise<Version[]> {
  await ensureVersionesSchema();
  const { rows } = await getPool().query<Fila>(
    `select id, entrada_id, titulo, estado, guardado_por, creada_en
       from entrada_versiones where entrada_id = $1 order by creada_en desc`,
    [entradaId]
  );
  return rows.map((f) => ({
    id: f.id,
    entradaId: f.entrada_id,
    titulo: f.titulo,
    estado: f.estado,
    guardadoPor: f.guardado_por,
    creadaEn: f.creada_en.toISOString(),
  }));
}

/** Una versión entera, para poder devolverla al editor. */
export async function obtenerVersion(id: number): Promise<VersionCompleta | null> {
  await ensureVersionesSchema();
  const { rows } = await getPool().query<Fila>(
    'select * from entrada_versiones where id = $1',
    [id]
  );
  return rows[0] ? aVersion(rows[0]) : null;
}
