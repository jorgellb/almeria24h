import { createHash, randomBytes } from 'node:crypto';
import { getPool } from '../db';
import { ensureStatsSchema, limpiarAntiguas } from './schema';
import { leerAgente, leerProcedencia } from './agente';
import { origenDe } from '../limitador';

/**
 * Registro de visitas.
 *
 * La IP no se guarda en ningún sitio: entra, se usa para deducir el país y
 * para calcular el hash del visitante, y se descarta. El hash lleva una sal
 * distinta cada día, así que el mismo navegador da un identificador diferente
 * mañana: se pueden contar visitantes únicos del día sin poder reconstruir el
 * recorrido de nadie a lo largo del tiempo.
 */

/** Sal del día, cacheada en el proceso para no consultarla en cada visita. */
let salCache: { fecha: string; sal: string } | null = null;

async function salDelDia(): Promise<string> {
  const hoy = new Date().toISOString().slice(0, 10);
  if (salCache?.fecha === hoy) return salCache.sal;

  const pool = getPool();
  /*
    `do nothing` y luego lectura: si dos peticiones simultáneas crean la sal a
    la vez, gana una y las dos acaban usando la misma. Sin esto, cada instancia
    podría escribir la suya y el mismo visitante contaría dos veces.
  */
  await pool.query(
    `insert into estadisticas_sal (fecha, sal) values (current_date, $1)
     on conflict (fecha) do nothing`,
    [randomBytes(32).toString('hex')]
  );

  const { rows } = await pool.query<{ sal: string }>(
    'select sal from estadisticas_sal where fecha = current_date'
  );

  const sal = rows[0]?.sal ?? '';
  salCache = { fecha: hoy, sal };
  return sal;
}

function hashVisitante(sal: string, ip: string, ua: string): string {
  return createHash('sha256').update(`${sal}|${ip}|${ua}`).digest('hex').slice(0, 32);
}

/*
  Cabeceras de geolocalización del borde.

  Las ponía Vercel. En un servidor propio detrás de Coolify no las pone nadie,
  así que país, región y ciudad salen vacíos y el desglose por procedencia del
  panel se queda en blanco. No se inventa una alternativa aquí: hace falta un
  proxy que resuelva la IP, y eso es una decisión de infraestructura.
*/
function geoDe(cabeceras: Headers) {
  const decodificar = (valor: string | null) => {
    if (!valor) return null;
    try {
      return decodeURIComponent(valor);
    } catch {
      return valor;
    }
  };

  return {
    pais: cabeceras.get('x-vercel-ip-country'),
    region: decodificar(cabeceras.get('x-vercel-ip-country-region')),
    ciudad: decodificar(cabeceras.get('x-vercel-ip-city')),
  };
}

export interface DatosVista {
  sesion: string;
  ruta: string;
  titulo?: string;
  /** Slug de la sección, que la página declara en una meta. */
  seccion?: string;
  referente?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  idioma?: string;
  ancho?: number;
}

/** Recorta y sanea un texto que va a la base. */
const limpiar = (valor: unknown, largo: number): string | null => {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  return texto ? texto.slice(0, largo) : null;
};

export async function registrarVista(
  datos: DatosVista,
  cabeceras: Headers,
  propioHost: string
): Promise<void> {
  const ua = cabeceras.get('user-agent');
  const agente = leerAgente(ua);

  // Un rastreador no es una visita. Contarlo inflaría todas las cifras.
  if (agente.esBot) return;

  await ensureStatsSchema();

  const sal = await salDelDia();
  /*
    La IP la resuelve `origenDe`, el mismo ayudante que el limitador. Aquí había
    una copia que leía la PRIMERA de la cadena `x-forwarded-for`, y esa la
    escribe el visitante: cambiándola en cada visita se contaba como una persona
    distinta cada vez, o sea que las cifras de únicos se podían inflar a mano.
  */
  const visitante = hashVisitante(sal, origenDe(cabeceras), ua ?? '');
  const geo = geoDe(cabeceras);
  const procedencia = leerProcedencia(datos.referente, datos.utmSource, propioHost);

  const ruta = limpiar(datos.ruta, 300) ?? '/';
  const pool = getPool();

  /*
    La sesión se crea en la primera página y a partir de ahí sólo suma. Los
    datos de procedencia se congelan en el `insert`: si se actualizaran, la
    segunda página de la visita —cuyo referente es el propio sitio— borraría
    el origen real y todo el mundo parecería tráfico directo.
  */
  await pool.query(
    `insert into estadisticas_sesiones
       (id, visitante, paginas, referente, referente_tipo, utm_source, utm_medium,
        utm_campaign, pais, region, ciudad, navegador, sistema, dispositivo, idioma, ancho)
     values ($1,$2,1,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     on conflict (id) do update
       set paginas = estadisticas_sesiones.paginas + 1,
           ultima_actividad = now()`,
    [
      limpiar(datos.sesion, 40) ?? '',
      visitante,
      procedencia.referente,
      procedencia.tipo,
      limpiar(datos.utmSource, 80),
      limpiar(datos.utmMedium, 80),
      limpiar(datos.utmCampaign, 80),
      geo.pais,
      geo.region,
      geo.ciudad,
      agente.navegador,
      agente.sistema,
      agente.dispositivo,
      limpiar(datos.idioma, 12),
      Number.isFinite(datos.ancho) ? Math.min(9999, Math.max(0, Number(datos.ancho))) : null,
    ]
  );

  await pool.query(
    `insert into estadisticas_visitas (sesion_id, visitante, ruta, titulo, seccion)
     values ($1, $2, $3, $4, $5)`,
    [
      limpiar(datos.sesion, 40) ?? '',
      visitante,
      ruta,
      limpiar(datos.titulo, 300),
      limpiar(datos.seccion, 60),
    ]
  );

  /*
    Limpieza esporádica. Hacerla en cada visita añadiría dos borrados a cada
    petición para no encontrar nada el 99% de las veces.
  */
  if (Math.random() < 0.005) {
    limpiarAntiguas().catch(() => {});
  }
}

