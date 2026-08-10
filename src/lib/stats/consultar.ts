import { getPool } from '../db';
import { ensureStatsSchema } from './schema';

/**
 * Consultas del panel de estadísticas.
 *
 * Todo se resuelve en una tanda de consultas en paralelo sobre el mismo rango.
 * Se prefiere pedirle el recuento a Postgres que traerse las filas y agrupar en
 * JavaScript: con unas decenas de miles de visitas, traerlas enteras para
 * contarlas sería mover megabytes para devolver diez números.
 */

export interface Reparto {
  etiqueta: string;
  valor: number;
}

export interface PuntoSerie {
  fecha: string;
  visitas: number;
  visitantes: number;
  sesiones: number;
}

export interface PaginaVista {
  ruta: string;
  titulo: string | null;
  visitas: number;
  segundosMedia: number;
  /** Hasta dónde bajó el lector de media, en porcentaje. */
  profundidadMedia: number;
}

/** Rendimiento de un hueco publicitario o de un anunciante. */
export interface Anuncio {
  clave: string;
  anunciante: string | null;
  impresiones: number;
  clics: number;
  /** Porcentaje de clics sobre impresiones, con dos decimales. */
  ctr: number;
}

export interface Campana {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  sesiones: number;
}

export interface Estadisticas {
  dias: number;
  resumen: {
    visitas: number;
    visitantes: number;
    sesiones: number;
    duracionMedia: number;
    paginasPorSesion: number;
    rebote: number;
  };
  /** El mismo periodo inmediatamente anterior, para comparar. */
  anterior: { visitas: number; visitantes: number; sesiones: number };
  serie: PuntoSerie[];
  paginas: PaginaVista[];
  procedencias: Reparto[];
  referentes: Reparto[];
  paises: Reparto[];
  ciudades: Reparto[];
  navegadores: Reparto[];
  sistemas: Reparto[];
  dispositivos: Reparto[];
  idiomas: Reparto[];
  horas: Reparto[];
  campanas: Campana[];
  /** Reparto de páginas vistas por sección del diario. */
  secciones: Reparto[];
  /** Publicidad: por hueco y agrupada por anunciante. */
  anunciosPorHueco: Anuncio[];
  anunciosPorAnunciante: Anuncio[];
  /** Totales de publicidad en el periodo. */
  publicidad: { impresiones: number; clics: number; ctr: number };
  /** Media de cuánto se baja en las fichas de noticia. */
  lecturaMedia: number;
}

