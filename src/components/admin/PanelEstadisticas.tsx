import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Clock,
  Eye,
  Globe,
  Languages,
  Laptop,
  Loader2,
  MapPin,
  Megaphone,
  MonitorSmartphone,
  MousePointerClick,
  Newspaper,
  Radio,
  RefreshCw,
  Repeat,
  Share2,
  Smartphone,
  Tag,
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
 *
 * El orden no es casual, responde a las preguntas en el orden en que se hacen:
 *   cuánta gente ha venido → cuándo → qué ha leído → de dónde llega →
 *   quién es y con qué entra → qué han visto los anunciantes.
 * Cada grupo lleva su color, para poder decir «mira el bloque verde» y que la
 * otra persona lo encuentre sin buscar.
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

/*
  Paleta por bloque.

  Las clases se escriben enteras y no se componen con plantillas
  (`bg-${color}-500`): Tailwind lee el código como texto para decidir qué CSS
  genera, y un nombre construido en tiempo de ejecución no lo encuentra. El
  color simplemente no existiría en la hoja de estilos.
*/
type Acento = 'azul' | 'violeta' | 'turquesa' | 'ambar' | 'esmeralda' | 'rosa' | 'indigo' | 'naranja';

const ACENTOS: Record<Acento, { chip: string; barra: string; punto: string; texto: string }> = {
  azul: {
    chip: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
    barra: 'bg-blue-500/18 dark:bg-blue-400/22',
    punto: 'bg-blue-500',
    texto: 'text-blue-600 dark:text-blue-400',
  },
  violeta: {
    chip: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
    barra: 'bg-violet-500/18 dark:bg-violet-400/22',
    punto: 'bg-violet-500',
    texto: 'text-violet-600 dark:text-violet-400',
  },
  turquesa: {
    chip: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
    barra: 'bg-teal-500/18 dark:bg-teal-400/22',
    punto: 'bg-teal-500',
    texto: 'text-teal-600 dark:text-teal-400',
  },
  ambar: {
    chip: 'bg-amber-500/14 text-amber-600 dark:text-amber-400',
    barra: 'bg-amber-500/20 dark:bg-amber-400/22',
    punto: 'bg-amber-500',
    texto: 'text-amber-600 dark:text-amber-400',
  },
  esmeralda: {
    chip: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    barra: 'bg-emerald-500/18 dark:bg-emerald-400/22',
    punto: 'bg-emerald-500',
    texto: 'text-emerald-600 dark:text-emerald-400',
  },
  rosa: {
    chip: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
    barra: 'bg-rose-500/18 dark:bg-rose-400/22',
    punto: 'bg-rose-500',
    texto: 'text-rose-600 dark:text-rose-400',
  },
  indigo: {
    chip: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
    barra: 'bg-indigo-500/18 dark:bg-indigo-400/22',
    punto: 'bg-indigo-500',
    texto: 'text-indigo-600 dark:text-indigo-400',
  },
  naranja: {
    chip: 'bg-orange-500/12 text-orange-600 dark:text-orange-400',
    barra: 'bg-orange-500/18 dark:bg-orange-400/22',
    punto: 'bg-orange-500',
    texto: 'text-orange-600 dark:text-orange-400',
  },
};

/**
 * ¿Este desglose dice algo? La consulta agrupa los nulos bajo «Sin dato», así
 * que una lista que sólo tiene esa fila es una lista vacía con otro nombre.
 */
