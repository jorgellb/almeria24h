/**
 * Tipos y límites de los ajustes del sitio.
 *
 * Va aparte del acceso a datos a propósito: el panel es una isla de React que
 * corre en el navegador, y si importara el módulo con las consultas arrastraría
 * `pg` al paquete del cliente. `pg` es un cliente de Node, no compila para el
 * navegador, y el resultado era que el panel entero no llegaba a montarse:
 * la isla aparecía vacía sin ningún error visible en pantalla.
 *
 * Regla: lo que toque la base de datos nunca debe ser alcanzable desde un
 * componente de cliente, ni siquiera para leer una constante.
 */

export interface AjustesSitio {
  /** Alto del logo en la cabecera, en píxeles (escritorio). */
  logoAltoEscritorio: number;
  /** Alto del logo en móvil. */
  logoAltoMovil: number;
  /** Alto del logo en el pie. */
  logoAltoPie: number;
}

export interface DefinicionAjuste {
  clave: string;
  porDefecto: number;
  minimo: number;
  maximo: number;
}

export const LIMITES_AJUSTES: Record<keyof AjustesSitio, DefinicionAjuste> = {
  logoAltoEscritorio: { clave: 'logo_alto_escritorio', porDefecto: 62, minimo: 28, maximo: 140 },
  logoAltoMovil: { clave: 'logo_alto_movil', porDefecto: 46, minimo: 24, maximo: 90 },
  logoAltoPie: { clave: 'logo_alto_pie', porDefecto: 52, minimo: 24, maximo: 120 },
};

export const AJUSTES_POR_DEFECTO: AjustesSitio = Object.fromEntries(
  Object.entries(LIMITES_AJUSTES).map(([nombre, def]) => [nombre, def.porDefecto])
) as AjustesSitio;

/** Acota un valor dentro de los límites de su ajuste. */
export function acotarAjuste(valor: number, def: DefinicionAjuste): number {
  if (!Number.isFinite(valor)) return def.porDefecto;
  return Math.min(def.maximo, Math.max(def.minimo, Math.round(valor)));
}