const num = (valor: unknown): number => {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Duración de una sesión.
 *
 * Se toma el mayor entre el tiempo medido al abandonar cada página y el hueco
 * entre la primera y la última: lo medido es más exacto, pero se pierde cuando
 * el navegador se cierra de golpe y no llega el aviso de salida.
 *
 * Ese hueco va acotado a media hora. Es reloj de pared, no lectura: una
 * pestaña olvidada abierta toda la tarde metía horas en la media y la dejaba
 * en 92 minutos por visita, una cifra que no se sostiene y que encima es de
 * las que se le enseñan a un anunciante. Media hora es el mismo corte que ya
 * aplica el registro a cada página.
 */
const DURACION = `greatest(
  s.segundos,
  least(1800, extract(epoch from (s.ultima_actividad - s.inicio)))
)`;

export async function obtenerEstadisticas(dias: number): Promise<Estadisticas> {
  await ensureStatsSchema();
  const pool = getPool();

  const rango = 'now() - make_interval(days => $1::int)';
  const rangoAnterior = `now() - make_interval(days => $1::int * 2) and s.inicio < now() - make_interval(days => $1::int)`;

  const reparto = (columna: string, tabla = 'estadisticas_sesiones s', limite = 12) => `
    select coalesce(nullif(${columna}, ''), 'Sin dato') as etiqueta, count(*)::int as valor
      from ${tabla}
     where s.inicio >= ${rango}
     group by 1
     order by valor desc
     limit ${limite}
  `;

  const [
    resumen,
    anterior,
    serie,
    paginas,
    procedencias,
    referentes,
    paises,
    ciudades,
    navegadores,
    sistemas,
    dispositivos,
    idiomas,
    horas,
    campanas,
    secciones,
    anunciosPorHueco,
    lectura,
  ] = await Promise.all([
    pool.query(
      `select
         (select count(*)::int from estadisticas_visitas where creada_en >= ${rango}) as visitas,
         (select count(distinct visitante)::int from estadisticas_visitas where creada_en >= ${rango}) as visitantes,
         count(*)::int                                as sesiones,
         coalesce(avg(${DURACION}), 0)                as duracion_media,
         coalesce(avg(s.paginas), 0)                  as paginas_por_sesion,
         coalesce(avg(case when s.paginas <= 1 then 1.0 else 0.0 end), 0) as rebote
       from estadisticas_sesiones s
      where s.inicio >= ${rango}`,
      [dias]
    ),

    pool.query(
      `select
         (select count(*)::int from estadisticas_visitas
           where creada_en >= now() - make_interval(days => $1::int * 2)
             and creada_en <  now() - make_interval(days => $1::int)) as visitas,
         (select count(distinct visitante)::int from estadisticas_visitas
           where creada_en >= now() - make_interval(days => $1::int * 2)
             and creada_en <  now() - make_interval(days => $1::int)) as visitantes,
         count(*)::int as sesiones
       from estadisticas_sesiones s
      where s.inicio >= ${rangoAnterior}`,
      [dias]
    ),

    /*
      La serie se genera con `generate_series` y no con los datos: si un día no
      hubo visitas, sin esto ese día no saldría en la consulta y la gráfica
      uniría el anterior con el siguiente disimulando el hueco.
    */
    pool.query(
      `with dias as (
         select generate_series(
           (now() - make_interval(days => $1::int - 1))::date,
           now()::date,
           '1 day'
         )::date as fecha
       )
       select to_char(d.fecha, 'YYYY-MM-DD') as fecha,
              coalesce(v.visitas, 0)::int    as visitas,
              coalesce(v.visitantes, 0)::int as visitantes,
              coalesce(s.sesiones, 0)::int   as sesiones
         from dias d
         left join (
           select creada_en::date as fecha,
                  count(*)                 as visitas,
                  count(distinct visitante) as visitantes
             from estadisticas_visitas
            where creada_en >= now() - make_interval(days => $1::int)
            group by 1
         ) v on v.fecha = d.fecha
         left join (
           select inicio::date as fecha, count(*) as sesiones
             from estadisticas_sesiones
            where inicio >= now() - make_interval(days => $1::int)
            group by 1
         ) s on s.fecha = d.fecha
        order by d.fecha`,
      [dias]
    ),

    pool.query(
      `select ruta,
              (array_agg(titulo order by creada_en desc))[1] as titulo,
              count(*)::int as visitas,
              coalesce(avg(nullif(segundos, 0)), 0) as segundos_media,
              coalesce(avg(nullif(profundidad, 0)), 0) as profundidad_media
         from estadisticas_visitas
        where creada_en >= ${rango}
        group by ruta
        order by visitas desc
        limit 25`,
      [dias]
    ),

    pool.query(reparto('s.referente_tipo', 'estadisticas_sesiones s', 8), [dias]),
    pool.query(reparto('s.referente', 'estadisticas_sesiones s', 15), [dias]),
    pool.query(reparto('s.pais', 'estadisticas_sesiones s', 15), [dias]),
    pool.query(reparto('s.ciudad', 'estadisticas_sesiones s', 15), [dias]),
    pool.query(reparto('s.navegador', 'estadisticas_sesiones s', 10), [dias]),
    pool.query(reparto('s.sistema', 'estadisticas_sesiones s', 10), [dias]),
    pool.query(reparto('s.dispositivo', 'estadisticas_sesiones s', 5), [dias]),
    pool.query(reparto('s.idioma', 'estadisticas_sesiones s', 8), [dias]),

    pool.query(
      `select extract(hour from creada_en)::int as hora, count(*)::int as visitas
         from estadisticas_visitas
        where creada_en >= ${rango}
        group by 1
        order by 1`,
      [dias]
    ),

    pool.query(
      `select utm_source as source, utm_medium as medium, utm_campaign as campaign,
              count(*)::int as sesiones
         from estadisticas_sesiones s
        where s.inicio >= ${rango} and utm_source is not null
        group by 1,2,3
        order by sesiones desc
        limit 15`,
      [dias]
    ),

    pool.query(
      /*
        Sólo páginas que pertenecen a una sección. La portada, los legales y
        el contacto no la tienen, y juntas sumaban el 90% del bloque: una
        lista de «secciones más leídas» encabezada por algo que no es una
        sección no ordena nada, sólo tapa el reparto real entre Sucesos,
        Mancomunidad y las demás.
      */
      `select seccion as etiqueta, count(*)::int as valor
         from estadisticas_visitas
        where creada_en >= ${rango}
          and seccion is not null and seccion <> ''
        group by 1
        order by valor desc
        limit 20`,
      [dias]
    ),

    pool.query(
      `select slot_id, anunciante,
              sum(impresiones)::int as impresiones,
              sum(clics)::int       as clics
         from estadisticas_anuncios
        where fecha >= (now() - make_interval(days => $1::int))::date
        group by slot_id, anunciante
        order by impresiones desc`,
      [dias]
    ),

    /*
      Sólo sobre las fichas de noticia: en la portada, «hasta dónde bajó» mide
      cuánto se hojea el escaparate, no si se lee un texto, y mezclarlo
      falsearía la cifra que de verdad interesa a la redacción.
    */
    pool.query(
      `select coalesce(avg(nullif(profundidad, 0)), 0) as media
         from estadisticas_visitas
        where creada_en >= ${rango}
          and (ruta like '/noticia/%' or ruta like '/entrada/%')`,
      [dias]
    ),
  ]);

  const r = resumen.rows[0] ?? {};
  const a = anterior.rows[0] ?? {};

  const huecos: Anuncio[] = anunciosPorHueco.rows.map((f) => ({
    clave: String(f.slot_id),
    anunciante: f.anunciante ? String(f.anunciante) : null,
    impresiones: num(f.impresiones),
    clics: num(f.clics),
    ctr: proporcionClics(num(f.impresiones), num(f.clics)),
  }));

  /*
    Agrupado por anunciante y no sólo por hueco: al cliente le da igual en qué
    posición salió su banner, quiere una cifra por su campaña. Un mismo
    anunciante puede ocupar varios huecos a la vez.
  */
  const acumulado = new Map<string, { impresiones: number; clics: number }>();
  for (const hueco of huecos) {
    const clave = hueco.anunciante ?? 'Sin anunciante';
    const previo = acumulado.get(clave) ?? { impresiones: 0, clics: 0 };
    previo.impresiones += hueco.impresiones;
    previo.clics += hueco.clics;
    acumulado.set(clave, previo);
  }

  const porAnunciante: Anuncio[] = [...acumulado.entries()]
    .map(([clave, v]) => ({
      clave,
      anunciante: clave,
      impresiones: v.impresiones,
      clics: v.clics,
      ctr: proporcionClics(v.impresiones, v.clics),
    }))
    .sort((x, y) => y.impresiones - x.impresiones);

  const totalImpresiones = huecos.reduce((t, h) => t + h.impresiones, 0);
  const totalClics = huecos.reduce((t, h) => t + h.clics, 0);

  const filas = (res: { rows: Array<{ etiqueta: string; valor: unknown }> }): Reparto[] =>
    res.rows.map((f) => ({ etiqueta: f.etiqueta, valor: num(f.valor) }));

  // Las 24 horas siempre presentes: si no, la gráfica del día se descuadra.
  const porHora = new Map(horas.rows.map((f) => [num(f.hora), num(f.visitas)]));

  return {
    dias,
    resumen: {
      visitas: num(r.visitas),
      visitantes: num(r.visitantes),
      sesiones: num(r.sesiones),
      duracionMedia: Math.round(num(r.duracion_media)),
      paginasPorSesion: Math.round(num(r.paginas_por_sesion) * 10) / 10,
      rebote: Math.round(num(r.rebote) * 100),
    },
    anterior: {
      visitas: num(a.visitas),
      visitantes: num(a.visitantes),
      sesiones: num(a.sesiones),
    },
    serie: serie.rows.map((f) => ({
      fecha: String(f.fecha),
      visitas: num(f.visitas),
      visitantes: num(f.visitantes),
      sesiones: num(f.sesiones),
    })),
    paginas: paginas.rows.map((f) => ({
      ruta: String(f.ruta),
      titulo: f.titulo ? String(f.titulo) : null,
      visitas: num(f.visitas),
      segundosMedia: Math.round(num(f.segundos_media)),
      profundidadMedia: Math.round(num(f.profundidad_media)),
    })),
    procedencias: filas(procedencias),
    referentes: filas(referentes),
    paises: filas(paises),
    ciudades: filas(ciudades),
    navegadores: filas(navegadores),
    sistemas: filas(sistemas),
    dispositivos: filas(dispositivos),
    idiomas: filas(idiomas),
    horas: Array.from({ length: 24 }, (_, h) => ({
      etiqueta: String(h).padStart(2, '0'),
      valor: porHora.get(h) ?? 0,
    })),
    campanas: campanas.rows.map((f) => ({
      source: f.source ? String(f.source) : null,
      medium: f.medium ? String(f.medium) : null,
      campaign: f.campaign ? String(f.campaign) : null,
      sesiones: num(f.sesiones),
    })),
    secciones: filas(secciones),
    anunciosPorHueco: huecos,
    anunciosPorAnunciante: porAnunciante,
    publicidad: {
      impresiones: totalImpresiones,
      clics: totalClics,
      ctr: proporcionClics(totalImpresiones, totalClics),
    },
    lecturaMedia: Math.round(num(lectura.rows[0]?.media)),
  };
}

/** Clics por cada cien impresiones, con dos decimales. */
function proporcionClics(impresiones: number, clics: number): number {
  if (impresiones === 0) return 0;
  return Math.round((clics / impresiones) * 10000) / 100;
}