const hayDatos = (reparto: Reparto[]) =>
  reparto.some((fila) => fila.etiqueta && fila.etiqueta !== 'Sin dato');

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
    <div className="space-y-10">
      {/* ---------------------------------------------------------- */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif-title text-2xl font-black">Estadísticas</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-500">
            <span className="inline-flex w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Medición propia, sin cookies ni direcciones IP guardadas
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-zinc-300 dark:border-zinc-700 overflow-hidden shadow-sm">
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
        <p className="rounded-xl border border-amber-300/60 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-sm px-4 py-3">
          Todavía no hay visitas registradas en este periodo. La medición empieza
          a contar en cuanto se despliegue: las visitas anteriores no existen en
          ninguna parte, porque hasta ahora no se guardaba nada.
        </p>
      )}

      {/* ============ 1. CUÁNTA GENTE ============================== */}
      <Grupo titulo="Audiencia" descripcion="El tamaño del público en el periodo elegido">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <TarjetaGrande
            icono={<Eye className="w-4 h-4" />}
            acento="azul"
            titulo="Páginas vistas"
            valor={resumen.visitas}
            anterior={anterior.visitas}
            serie={datos.serie.map((p) => p.visitas)}
          />
          <TarjetaGrande
            icono={<Users className="w-4 h-4" />}
            acento="violeta"
            titulo="Visitantes"
            valor={resumen.visitantes}
            anterior={anterior.visitantes}
            serie={datos.serie.map((p) => p.visitantes)}
          />
          <TarjetaGrande
            icono={<MousePointerClick className="w-4 h-4" />}
            acento="turquesa"
            titulo="Visitas"
            valor={resumen.sesiones}
            anterior={anterior.sesiones}
            serie={datos.serie.map((p) => p.sesiones)}
            nota="tandas de lectura seguidas"
          />
        </div>

        {/*
          Segunda fila: no dicen cuánta gente vino, sino qué hizo. Van aparte
          porque se leen de otra manera —aquí subir no siempre es mejor: un
          rebote alto con muchas visitas suele ser tráfico de paso.
        */}
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Tarjeta
            icono={<Clock className="w-4 h-4" />}
            acento="ambar"
            titulo="Duración media"
            valor={duracion(resumen.duracionMedia)}
            nota="por visita"
          />
          <Tarjeta
            icono={<Newspaper className="w-4 h-4" />}
            acento="esmeralda"
            titulo="Páginas por visita"
            valor={String(resumen.paginasPorSesion)}
            nota="cuánto se navega"
          />
          <Tarjeta
            icono={<Repeat className="w-4 h-4" />}
            acento="rosa"
            titulo="Rebote"
            valor={`${resumen.rebote}%`}
            nota="se van tras una sola página"
          />
          <Tarjeta
            icono={<BookOpen className="w-4 h-4" />}
            acento="indigo"
            titulo="Lectura"
            valor={`${datos.lecturaMedia}%`}
            nota="hasta dónde se baja"
          />
        </div>
      </Grupo>

      {/* ============ 2. CUÁNDO ==================================== */}
      <Grupo titulo="Cuándo entran" descripcion="Por día y por hora, para decidir cuándo publicar">
        <Bloque titulo="Evolución diaria" acento="azul" icono={<TrendingUp className="w-4 h-4" />}>
          <GraficaSerie serie={datos.serie} />
        </Bloque>

        <Bloque
          titulo="Reparto por hora del día"
          acento="ambar"
          icono={<Clock className="w-4 h-4" />}
          className="mt-4"
        >
          <GraficaHoras horas={datos.horas} />
        </Bloque>
      </Grupo>

      {/* ============ 3. QUÉ LEEN ================================== */}
      <Grupo titulo="Qué se lee" descripcion="Lo que de verdad ha funcionado">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Bloque
            titulo="Páginas más vistas"
            acento="esmeralda"
            icono={<Newspaper className="w-4 h-4" />}
            className="lg:col-span-2"
          >
            <TablaPaginas paginas={datos.paginas} />
          </Bloque>

          <Bloque titulo="Secciones más leídas" acento="esmeralda" icono={<Radio className="w-4 h-4" />}>
            <ListaBarras datos={datos.secciones} acento="esmeralda" />
          </Bloque>
        </div>
      </Grupo>

      {/* ============ 4. DE DÓNDE LLEGAN =========================== */}
      <Grupo
        titulo="De dónde llegan"
        descripcion="Buscadores, redes y enlaces de otras webs"
      >
        {/*
          items-start: cada recuadro mide lo que ocupa su lista. Estirados a la
          misma altura, uno con dos filas al lado de otro con nueve se queda
          con medio recuadro en blanco.
        */}
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          <Bloque titulo="Por tipo de origen" acento="naranja" icono={<Share2 className="w-4 h-4" />}>
            <ListaBarras datos={datos.procedencias} acento="naranja" />
          </Bloque>

          <Bloque titulo="Sitios concretos" acento="naranja" icono={<Globe className="w-4 h-4" />}>
            <ListaBarras datos={datos.referentes} acento="naranja" />
          </Bloque>

          <Bloque
            titulo="Campañas (etiquetas UTM)"
            acento="naranja"
            icono={<Tag className="w-4 h-4" />}
            className="lg:col-span-2 xl:col-span-1"
          >
            {datos.campanas.length === 0 ? (
              <p className="py-4 text-center text-sm text-zinc-400">
                Sin campañas etiquetadas.
              </p>
            ) : (
              <ul className="space-y-2">
                {datos.campanas.map((c, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-2 last:border-0 last:pb-0"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {c.campaign ?? '—'}
                      </span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        {c.source ?? '—'} · {c.medium ?? '—'}
                      </span>
                    </span>
                    <strong className="shrink-0 tabular-nums text-sm">{c.sesiones}</strong>
                  </li>
                ))}
              </ul>
            )}
          </Bloque>
        </div>
      </Grupo>

      {/* ============ 5. QUIÉN Y CON QUÉ =========================== */}
      <Grupo titulo="Quién y con qué" descripcion="Dónde está el lector y cómo entra">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {/*
            De dónde se lee sólo se enseña si de verdad se sabe.

            El país y la ciudad los ponía el borde de Vercel en unas cabeceras
            suyas. En un servidor propio detrás de Coolify no las pone nadie, así
            que las dos listas salían con un «Sin dato» al 100 %: una tarjeta que
            ocupa sitio, parece una medición y no mide nada. Cuando haya delante
            algo que resuelva la IP, vuelven solas sin tocar esto.
          */}
          {hayDatos(datos.paises) && (
            <Bloque titulo="Países" acento="indigo" icono={<Globe className="w-4 h-4" />}>
              <ListaBarras datos={datos.paises} acento="indigo" formato={nombrePais} />
            </Bloque>
          )}

          {hayDatos(datos.ciudades) && (
            <Bloque titulo="Ciudades" acento="indigo" icono={<MapPin className="w-4 h-4" />}>
              <ListaBarras datos={datos.ciudades} acento="indigo" />
            </Bloque>
          )}

          <Bloque titulo="Idiomas" acento="indigo" icono={<Languages className="w-4 h-4" />}>
            <ListaBarras datos={datos.idiomas} acento="indigo" />
          </Bloque>

          <Bloque titulo="Dispositivos" acento="violeta" icono={<Smartphone className="w-4 h-4" />}>
            <ListaBarras datos={datos.dispositivos} acento="violeta" />
          </Bloque>

          <Bloque
            titulo="Navegadores"
            acento="violeta"
            icono={<MonitorSmartphone className="w-4 h-4" />}
          >
            <ListaBarras datos={datos.navegadores} acento="violeta" />
          </Bloque>

          <Bloque titulo="Sistemas" acento="violeta" icono={<Laptop className="w-4 h-4" />}>
            <ListaBarras datos={datos.sistemas} acento="violeta" />
          </Bloque>
        </div>
      </Grupo>

      {/* ============ 6. PUBLICIDAD ================================ */}
      {/*
        Va al final y con marco propio porque es lo único de este panel que
        sale del despacho: es la pantalla que se le enseña a un anunciante.
        Por eso lleva sus tres cifras de siempre —impresiones, clics y
        proporción— y se agrupa primero por campaña: al cliente le da igual en
        qué hueco salió su banner.
      */}
      <Grupo
        titulo="Publicidad"
        descripcion="Lo que se le enseña al anunciante"
        icono={<Megaphone className="w-4 h-4" />}
        acento="ambar"
      >
        <div className="rounded-2xl border border-amber-300/50 dark:border-amber-800/50 bg-linear-to-br from-amber-50 to-transparent dark:from-amber-950/25 dark:to-transparent p-4 sm:p-5">
          {datos.publicidad.impresiones === 0 ? (
            <p className="py-3 text-sm text-zinc-600 dark:text-zinc-400">
              Todavía no hay impresiones registradas. Se cuentan cuando un anuncio
              entra de verdad en pantalla —al menos medio visible—, no al pintarlo:
              cobrar por anuncios que nadie llegó a ver sería inflar la factura.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Tarjeta
                  icono={<Eye className="w-4 h-4" />}
                  acento="ambar"
                  titulo="Impresiones"
                  valor={datos.publicidad.impresiones.toLocaleString('es-ES')}
                  nota="anuncios vistos de verdad"
                />
                <Tarjeta
                  icono={<MousePointerClick className="w-4 h-4" />}
                  acento="ambar"
                  titulo="Clics"
                  valor={datos.publicidad.clics.toLocaleString('es-ES')}
                />
                <Tarjeta
                  icono={<TrendingUp className="w-4 h-4" />}
                  acento="ambar"
                  titulo="Proporción de clics"
                  valor={`${datos.publicidad.ctr}%`}
                  nota="clics por cada 100 impresiones"
                />
              </div>

              <div className="mt-5 grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div>
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                    Por anunciante
                  </h4>
                  <TablaAnuncios filas={datos.anunciosPorAnunciante} columna="Anunciante" />
                </div>
                <div>
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                    Por hueco
                  </h4>
                  <TablaAnuncios filas={datos.anunciosPorHueco} columna="Hueco" />
                </div>
              </div>
            </>
          )}
        </div>
      </Grupo>

      <p className="rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 p-4 text-xs text-zinc-500 leading-relaxed">
        <strong className="text-zinc-700 dark:text-zinc-300">Cómo se cuenta.</strong>{' '}
        «Visitantes» son navegadores distintos en un día: quien vuelve mañana
        cuenta otra vez, porque el identificador se genera con una clave que
        cambia cada día y no permite seguir a nadie entre jornadas. «Visitas»
        son sesiones —una tanda de lectura seguida—. Los rastreadores y
        buscadores se descartan. Una <strong>impresión</strong> se cuenta cuando
        el anuncio entra al menos medio visible en pantalla, una sola vez por
        página. La <strong>lectura</strong> es hasta dónde bajó el lector, y se
        mide sólo en las fichas de noticia. Los datos se guardan{' '}
        {Math.round(400 / 30)} meses, y los de publicidad el doble.
      </p>
    </div>
  );
};

