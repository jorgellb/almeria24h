import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Clock,
  Eye,
  Globe,
  Loader2,
  Megaphone,
  MousePointerClick,
  Newspaper,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';

/**
 * Panel de estadísticas.
 *
 * Las gráficas van en SVG escrito a mano en lugar de con una librería: las
 * habituales pesan entre 150 y 400 KB, más que toda la web junta, y aquí sólo
 * hacen falta barras y una línea. Además el panel es una isla de React que
 * carga en cada visita al panel.
 */

interface Reparto {
  etiqueta: string;
  valor: number;
}

interface Anuncio {
  clave: string;
  anunciante: string | null;
  impresiones: number;
  clics: number;
  ctr: number;
}

interface Datos {
  dias: number;
  resumen: {
    visitas: number;
    visitantes: number;
    sesiones: number;
    duracionMedia: number;
    paginasPorSesion: number;
    rebote: number;
  };
  anterior: { visitas: number; visitantes: number; sesiones: number };
  serie: Array<{ fecha: string; visitas: number; visitantes: number; sesiones: number }>;
  paginas: Array<{
    ruta: string;
    titulo: string | null;
    visitas: number;
    segundosMedia: number;
    profundidadMedia: number;
  }>;
  procedencias: Reparto[];
  referentes: Reparto[];
  paises: Reparto[];
  ciudades: Reparto[];
  navegadores: Reparto[];
  sistemas: Reparto[];
  dispositivos: Reparto[];
  idiomas: Reparto[];
  horas: Reparto[];
  campanas: Array<{
    source: string | null;
    medium: string | null;
    campaign: string | null;
    sesiones: number;
  }>;
  secciones: Reparto[];
  anunciosPorHueco: Anuncio[];
  anunciosPorAnunciante: Anuncio[];
  publicidad: { impresiones: number; clics: number; ctr: number };
  lecturaMedia: number;
}

const RANGOS = [
  { dias: 1, label: 'Hoy' },
  { dias: 7, label: '7 días' },
  { dias: 30, label: '30 días' },
  { dias: 90, label: '90 días' },
  { dias: 365, label: 'Un año' },
];