/**
 * Tiempo que ha estado abierta una página.
 *
 * Llega al abandonarla, así que puede perderse si el navegador se cierra de
 * golpe. Por eso la duración de sesión se calcula al consultar tomando el
 * mayor entre lo medido y el hueco entre la primera y la última página: lo
 * medido es más exacto, y el hueco cubre las salidas que no avisaron.
 */
export async function registrarSalida(
  sesion: string,
  ruta: string,
  segundos: number,
  profundidad = 0
): Promise<void> {
  if (!Number.isFinite(segundos) || segundos <= 0) return;

  // Media hora es el corte habitual de sesión; más que eso es una pestaña
  // olvidada abierta, no alguien leyendo.
  const acotados = Math.min(1800, Math.round(segundos));

  await ensureStatsSchema();
  const pool = getPool();

  const hastaDonde = Math.min(100, Math.max(0, Math.round(Number(profundidad) || 0)));

  await pool.query(
    `update estadisticas_visitas
        set segundos = greatest(segundos, $3),
            profundidad = greatest(profundidad, $4)
      where id = (
        select id from estadisticas_visitas
         where sesion_id = $1 and ruta = $2
         order by creada_en desc
         limit 1
      )`,
    [sesion.slice(0, 40), ruta.slice(0, 300), acotados, hastaDonde]
  );

  await pool.query(
    `update estadisticas_sesiones
        set segundos = segundos + $2, ultima_actividad = now()
      where id = $1`,
    [sesion.slice(0, 40), acotados]
  );
}

export interface SucesoAnuncio {
  slot: string;
  anunciante?: string;
  impresiones?: number;
  clics?: number;
}

/**
 * Impresiones y clics de publicidad, agregados por día y hueco.
 *
 * Llegan en lote y no de uno en uno: con varios anuncios visibles a la vez,
 * una petición por impresión convertiría cada lectura en media docena de
 * llamadas. El navegador los junta y los manda al salir de la página.
 */
export async function registrarAnuncios(sucesos: SucesoAnuncio[]): Promise<void> {
  if (!Array.isArray(sucesos) || sucesos.length === 0) return;

  await ensureStatsSchema();
  const pool = getPool();

  // Tope por lote: un cliente manipulado no puede inflar las cifras a placer.
  for (const suceso of sucesos.slice(0, 40)) {
    const slot = limpiar(suceso.slot, 40);
    if (!slot) continue;

    const impresiones = Math.min(20, Math.max(0, Math.round(Number(suceso.impresiones) || 0)));
    const clics = Math.min(20, Math.max(0, Math.round(Number(suceso.clics) || 0)));
    if (impresiones === 0 && clics === 0) continue;

    await pool.query(
      `insert into estadisticas_anuncios (fecha, slot_id, anunciante, impresiones, clics)
       values (current_date, $1, $2, $3, $4)
       on conflict (fecha, slot_id) do update
         set impresiones = estadisticas_anuncios.impresiones + excluded.impresiones,
             clics       = estadisticas_anuncios.clics + excluded.clics,
             -- El anunciante se refresca: si cambia la campaña a mitad de día,
             -- manda el último que se sirvió, no el que abrió la jornada.
             anunciante  = coalesce(excluded.anunciante, estadisticas_anuncios.anunciante)`,
      [slot, limpiar(suceso.anunciante, 120), impresiones, clics]
    );
  }
}