/* ---------------------------------------------------------------- */

/** Encabezado de grupo: separa las seis preguntas del panel. */
const Grupo: React.FC<{
  titulo: string;
  descripcion?: string;
  icono?: React.ReactNode;
  acento?: Acento;
  children: React.ReactNode;
}> = ({ titulo, descripcion, icono, acento, children }) => (
  <section>
    <div className="flex items-center gap-3 mb-4">
      {icono && (
        <span
          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${
            ACENTOS[acento ?? 'azul'].chip
          }`}
        >
          {icono}
        </span>
      )}
      <div>
        <h3 className="font-serif-title text-lg font-black leading-tight">{titulo}</h3>
        {descripcion && <p className="text-xs text-zinc-500">{descripcion}</p>}
      </div>
      {/* Filete que llega hasta el borde: marca dónde empieza cada grupo. */}
      <span className="flex-1 h-px bg-linear-to-r from-zinc-300 to-transparent dark:from-zinc-700" />
    </div>
    {children}
  </section>
);

const Bloque: React.FC<{
  titulo: string;
  icono?: React.ReactNode;
  acento?: Acento;
  className?: string;
  children: React.ReactNode;
}> = ({ titulo, icono, acento = 'azul', className = '', children }) => (
  <section
    className={`rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-4 ${className}`}
  >
    <h4 className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wide text-zinc-500">
      {icono && (
        <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md ${ACENTOS[acento].chip}`}>
          {icono}
        </span>
      )}
      {titulo}
    </h4>
    {children}
  </section>
);

