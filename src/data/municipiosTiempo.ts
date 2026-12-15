/**
 * Los municipios que se pueden elegir para el tiempo de la cabecera.
 *
 * Son los catorce del mapa del Levante (`levante.ts`), con su código INE, y
 * sólo esos: la predicción se pide para ellos y para ningún otro. Antes valía
 * cualquier código de cinco cifras, y el que venía de fábrica era Almería
 * capital, que no está en el mapa: la cabecera enseñaba entonces el primero de
 * la lista, Antas, sin que nada avisara. Una prueba comprueba que esta lista y
 * la del mapa son la misma.
 *
 * Va aparte, sin los trazados del mapa, porque la usan el panel y el gestor y
 * no tienen por qué cargar los kilómetros de lindes municipales.
 *
 * El gestor (wordpress/almanzora-astro/inc/portal.php) lleva la misma lista.
 */
export const MUNICIPIOS_TIEMPO: Array<{ codigo: string; nombre: string }> = [
  { codigo: '04016', nombre: 'Antas' },
  { codigo: '04022', nombre: 'Bédar' },
  { codigo: '04032', nombre: 'Carboneras' },
  { codigo: '04035', nombre: 'Cuevas del Almanzora' },
  { codigo: '04049', nombre: 'Garrucha' },
  { codigo: '04053', nombre: 'Huércal-Overa' },
  { codigo: '04048', nombre: 'Los Gallardos' },
  { codigo: '04059', nombre: 'Lubrín' },
  { codigo: '04064', nombre: 'Mojácar' },
  { codigo: '04075', nombre: 'Pulpí' },
  { codigo: '04086', nombre: 'Sorbas' },
  { codigo: '04089', nombre: 'Taberno' },
  { codigo: '04093', nombre: 'Turre' },
  { codigo: '04100', nombre: 'Vera' },
];

/** Vera: el que tiene puesto el gestor desde la migración. */
export const MUNICIPIO_TIEMPO_POR_DEFECTO = '04100';

/** El código si es uno de los catorce; null si no. */
export function validarMunicipioTiempo(valor: string): string | null {
  const codigo = String(valor ?? '').trim();
  return MUNICIPIOS_TIEMPO.some((m) => m.codigo === codigo) ? codigo : null;
}
