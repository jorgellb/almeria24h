import type { APIRoute } from 'astro';
import { episodiosPublicos } from '../../lib/cms/episodios';
import { hoyEnEspana, obtenerAgenda, vaciaPorFallo } from '../../lib/eventos';
import { resumenParaMenu, type ResumenMenu } from '../../lib/menuMovil';

export const prerender = false;

/**
 * El dato del día de dos casillas del menú del móvil: el próximo acto de la
 * agenda y el último informativo. (El tiempo ya lo tiene la cabecera.)
 *
 * Lo pide el menú al abrirse, no la página al cargar: casi nadie abre el menú y
 * no hay por qué pagarlo en cada visita. Las dos fuentes ya se guardan en
 * memoria del servidor (la agenda, un cuarto de hora), así que esto no llega ni
 * al gestor ni a la web de turismo en cada petición.
 *
 * La agenda se espera poco: con la memoria vacía, su fuente puede tardar varios
 * segundos, y un menú no puede quedarse esperando. Si no llega a tiempo se
 * contesta sin ella y con caché corta; la petición sigue por detrás y llena la
 * memoria para el siguiente.
 */
const ESPERA_AGENDA_MS = 2_500;

const aTiempo = <T>(promesa: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([promesa, new Promise<null>((listo) => setTimeout(() => listo(null), ms).unref?.())]);

export const GET: APIRoute = async () => {
  const [agenda, episodios] = await Promise.allSettled([aTiempo(obtenerAgenda(), ESPERA_AGENDA_MS), episodiosPublicos()]);
  // Vacía por un fallo de la fuente cuenta como que faltó: si no, se guardaba cinco minutos «sin agenda».
  const eventos = agenda.status === 'fulfilled' && agenda.value && !vaciaPorFallo(agenda.value) ? agenda.value.eventos : null;
  const emisiones = episodios.status === 'fulfilled' ? episodios.value : null;
  if (episodios.status === 'rejected') console.error('[menu-movil] Sin emisiones:', (episodios.reason as Error)?.message);

  const resumen: ResumenMenu = resumenParaMenu(eventos ?? [], emisiones ?? [], hoyEnEspana());
  const completo = eventos !== null && emisiones !== null;

  return new Response(JSON.stringify(resumen), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      /* Cinco minutos con todo; medio minuto si faltó algo, para no guardar el hueco. */
      'Cache-Control': completo
        ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=1800'
        : 'public, max-age=0, s-maxage=30',
    },
  });
};