/** Cifra principal, con su evolución y una chispa del periodo. */
const TarjetaGrande: React.FC<{
  icono: React.ReactNode;
  acento: Acento;
  titulo: string;
  valor: number;
  anterior: number;
  serie: number[];
  nota?: string;
}> = ({ icono, acento, titulo, valor, anterior, serie, nota }) => {
  const a = ACENTOS[acento];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-4">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
        <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md ${a.chip}`}>
          {icono}
        </span>
        {titulo}
      </p>

      <p className="mt-3 font-serif-title text-4xl font-black tabular-nums leading-none">
        {valor.toLocaleString('es-ES')}
      </p>

      <div className="mt-2 flex items-end justify-between gap-3">
        <Variacion actual={valor} anterior={anterior} nota={nota} />
        <Chispa valores={serie} acento={acento} />
      </div>
    </div>
  );
};

const Tarjeta: React.FC<{
  icono?: React.ReactNode;
  acento?: Acento;
  titulo: string;
  valor: string;
  nota?: string;
}> = ({ icono, acento = 'azul', titulo, valor, nota }) => (
  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-3.5">
    <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
      {icono && (
        <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md ${ACENTOS[acento].chip}`}>
          {icono}
        </span>
      )}
      <span className="truncate">{titulo}</span>
    </p>
    <p className="mt-2 font-serif-title text-2xl font-black tabular-nums">{valor}</p>
    {nota && <p className="mt-1 text-[11px] text-zinc-400">{nota}</p>}
  </div>
);

