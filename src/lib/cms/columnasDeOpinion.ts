import { listarEntradas } from './entradas';
import { armarTribuna, type DatosColumna } from '../tribuna';

/**
 * Quién firma cada columna de la sección de Opinión (solo servidor).
 *
 * La firma va escrita DENTRO de la columna, así que hace falta el texto: el
 * listado normal de la sección va sin cuerpo y por eso enseñaba el usuario de
 * WordPress («Redacción» en 15 de 43). Aquí se piden con el texto, se leen
 * (lib/tribuna.ts) y a la página solo le llega lo leído, por slug: firma,
 * título limpio, quién es, retrato y entradilla. El texto no sale del servidor.
 *
 * Si el gestor falla, la sección se pinta como antes, con lo que traiga.
 */
export async function datosDeColumnas(categoriaId: number): Promise<Record<string, DatosColumna>> {
  try {
    const entradas = await listarEntradas({ soloPublicadas: true, categoriaId, limite: 400 });
    const datos = armarTribuna(
      entradas.map((e) => ({
        slug: e.slug,
        titulo: e.titulo,
        autor: e.autor ?? null,
        cuerpoHtml: e.cuerpoHtml ?? '',
        entradilla: e.entradilla ?? null,
        imagenUrl: e.imagenUrl ?? null,
        imagenAncho: e.imagenAncho ?? null,
        imagenAlto: e.imagenAlto ?? null,
        publicadaEn: e.publicadaEn ?? null,
      }))
    );
    return Object.fromEntries(datos);
  } catch (error) {
    console.warn('[opinion] No se pudieron leer las firmas de las columnas:', (error as Error).message);
    return {};
  }
}
