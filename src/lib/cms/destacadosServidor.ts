import { listarCategorias } from './categorias';
import { listarEntradas } from './entradas';
import { rutaDeEntrada } from './aArticulo';
import { ensureCmsSchema } from './schema';
import { BLOQUES_DESTACADOS, type ContenidoDestacados, type PiezaDestacada } from '../destacados';
import { cuadernillosWP, enlacePropio } from '../wordpress/cuadernillos';
import { esLaCasa } from '../opinion';
import { puebloDe } from '../pueblosLevante';

/**
 * Contenido de los bloques destacados de la portada.
 *
 * Módulo de SERVIDOR: arrastra `pg` a través de las consultas. Los tipos y la
 * configuración viven en lib/destacados.ts, que sí es seguro para el navegador.
 *
 * La portada de Astro lo consulta en el servidor con la caché del gestor.
 */

/** Piezas que se cargan por bloque. De sobra para cualquiera de los diseños. */
const POR_BLOQUE = 8;

/** Cuadernillos en portada: dos filas de cinco. El resto, en «Ver todo». */
const CUADERNILLOS_EN_PORTADA = 10;

async function piezasDeCuadernillos(): Promise<PiezaDestacada[]> {
  try {
    const cuadernillos = await cuadernillosWP();
    return cuadernillos.slice(0, CUADERNILLOS_EN_PORTADA).map((c) => ({
      id: `cuadernillo-${c.id}`,
      href: enlacePropio(c.url),
      titulo: c.titulo,
      imagen: c.portada,
      etiqueta: c.tipo || null,
      nuevaPestana: c.nuevaPestana,
    }));
  } catch (error) {
    // Sin cuadernillos la banda sale como rótulo; las demás, igual.
    console.warn('[destacados] No se pudieron leer los cuadernillos:', (error as Error).message);
    return [];
  }
}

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
    const slugPorId = new Map(categorias.map((c) => [c.id, c.slug]));

    const resultados = await Promise.all(
      BLOQUES_DESTACADOS.map(async (bloque) => {
        if (bloque.origen === 'cuadernillos') return [bloque.slug, await piezasDeCuadernillos()] as const;
        const categoriaId = idPorSlug.get(bloque.slug);
        if (categoriaId === undefined) return [bloque.slug, []] as const;

        const entradas = await listarEntradas({
          soloPublicadas: true,
          categoriaId,
          sinCuerpo: true,
          limite: POR_BLOQUE,
        });

        const piezas: PiezaDestacada[] = entradas.map((e) => ({
          id: `entrada-${e.id}`,
          href: rutaDeEntrada(e.slug),
          titulo: e.titulo,
          entradilla: e.entradilla,
          imagen: e.imagenUrl,
          /*
            «Editor Actualidad Almanzora» es la cuenta del periódico, no una
            firma: sobre cada entrevista salía en mayúsculas sin decir nada.
          */
          autor: esLaCasa(e.autor) ? null : e.autor,
          fecha: e.publicadaEn,
          orden: e.orden,
          pueblo: puebloDe(
            e.titulo,
            (e.categorias ?? []).map((id) => slugPorId.get(id)).filter((s): s is string => Boolean(s))
          ),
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