/** Comparación con el periodo anterior de la misma longitud. */
const Variacion: React.FC<{ actual: number; anterior: number; nota?: string }> = ({
  actual,
  anterior,
  nota,
}) => {
  // Sin periodo anterior con datos, un porcentaje de cambio no significa nada.
  if (anterior <= 0) {
    return <span className="text-[11px] text-zinc-400">{nota ?? 'sin periodo anterior'}</span>;
  }

  const variacion = Math.round(((actual - anterior) / anterior) * 100);
  const sube = variacion >= 0;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
        sube
          ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
          : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
      }`}
      title="Frente al periodo anterior de la misma duración"
    >
      {sube ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {variacion > 0 ? '+' : ''}
      {variacion}%
    </span>
  );
};

/** Línea diminuta con la forma del periodo. Sin ejes: sólo la silueta. */
const Chispa: React.FC<{ valores: number[]; acento: Acento }> = ({ valores, acento }) => {
  if (valores.length < 2) return null;

  const ANCHO = 100;
  const ALTO = 28;
  const maximo = Math.max(1, ...valores);
  const paso = ANCHO / (valores.length - 1);

  const puntos = valores
    .map((v, i) => `${(i * paso).toFixed(1)},${(ALTO - (v / maximo) * ALTO).toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      className="w-24 h-7 shrink-0"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {/* El relleno le da cuerpo a una línea que, sola, casi no se ve. */}
      <polygon
        points={`0,${ALTO} ${puntos} ${ANCHO},${ALTO}`}
        className={ACENTOS[acento].texto}
        fill="currentColor"
        opacity="0.14"
      />
      <polyline
        points={puntos}
        fill="none"
        strokeWidth="1.5"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className={ACENTOS[acento].texto}
        stroke="currentColor"
      />
    </svg>
  );
};

/** Ranking de páginas, con puesto y las dos medidas de calidad de lectura. */
const TablaPaginas: React.FC<{ paginas: Datos['paginas'] }> = ({ paginas }) => {
  if (paginas.length === 0) {
    return <p className="py-6 text-center text-sm text-zinc-400">Sin datos todavía.</p>;
  }

  const maximo = Math.max(1, ...paginas.map((p) => p.visitas));

  return (
    <ol className="space-y-1">
      {paginas.map((p, i) => (
        <li key={p.ruta} className="relative rounded-lg">
          {/* Barra de fondo: el podio se ve de un vistazo, sin leer cifras. */}
          <span
            className="absolute inset-y-0 left-0 rounded-lg bg-emerald-500/12 dark:bg-emerald-400/15"
            style={{ width: `${(p.visitas / maximo) * 100}%` }}
            aria-hidden="true"
          />
          <div className="relative flex items-center gap-3 px-2 py-2">
            <span
              className={`shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] font-black tabular-nums ${
                i < 3
                  ? 'bg-emerald-500 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
              }`}
            >
              {i + 1}
            </span>

            <span className="min-w-0 flex-1">
              <a
                href={p.ruta}
                target="_blank"
                rel="noreferrer"
                className="block truncate text-sm font-medium hover:text-brand-600"
                title={p.titulo ?? p.ruta}
              >
                {p.titulo ?? p.ruta}
              </a>
              <span className="flex items-center gap-2 text-[11px] text-zinc-400">
                {p.profundidadMedia > 0 && (
                  <span title="Hasta dónde bajó el lector de media">
                    {p.profundidadMedia}% leído
                  </span>
                )}
                {p.segundosMedia > 0 && <span>{duracion(p.segundosMedia)}</span>}
                <span className="truncate font-mono">{p.ruta}</span>
              </span>
            </span>

            <strong className="shrink-0 tabular-nums text-sm">
              {p.visitas.toLocaleString('es-ES')}
            </strong>
          </div>
        </li>
      ))}
    </ol>
  );
};

