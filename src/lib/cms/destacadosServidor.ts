import { listarCategorias } from './categorias';
import { listarEntradas } from './entradas';
import { ensureCmsSchema } from './schema';
import { BLOQUES_DESTACADOS, type ContenidoDestacados, type PiezaDestacada } from '../destacados';

/**
 * Contenido de los bloques destacados de la portada.
 *
 * Módulo de SERVIDOR: arrastra `pg` a través de las consultas. Los tipos y la
 * configuración viven en lib/destacados.ts, que sí es seguro para el navegador.
 *
 * Se lee en el build, como el resto de la portada. Una entrada nueva aparece
 * en su bloque en el siguiente despliegue, que es lo que ya dispara el panel al
 * publicar.
 */

/** Piezas que se cargan por bloque. De sobra para cualquiera de los diseños. */
const POR_BLOQUE = 8;

export async function contenidoDestacados(): Promise<ContenidoDestacados> {
  const vacio: ContenidoDestacados = Object.fromEntries(
    BLOQUES_DESTACADOS.map((b) => [b.slug, []])
  );

  try {
    await ensureCmsSchema();

    // Una sola consulta de categorías: hacer una por bloque sería ir cuatro
    // veces a la base para resolver cuatro identificadores.
    const categorias = await listarCategorias(false);
    const idPorSlug = new Map(categorias.map((c) => [c.slug, c.id]));

    const resultados = await Promise.all(
      BLOQUES_DESTACADOS.map(async (bloque) => {
        const categoriaId = idPorSlug.get(bloque.slug);
        if (categoriaId === undefined) return [bloque.slug, []] as const;

        const entradas = await listarEntradas({
          soloPublicadas: true,
          categoriaId,
          limite: POR_BLOQUE,
        });

        const piezas: PiezaDestacada[] = entradas.map((e) => ({
          id: `entrada-${e.id}`,
          href: `/entrada/${e.slug}`,
          titulo: e.titulo,
          entradilla: e.entradilla,
          imagen: e.imagenUrl,
          autor: e.autor,
          fecha: e.publicadaEn,
        }));

        return [bloque.slug, piezas] as const;
      })
    );

    return { ...vacio, ...Object.fromEntries(resultados) };
  } catch (error) {
    /*
      Que la base falle no puede tumbar el build: la portada sale sin estos
      bloques y las noticias ingeridas se publican igual.
    */
    console.warn(
      '[destacados] No se pudieron leer las entradas destacadas:',
      (error as Error).message
    );
    return vacio;
  }
}
