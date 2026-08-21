/**
 * Tipos de licencia, en un fichero que el navegador puede importar.
 *
 * Va aparte de `cms/medios.ts` por la misma regla que `ajustesTipos.ts`: ese
 * módulo arrastra `pg`, que es un cliente de Node y no compila para el
 * navegador. Importarlo desde el panel —aunque fuera sólo para leer esta
 * constante— dejaba la isla de React sin montarse y sin ningún error visible.
 */
export const LICENCIAS: Record<string, { etiqueta: string; caduca: boolean }> = {
  propia: { etiqueta: 'Propia del diario', caduca: false },
  agencia: { etiqueta: 'Agencia (EFE, Reuters…)', caduca: true },
  cedida: { etiqueta: 'Cedida', caduca: true },
  libre: { etiqueta: 'Libre / dominio público', caduca: false },
};