/** Tabla de rendimiento publicitario, en el formato que espera un cliente. */
const TablaAnuncios: React.FC<{ filas: Anuncio[]; columna: string }> = ({ filas, columna }) => (
  <div className="overflow-x-auto rounded-lg border border-amber-200/60 dark:border-amber-900/40 bg-white/70 dark:bg-zinc-900/40">
    <table className="w-full text-sm min-w-[22rem]">
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-500 bg-amber-100/40 dark:bg-amber-950/30">
          <th className="px-3 py-2 font-bold">{columna}</th>
          <th className="px-3 py-2 font-bold text-right">Impresiones</th>
          <th className="px-3 py-2 font-bold text-right">Clics</th>
          <th className="px-3 py-2 font-bold text-right">Proporción</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr
            key={f.clave}
            className="border-t border-amber-100 dark:border-amber-900/30 odd:bg-amber-50/30 dark:odd:bg-amber-950/10"
          >
            <td className="px-3 py-2 font-medium">{f.anunciante ?? f.clave}</td>
            <td className="px-3 py-2 text-right tabular-nums">
              {f.impresiones.toLocaleString('es-ES')}
            </td>
            <td className="px-3 py-2 text-right tabular-nums">{f.clics.toLocaleString('es-ES')}</td>
            <td className="px-3 py-2 text-right tabular-nums font-bold">{f.ctr}%</td>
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

/** Lista con barra de proporción detrás del texto. */
const ListaBarras: React.FC<{
  datos: Reparto[];
  acento?: Acento;
  formato?: (etiqueta: string) => string;
}> = ({ datos, acento = 'azul', formato }) => {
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
            className={`absolute inset-y-0 left-0 rounded-lg ${ACENTOS[acento].barra}`}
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

  // Tres líneas de referencia: sin ellas hay que adivinar la altura de cada barra.
  const referencias = [0.25, 0.5, 0.75, 1];

  return (
    <div>
      <div className="flex gap-2">
        {/* Escala fuera del SVG: dentro se deformaría con preserveAspectRatio="none". */}
        <div className="flex flex-col justify-between h-56 py-px text-[10px] tabular-nums text-zinc-400">
          {[...referencias].reverse().map((r) => (
            <span key={r}>{Math.round(maximo * r).toLocaleString('es-ES')}</span>
          ))}
          <span>0</span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <svg
            viewBox={`0 0 ${ANCHO} ${ALTO}`}
            className="w-full h-56"
            preserveAspectRatio="none"
            role="img"
            aria-label="Páginas vistas y visitantes por día"
          >
            <defs>
              <linearGradient id="grad-visitas" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-brand-500)" stopOpacity="0.95" />
                <stop offset="100%" stopColor="var(--color-brand-600)" stopOpacity="0.55" />
              </linearGradient>
            </defs>

            {referencias.map((r) => (
              <line
                key={r}
                x1="0"
                x2={ANCHO}
                y1={ALTO - ALTO * r}
                y2={ALTO - ALTO * r}
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                className="stroke-zinc-200 dark:stroke-zinc-800"
              />
            ))}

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
                  fill="url(#grad-visitas)"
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
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-zinc-900 dark:stroke-white"
            />
          </svg>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500">
        <span>{fechaCorta(serie[0]?.fecha)}</span>
        <span className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-sm bg-brand-600" /> Páginas vistas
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
  const punta = horas.reduce(
    (mejor, h) => (h.valor > mejor.valor ? h : mejor),
    horas[0] ?? { etiqueta: '', valor: 0 }
  );

  return (
    <div>
      <div className="flex items-end gap-1 h-32">
        {horas.map((h) => {
          const esPunta = h.valor > 0 && h.etiqueta === punta.etiqueta;
          return (
            <div
              key={h.etiqueta}
              className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
            >
              <div
                className={`w-full rounded-t min-h-px transition-colors ${
                  esPunta ? 'bg-amber-500' : 'bg-amber-500/35 dark:bg-amber-400/30'
                }`}
                style={{ height: `${(h.valor / maximo) * 100}%` }}
                title={`${h.etiqueta}:00 — ${h.valor} páginas vistas`}
              />
              {/* Sólo las horas pares: con 24 etiquetas se solapan. */}
              <span className="text-[9px] font-mono text-zinc-400">
                {Number(h.etiqueta) % 2 === 0 ? h.etiqueta : ''}
              </span>
            </div>
          );
        })}
      </div>

      {punta.valor > 0 && (
        <p className="mt-2 text-[11px] text-zinc-500">
          Hora punta:{' '}
          <strong className="text-amber-600 dark:text-amber-400">{punta.etiqueta}:00</strong> ·{' '}
          {punta.valor.toLocaleString('es-ES')} páginas vistas
        </p>
      )}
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
 * Nombre del país a partir del código ISO de la cabecera del servidor.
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