export const PanelEstadisticas: React.FC = () => {
  const [dias, setDias] = useState(30);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async (rango: number) => {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/admin/estadisticas?dias=${rango}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudieron cargar las estadísticas');
      setDatos(d);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar(dias);
  }, [cargar, dias]);

  if (error) {
    return (
      <p className="flex items-start gap-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 px-3 py-2">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{error}</span>
      </p>
    );
  }

  if (!datos) {
    return (
      <p className="flex items-center gap-2 text-zinc-500 py-12">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando estadísticas…
      </p>
    );
  }

  const { resumen, anterior } = datos;
  const sinDatos = resumen.visitas === 0;

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-title text-xl font-black">Estadísticas</h2>
          <p className="mt-0.5 text-sm text-zinc-500">
            Medición propia, sin cookies ni direcciones IP guardadas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-zinc-300 dark:border-zinc-700 overflow-hidden">
            {RANGOS.map((r) => (
              <button
                key={r.dias}
                onClick={() => setDias(r.dias)}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors ${
                  dias === r.dias
                    ? 'bg-brand-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => cargar(dias)}
            title="Actualizar"
            className="p-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            <RefreshCw className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {sinDatos && (
        <p className="rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-sm px-4 py-3">
          Todavía no hay visitas registradas en este periodo. La medición empieza
          a contar en cuanto se despliegue: las visitas anteriores no existen en
          ninguna parte, porque hasta ahora no se guardaba nada.
        </p>
      )}

      {/* Cifras principales */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <Tarjeta
          icono={<Eye className="w-4 h-4" />}
          titulo="Páginas vistas"
          valor={resumen.visitas.toLocaleString('es-ES')}
          anterior={anterior.visitas}
          actual={resumen.visitas}
        />
        <Tarjeta
          icono={<Users className="w-4 h-4" />}
          titulo="Visitantes"
          valor={resumen.visitantes.toLocaleString('es-ES')}
          anterior={anterior.visitantes}
          actual={resumen.visitantes}
        />
        <Tarjeta
          icono={<MousePointerClick className="w-4 h-4" />}
          titulo="Visitas"
          valor={resumen.sesiones.toLocaleString('es-ES')}
          anterior={anterior.sesiones}
          actual={resumen.sesiones}
        />
        <Tarjeta
          icono={<Clock className="w-4 h-4" />}
          titulo="Duración media"
          valor={duracion(resumen.duracionMedia)}
        />
        <Tarjeta titulo="Páginas por visita" valor={String(resumen.paginasPorSesion)} />
        <Tarjeta
          titulo="Rebote"
          valor={`${resumen.rebote}%`}
          nota="visitas de una sola página"
        />
        <Tarjeta
          icono={<BookOpen className="w-4 h-4" />}
          titulo="Lectura"
          valor={`${datos.lecturaMedia}%`}
          nota="hasta dónde se baja en una noticia"
        />
      </div>

      {/* Evolución diaria */}
      <Bloque titulo="Evolución diaria">
        <GraficaSerie serie={datos.serie} />
      </Bloque>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Bloque titulo="Páginas más vistas">
          <table className="w-full text-sm">
            <tbody>
              {datos.paginas.map((p) => (
                <tr key={p.ruta} className="border-b border-zinc-100 dark:border-zinc-800 last:border-0">
                  <td className="py-2 pr-3">
                    <a
                      href={p.ruta}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium hover:text-brand-600 line-clamp-1"
                      title={p.titulo ?? p.ruta}
                    >
                      {p.titulo ?? p.ruta}
                    </a>
                    <span className="block text-[11px] font-mono text-zinc-400 truncate">
                      {p.ruta}
                    </span>
                  </td>
                  <td className="py-2 text-right tabular-nums whitespace-nowrap text-zinc-500">
                    {p.profundidadMedia > 0 && (
                      <span
                        className="mr-3 text-[11px]"
                        title="Hasta dónde bajó el lector de media"
                      >
                        {p.profundidadMedia}% leído
                      </span>
                    )}
                    {p.segundosMedia > 0 && (
                      <span className="mr-3 text-[11px]">{duracion(p.segundosMedia)}</span>
                    )}
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {p.visitas.toLocaleString('es-ES')}
                    </strong>
                  </td>
                </tr>
              ))}
              {datos.paginas.length === 0 && <FilaVacia />}
            </tbody>
          </table>
        </Bloque>

        <Bloque titulo="De dónde llegan">
          <ListaBarras datos={datos.procedencias} />
          <h4 className="mt-5 mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">
            Sitios concretos
          </h4>
          <ListaBarras datos={datos.referentes} />
        </Bloque>

        <Bloque titulo="Secciones más leídas" icono={<Newspaper className="w-4 h-4" />}>
          <ListaBarras datos={datos.secciones} />
        </Bloque>

        <Bloque titulo="Países" icono={<Globe className="w-4 h-4" />}>
          <ListaBarras datos={datos.paises} formato={nombrePais} />
        </Bloque>

        <Bloque titulo="Ciudades">
          <ListaBarras datos={datos.ciudades} />
        </Bloque>

        <Bloque titulo="Navegadores">
          <ListaBarras datos={datos.navegadores} />
        </Bloque>

        <Bloque titulo="Sistemas">
          <ListaBarras datos={datos.sistemas} />
        </Bloque>

        <Bloque titulo="Dispositivos">
          <ListaBarras datos={datos.dispositivos} />
        </Bloque>

        <Bloque titulo="Idiomas">
          <ListaBarras datos={datos.idiomas} />
        </Bloque>
      </div>

      <Bloque titulo="Reparto por hora del día">
        <GraficaHoras horas={datos.horas} />
      </Bloque>

      {datos.campanas.length > 0 && (
        <Bloque titulo="Campañas (etiquetas UTM)">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-500">
                <th className="pb-2 font-bold">Origen</th>
                <th className="pb-2 font-bold">Medio</th>
                <th className="pb-2 font-bold">Campaña</th>
                <th className="pb-2 font-bold text-right">Visitas</th>
              </tr>
            </thead>
            <tbody>
              {datos.campanas.map((c, i) => (
                <tr key={i} className="border-t border-zinc-100 dark:border-zinc-800">
                  <td className="py-2">{c.source ?? '—'}</td>
                  <td className="py-2 text-zinc-500">{c.medium ?? '—'}</td>
                  <td className="py-2 text-zinc-500">{c.campaign ?? '—'}</td>
                  <td className="py-2 text-right tabular-nums font-bold">{c.sesiones}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Bloque>
      )}

      {/*
        Publicidad. Es la parte que se le enseña a un anunciante, así que va
        con sus tres cifras de siempre —impresiones, clics y proporción— y
        agrupada por campaña, no por posición: al cliente le da igual en qué
        hueco salió su banner.
      */}
      <Bloque titulo="Publicidad" icono={<Megaphone className="w-4 h-4" />}>
        {datos.publicidad.impresiones === 0 ? (
          <p className="py-3 text-sm text-zinc-500">
            Todavía no hay impresiones registradas. Se cuentan cuando un anuncio
            entra de verdad en pantalla —al menos medio visible—, no al pintarlo:
            cobrar por anuncios que nadie llegó a ver sería inflar la factura.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 mb-5">
              <Tarjeta
                titulo="Impresiones"
                valor={datos.publicidad.impresiones.toLocaleString('es-ES')}
                nota="anuncios vistos"
              />
              <Tarjeta
                titulo="Clics"
                valor={datos.publicidad.clics.toLocaleString('es-ES')}
              />
              <Tarjeta
                titulo="Proporción de clics"
                valor={`${datos.publicidad.ctr}%`}
                nota="clics por cada 100 impresiones"
              />
            </div>

            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">
              Por anunciante
            </h4>
            <TablaAnuncios filas={datos.anunciosPorAnunciante} columna="Anunciante" />

            <h4 className="mt-6 mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">
              Por hueco
            </h4>
            <TablaAnuncios filas={datos.anunciosPorHueco} columna="Hueco" />
          </>
        )}
      </Bloque>

      <p className="text-xs text-zinc-500 leading-relaxed">
        <strong>Cómo se cuenta.</strong> «Visitantes» son navegadores distintos
        en un día: quien vuelve mañana cuenta otra vez, porque el identificador
        se genera con una clave que cambia cada día y no permite seguir a nadie
        entre jornadas. «Visitas» son sesiones —una tanda de lectura seguida—.
        Los rastreadores y buscadores se descartan. Una <strong>impresión</strong>{' '}
        se cuenta cuando el anuncio entra al menos medio visible en pantalla, una
        sola vez por página. La <strong>lectura</strong> es hasta dónde bajó el
        lector, y se mide sólo en las fichas de noticia. Los datos se guardan{' '}
        {Math.round(400 / 30)} meses, y los de publicidad el doble.
      </p>
    </div>
  );
};

/* ---------------------------------------------------------------- */

const Bloque: React.FC<{ titulo: string; icono?: React.ReactNode; children: React.ReactNode }> = ({
  titulo,
  icono,
  children,
}) => (
  <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
    <h3 className="flex items-center gap-2 mb-3 text-sm font-bold uppercase tracking-wide text-zinc-500">
      {icono}
      {titulo}
    </h3>
    {children}
  </section>
);

const Tarjeta: React.FC<{
  icono?: React.ReactNode;
  titulo: string;
  valor: string;
  nota?: string;
  actual?: number;
  anterior?: number;
}> = ({ icono, titulo, valor, nota, actual, anterior }) => {
  // Sin periodo anterior con datos, un porcentaje de cambio no significa nada.
  const variacion =
    actual !== undefined && anterior !== undefined && anterior > 0
      ? Math.round(((actual - anterior) / anterior) * 100)
      : null;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
        {icono}
        {titulo}
      </p>
      <p className="mt-1.5 font-serif-title text-2xl font-black tabular-nums">{valor}</p>
      {variacion !== null && (
        <p
          className={`mt-1 inline-flex items-center gap-1 text-[11px] font-bold ${
            variacion >= 0 ? 'text-emerald-600' : 'text-red-600'
          }`}
        >
          {variacion >= 0 ? (
            <TrendingUp className="w-3 h-3" />
          ) : (
            <TrendingDown className="w-3 h-3" />
          )}
          {variacion > 0 ? '+' : ''}
          {variacion}% vs. periodo anterior
        </p>
      )}
      {nota && <p className="mt-1 text-[11px] text-zinc-400">{nota}</p>}
    </div>
  );
};

/** Tabla de rendimiento publicitario, en el formato que espera un cliente. */
const TablaAnuncios: React.FC<{ filas: Anuncio[]; columna: string }> = ({ filas, columna }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm min-w-[24rem]">
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-500">
          <th className="pb-2 font-bold">{columna}</th>
          <th className="pb-2 font-bold text-right">Impresiones</th>
          <th className="pb-2 font-bold text-right">Clics</th>
          <th className="pb-2 font-bold text-right">Proporción</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.clave} className="border-t border-zinc-100 dark:border-zinc-800">
            <td className="py-2 font-medium">{f.anunciante ?? f.clave}</td>
            <td className="py-2 text-right tabular-nums">
              {f.impresiones.toLocaleString('es-ES')}
            </td>
            <td className="py-2 text-right tabular-nums">{f.clics.toLocaleString('es-ES')}</td>
            <td className="py-2 text-right tabular-nums font-bold">{f.ctr}%</td>
          </tr>
        ))}
        {filas.length === 0 && (
          <tr>
            <td colSpan={4} className="py-4 text-center text-zinc-400">
              Sin datos todavía.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

const FilaVacia = () => (
  <tr>
    <td colSpan={2} className="py-6 text-center text-sm text-zinc-400">
      Sin datos todavía.
    </td>
  </tr>
);

/** Lista con barra de proporción detrás del texto. */
const ListaBarras: React.FC<{
  datos: Reparto[];
  formato?: (etiqueta: string) => string;
}> = ({ datos, formato }) => {
  const maximo = Math.max(1, ...datos.map((d) => d.valor));
  const total = datos.reduce((s, d) => s + d.valor, 0);

  if (datos.length === 0) {
    return <p className="py-4 text-center text-sm text-zinc-400">Sin datos todavía.</p>;
  }

  return (
    <ul className="space-y-1">
      {datos.map((d) => (
        <li key={d.etiqueta} className="relative">
          {/*
            La barra va detrás del texto y no al lado: así el nombre puede
            ocupar todo el ancho disponible sin competir con la gráfica, que es
            lo que pasaba poniéndolas en columnas separadas.
          */}
          <span
            className="absolute inset-y-0 left-0 rounded bg-brand-600/15 dark:bg-brand-500/20"
            style={{ width: `${(d.valor / maximo) * 100}%` }}
            aria-hidden="true"
          />
          <span className="relative flex items-center justify-between gap-3 px-2 py-1.5 text-sm">
            <span className="truncate">{formato ? formato(d.etiqueta) : d.etiqueta}</span>
            <span className="shrink-0 tabular-nums text-zinc-500">
              {total > 0 && (
                <span className="mr-2 text-[11px]">{Math.round((d.valor / total) * 100)}%</span>
              )}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {d.valor.toLocaleString('es-ES')}
              </strong>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
};

/** Barras diarias con línea de visitantes por encima. */
const GraficaSerie: React.FC<{ serie: Datos['serie'] }> = ({ serie }) => {
  if (serie.length === 0) return null;

  const ANCHO = 1000;
  const ALTO = 220;
  const maximo = Math.max(1, ...serie.map((p) => p.visitas));
  const paso = ANCHO / serie.length;
  const anchoBarra = Math.max(1, paso * 0.62);

  const puntos = serie
    .map((p, i) => {
      const x = i * paso + paso / 2;
      const y = ALTO - (p.visitantes / maximo) * ALTO;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          className="w-full h-56"
          preserveAspectRatio="none"
          role="img"
          aria-label="Páginas vistas y visitantes por día"
        >
          {serie.map((p, i) => {
            const alto = (p.visitas / maximo) * ALTO;
            return (
              <rect
                key={p.fecha}
                x={i * paso + (paso - anchoBarra) / 2}
                y={ALTO - alto}
                width={anchoBarra}
                height={alto}
                rx="2"
                className="fill-brand-600/70"
              >
                <title>
                  {p.fecha}: {p.visitas} páginas · {p.visitantes} visitantes · {p.sesiones} visitas
                </title>
              </rect>
            );
          })}

          {/* Visitantes: línea encima, para comparar con el volumen de páginas. */}
          <polyline
            points={puntos}
            fill="none"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            className="stroke-zinc-900 dark:stroke-white"
          />
        </svg>
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500">
        <span>{fechaCorta(serie[0]?.fecha)}</span>
        <span className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-sm bg-brand-600/70" /> Páginas vistas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-zinc-900 dark:bg-white" /> Visitantes
          </span>
        </span>
        <span>{fechaCorta(serie[serie.length - 1]?.fecha)}</span>
      </div>
    </div>
  );
};

const GraficaHoras: React.FC<{ horas: Reparto[] }> = ({ horas }) => {
  const maximo = Math.max(1, ...horas.map((h) => h.valor));

  return (
    <div className="flex items-end gap-1 h-32">
      {horas.map((h) => (
        <div key={h.etiqueta} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
          <div
            className="w-full rounded-t bg-brand-600/70 min-h-px"
            style={{ height: `${(h.valor / maximo) * 100}%` }}
            title={`${h.etiqueta}:00 — ${h.valor} páginas vistas`}
          />
          {/* Sólo las horas pares: con 24 etiquetas se solapan. */}
          <span className="text-[9px] font-mono text-zinc-400">
            {Number(h.etiqueta) % 2 === 0 ? h.etiqueta : ''}
          </span>
        </div>
      ))}
    </div>
  );
};

/* ---------------------------------------------------------------- */

function duracion(segundos: number): string {
  if (segundos < 60) return `${segundos}s`;
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function fechaCorta(iso?: string): string {
  if (!iso) return '';
  const f = new Date(`${iso}T00:00:00`);
  return f.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

/**
 * Nombre del país a partir del código ISO que manda Vercel.
 * Se usa la tabla del propio navegador en vez de una lista escrita a mano.
 */
const nombresPais =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames(['es'], { type: 'region' })
    : null;

function nombrePais(codigo: string): string {
  if (!codigo || codigo === 'Sin dato') return 'Sin dato';
  try {
    return nombresPais?.of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}
