import { isFilled } from '../data/ads';
import { readSlots } from './db';

/**
 * Cuántas unidades centrales hay cargadas, contadas en el SERVIDOR.
 *
 * Las páginas `.astro` no pueden usar `useUnidadesCentrales`, que es un gancho
 * de React, pero sí necesitan el número para repartir los anuncios por el
 * listado: `calcularPosiciones` se topa en las campañas que existen, y sin ese
 * dato habría que inventárselo. Poniendo un número fijo, una sola campaña
 * saldría repetida ocho veces por página.
 *
 * DEBE CONTAR IGUAL QUE `useUnidadesCentrales` EN AdCentral.tsx: cada hueco
 * central lleno es una unidad, sea ancho o pequeño. Si las dos cuentas se
 * separan, el servidor repartiría posiciones que el navegador no sabría
 * llenar, o al revés.
 *
 * `readSlots` guarda el resultado un rato, así que esto no golpea la base en
 * cada visita.
 */
export async function contarUnidadesCentrales(): Promise<number> {
  try {
    const slots = await readSlots();
    return slots.filter((s) => s.id.startsWith('centro') && isFilled(s)).length;
  } catch {
    /* Que falle la publicidad no puede tirar una página: sin campañas no se
       coloca ninguna y el listado baja limpio. */
    return 0;
  }
}
