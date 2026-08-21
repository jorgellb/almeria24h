import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search, Upload, Trash2, X, Loader2, AlertCircle, Check,
  Image as ImageIcon, Music, Video, FileText, Copy, MapPin, Sparkles, Crosshair, EyeOff, Undo2, Crop, Gauge, Wand2, RotateCcw, Archive, Copyright, CalendarClock, FileAudio, CheckSquare,
} from 'lucide-react';
import { prepararTanda, cuerpoDeSubida, resumir, type Preparado } from '../../lib/medios/subida';
import { POR_DEFECTO } from '../../lib/medios/procesar';
import { MARCA_POR_DEFECTO } from '../../lib/medios/marcaAgua';
import { rellenarArchivo, type AvanceRelleno } from '../../lib/medios/rellenar';
import { describirFoto } from '../../lib/medios/altCliente';
import { FAMILIAS_CROMATICAS } from '../../lib/medios/color';
import { LICENCIAS } from '../../lib/cms/mediosTipos';
import { posicionCss, RELACIONES, ETIQUETAS_RELACION, RECORTES_OFRECIDOS, mapearFoco, type NombreRelacion } from '../../lib/medios/recortes';
import {
  taparRegiones, ETIQUETAS_MODO, CONSEJO_MODO,
  type ModoTapado, type Region,
} from '../../lib/medios/difuminar';

/**
 * Archivo de medios: la misma rejilla sirve para gestionar y para elegir.
 *
 * Se escribió como un solo componente con dos modos en vez de dos componentes,
 * porque el 80 % —buscar, filtrar, paginar, subir, pintar la rejilla— es
 * idéntico. Con dos copias, cualquier mejora en la búsqueda habría que hacerla
 * dos veces y una de las dos se olvidaría.
 *
 *   modo="biblioteca"  la pestaña del panel: editar alt, borrar, ver usos
 *   modo="elegir"      el selector que abren el editor y la imagen destacada
 */

export interface Medio {
  ruta: string;
  huella?: string | null;
  colorHex?: string | null;
  colorFamilia?: string | null;
  foco?: { x: number; y: number } | null;
  ancho?: number | null;
  alto?: number | null;
  teniaGps?: boolean | null;
  transcripcion?: string | null;
  credito?: string | null;
  licencia?: string | null;
  licenciaCaduca?: string | null;
  url: string;
  nombre: string;
  bytes: number;
  modificado: string;
  tipo: string;
  esImagen: boolean;
  alt: string | null;
}

const CLASES = [
  { id: '', label: 'Todo' },
  { id: 'imagen', label: 'Imágenes' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Vídeo' },
  { id: 'documento', label: 'Documentos' },
];

/*
  El color con el que se pinta cada botón del filtro.

  Es una muestra representativa de la familia, elegida a mano, y no el color
  medio de las fotos que hay dentro: ese cambia cada vez que alguien sube algo,
  y un filtro cuyos botones cambian de color solos es imposible de aprender.
*/
const MUESTRA_COLOR: Record<string, string> = {
  rojo: '#c62828',
  naranja: '#ef6c00',
  tierra: '#a1887f',
  amarillo: '#f9a825',
  verde: '#2e7d32',
  cian: '#0097a7',
  azul: '#1565c0',
  violeta: '#6a1b9a',
  rosa: '#ad1457',
};

/**
 * La misma URL, con la fecha del fichero pegada detrás.
 *
 * Hace falta porque el volumen se sirve como `immutable` durante un año: es lo
 * correcto para un archivo que no cambia, y desde que se pueden tapar caras SÍ
 * cambia. Sin esto, sustituir una foto dejaba al navegador enseñando la versión
 * SIN TAPAR que tenía guardada, y quien acababa de difuminar una cara veía la
 * cara. El peor sitio posible para una caché.
 *
 * Sólo lo usa el panel. En la web pública las direcciones siguen limpias: son
 * las que van escritas dentro de las noticias y no pueden llevar cola.
 */
const conVersion = (url: string, modificado: string) => {
  const marca = Date.parse(modificado);
  return Number.isFinite(marca) ? `${url}?v=${marca}` : url;
};

const pesoLegible = (b: number) =>
  b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`;

const iconoDe = (tipo: string) => {
  if (tipo.startsWith('image/')) return <ImageIcon className="w-6 h-6" />;
  if (tipo.startsWith('audio/')) return <Music className="w-6 h-6" />;
  if (tipo.startsWith('video/')) return <Video className="w-6 h-6" />;
  return <FileText className="w-6 h-6" />;
};

interface Props {
  modo: 'biblioteca' | 'elegir';
  /** Sólo en modo elegir. Se llama al confirmar. */
  onElegir?: (medios: Medio[]) => void;
  /** Sólo en modo elegir: deja marcar varias. */
  multiple?: boolean;
  /** Restringe a un tipo, p. ej. 'imagen' para la imagen destacada. */
  soloClase?: string;
}

export const ArchivoMedios: React.FC<Props> = ({ modo, onElegir, multiple, soloClase }) => {
  const [medios, setMedios] = useState<Medio[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [clase, setClase] = useState(soloClase ?? '');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [abierta, setAbierta] = useState<Medio | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [color, setColor] = useState('');
  /* La tanda preparada, esperando el visto bueno. Mientras hay algo aquí, el
     panel enseña la revisión en vez de la rejilla. */
  const [tanda, setTanda] = useState<Preparado[] | null>(null);
  const [avance, setAvance] = useState<{ hechos: number; total: number } | null>(null);
  /* Los ficheros originales se guardan para poder volver a prepararlos si se
     activa la marca de agua: el blob procesado ya no sirve, porque marcar sobre
     algo ya recomprimido añade una segunda pérdida de calidad. */
  const [ficherosTanda, setFicherosTanda] = useState<File[]>([]);
  const [conMarca, setConMarca] = useState(false);
  /* Relleno del archivo: cuántas quedan sin medir y cómo va, si está en marcha. */
  /*
    Selección múltiple en la biblioteca.

    Va detrás de un interruptor y no siempre activa: en la biblioteca, pulsar una
    foto abre su ficha, que es lo que se hace el 95 % de las veces. Si pulsar
    empezara a seleccionar, cada visita al archivo obligaría a un clic de más
    para lo normal a cambio de ahorrarlo en lo raro.
  */
  const [seleccionando, setSeleccionando] = useState(false);
  const [verPapelera, setVerPapelera] = useState(false);
  const [sinMedir, setSinMedir] = useState<number | null>(null);
  const [relleno, setRelleno] = useState<AvanceRelleno | null>(null);
  const pararRelleno = useRef(false);
  const entrada = useRef<HTMLInputElement>(null);

  const POR_PAGINA = 48;

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const p = new URLSearchParams({
        pagina: String(pagina),
        porPagina: String(POR_PAGINA),
      });
      if (busqueda.trim()) p.set('q', busqueda.trim());
      if (clase) p.set('clase', clase);
      if (color) p.set('color', color);

      const r = await fetch(`/api/admin/medios?${p}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo cargar el archivo');
      setMedios(d.medios);
      setTotal(d.total);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, [pagina, busqueda, clase, color]);

  /* Cuántas fotos del archivo están sin medir. Se pregunta una vez al abrir:
     es el dato que decide si se enseña el aviso del relleno. */
  useEffect(() => {
    if (modo !== 'biblioteca') return;
    fetch('/api/admin/medios?cuantasSinMedir=1')
      .then((r) => r.json())
      .then((d) => setSinMedir(typeof d.pendientes === 'number' ? d.pendientes : null))
      .catch(() => setSinMedir(null));
  }, [modo]);

  const lanzarRelleno = useCallback(async () => {
    pararRelleno.current = false;
    setError(null);
    try {
      const fin = await rellenarArchivo(setRelleno, () => pararRelleno.current);
      setSinMedir(fin.pendientes);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRelleno(null);
    }
  }, [cargar]);

  /* La búsqueda espera a que se deje de teclear: si no, cada letra es una
     petición que recorre mil setecientos ficheros. */
  useEffect(() => {
    const t = setTimeout(cargar, busqueda ? 300 : 0);
    return () => clearTimeout(t);
  }, [cargar, busqueda]);

  useEffect(() => setPagina(1), [busqueda, clase, color]);

  /**
   * Soltar ficheros ya no sube: PREPARA.
   *
   * Todo pasa antes por el navegador —se gira, se reduce, se limpia y se
   * compara con el archivo— y lo que sale es un informe que hay que aprobar.
   * El paso de más existe por los dos avisos que sólo se pueden dar aquí: que
   * la foto ya está subida, y que lleva dentro coordenadas. Después de subir,
   * los dos llegan tarde.
   */
  const preparar = useCallback(async (ficheros: FileList | File[], marcar = conMarca) => {
    const lista = [...ficheros];
    if (lista.length === 0) return;

    setError(null);
    setFicherosTanda(lista);
    setAvance({ hechos: 0, total: lista.length });
    try {
      const preparados = await prepararTanda(
        lista,
        (hechos, total) => setAvance({ hechos, total }),
        marcar ? { ...POR_DEFECTO, marcaAgua: MARCA_POR_DEFECTO } : POR_DEFECTO
      );
      setTanda(preparados);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAvance(null);
    }
  }, [conMarca]);

  /* Activar o quitar la marca rehace la tanda desde los originales. Es más
     trabajo que estamparla encima, y es el único modo de que quitarla vuelva a
     dejar la foto como estaba. */
  const alternarMarca = useCallback((valor: boolean) => {
    setConMarca(valor);
    if (ficherosTanda.length > 0) void preparar(ficherosTanda, valor);
  }, [ficherosTanda, preparar]);

  /** Envía lo que haya quedado marcado en la revisión. */
  const confirmarSubida = useCallback(async () => {
    if (!tanda) return;
    const marcados = tanda.filter((t) => t.subir);
    if (marcados.length === 0) { setTanda(null); return; }

    setSubiendo(true);
    setError(null);
    try {
      const r = await fetch('/api/admin/medios', { method: 'POST', body: cuerpoDeSubida(tanda) });
      const d = await r.json();
      if (!r.ok && !d.subidos?.length) throw new Error(d.error ?? 'No se pudo subir');

      if (d.fallos?.length) {
        setError(
          `No se subieron ${d.fallos.length}: ` +
            d.fallos.map((f: { nombre: string; motivo: string }) => `${f.nombre} (${f.motivo})`).join('; ')
        );
      }
      setTanda(null);
      setBusqueda('');
      setPagina(1);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubiendo(false);
    }
  }, [tanda, cargar]);

  const marcar = (indice: number, valor: boolean) =>
    setTanda((previa) =>
      previa ? previa.map((t, i) => (i === indice ? { ...t, subir: valor } : t)) : previa
    );

  const alternar = (m: Medio) => {
    if (modo !== 'elegir' && !seleccionando) {
      setAbierta(m);
      return;
    }
    setMarcadas((previas) => {
      const copia = new Set(multiple || seleccionando ? previas : []);
      if (copia.has(m.ruta)) copia.delete(m.ruta);
      else copia.add(m.ruta);
      return copia;
    });
  };

  const confirmar = () => {
    const elegidas = medios.filter((m) => marcadas.has(m.ruta));
    onElegir?.(elegidas);
  };

  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  return (
    <div
      className="space-y-4"
      onDragOver={(e) => {
        e.preventDefault();
        setArrastrando(true);
      }}
      onDragLeave={() => setArrastrando(false)}
      onDrop={(e) => {
        e.preventDefault();
        setArrastrando(false);
        if (e.dataTransfer.files.length) preparar(e.dataTransfer.files);
      }}
    >
      {/* Buscador, filtros y subida */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o carpeta…"
            className="w-full pl-8 pr-2 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
          />
        </label>

        {!soloClase &&
          CLASES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setClase(c.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                clase === c.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {c.label}
            </button>
          ))}

        {/* Filtro por color dominante: lo pidió maquetación para encajar una
            foto con el diseño de la portada sin abrir miniaturas de una en una. */}
        {!soloClase && (clase === '' || clase === 'imagen') && (
          <div className="flex items-center gap-1.5">
            {/* Sin este rótulo son nueve puntos de colores que nadie sabe para
                qué sirven: la función existía y no la encontraba ni quien la
                había pedido. */}
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Color
            </span>
            {FAMILIAS_CROMATICAS.map((f) => (
              <button
                key={f}
                type="button"
                title={`Fotos donde predomina el ${f}`}
                aria-pressed={color === f}
                onClick={() => setColor(color === f ? '' : f)}
                className={`w-5 h-5 rounded-full border transition-all ${
                  color === f
                    ? 'ring-2 ring-offset-1 ring-brand-600 border-transparent scale-110'
                    : 'border-zinc-300 dark:border-zinc-600 hover:scale-110'
                }`}
                style={{ backgroundColor: MUESTRA_COLOR[f] }}
              >
                <span className="sr-only">{f}</span>
              </button>
            ))}
            {color && (
              <button
                type="button"
                onClick={() => setColor('')}
                className="ml-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                quitar
              </button>
            )}
          </div>
        )}

        <input
          ref={entrada}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && preparar(e.target.files)}
        />
        {modo === 'biblioteca' && !verPapelera && (
          <button
            type="button"
            onClick={() => {
              setSeleccionando((v) => !v);
              setMarcadas(new Set());
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors ${
              seleccionando
                ? 'bg-brand-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            <CheckSquare className="h-4 w-4" />
            Seleccionar
          </button>
        )}

        {modo === 'biblioteca' && (
          <button
            type="button"
            onClick={() => setVerPapelera((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors ${
              verPapelera
                ? 'bg-zinc-900 text-white dark:bg-zinc-200 dark:text-zinc-900'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            <Archive className="h-4 w-4" />
            Papelera
          </button>
        )}

        <button
          type="button"
          onClick={() => entrada.current?.click()}
          disabled={subiendo}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
        >
          {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Subir
        </button>
      </div>

      {arrastrando && (
        <p className="rounded-lg border-2 border-dashed border-brand-600 bg-brand-50 dark:bg-brand-950/30 py-6 text-center text-sm font-semibold text-brand-700 dark:text-brand-400">
          Suelta aquí los ficheros
        </p>
      )}

      {/*
        Aviso del archivo sin medir.

        Sale solo, sin que nadie lo busque, porque el problema que resuelve es
        invisible: las funciones de duplicados y de color están puestas y no
        encuentran nada, y sin este aviso pareceria que no funcionan en vez de
        que les falta el dato.
      */}
      {modo === 'biblioteca' && !relleno && sinMedir !== null && sinMedir > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 dark:border-amber-900 dark:bg-amber-950/40">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              {sinMedir} {sinMedir === 1 ? 'foto del archivo sin medir' : 'fotos del archivo sin medir'}
            </p>
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
              Hasta medirlas, el aviso de foto repetida no puede compararlas y la búsqueda
              por color no las encuentra. No se modifica ningún fichero.
            </p>
          </div>
          <button
            type="button"
            onClick={lanzarRelleno}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-700"
          >
            <Gauge className="h-4 w-4" /> Medir el archivo
          </button>
        </div>
      )}

      {relleno && (
        <div className="rounded-lg border border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
              Midiendo el archivo… {relleno.hechas} de {relleno.total}
              {relleno.fallidas > 0 && (
                <span className="text-amber-700 dark:text-amber-400">
                  · {relleno.fallidas} ilegibles
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => { pararRelleno.current = true; }}
              className="text-xs font-semibold text-zinc-500 underline underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              Parar
            </button>
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full bg-brand-600 transition-[width] duration-200"
              style={{ width: `${(relleno.hechas / Math.max(1, relleno.total)) * 100}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">
            Puedes parar cuando quieras: lo medido se guarda y la próxima vez sigue desde ahí.
          </p>
        </div>
      )}

      {modo === 'biblioteca' && !verPapelera && <AvisoLicencias />}

      {seleccionando && marcadas.size > 0 && (
        <AccionesEnTanda
          rutas={[...marcadas]}
          medios={medios.filter((m) => marcadas.has(m.ruta))}
          onTerminado={async () => {
            setMarcadas(new Set());
            await cargar();
          }}
          onCancelar={() => setMarcadas(new Set())}
        />
      )}

      {verPapelera && <PanelPapelera onRestaurado={cargar} />}

      {avance && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2.5">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
            Preparando en tu navegador… {avance.hechos} de {avance.total}
          </p>
          <div className="mt-2 h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-brand-600 transition-[width] duration-200"
              style={{ width: `${(avance.hechos / Math.max(1, avance.total)) * 100}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">
            Se reducen, se convierten y se les quitan los metadatos antes de salir de aquí.
          </p>
        </div>
      )}

      {tanda && (
        <RevisionTanda
          tanda={tanda}
          subiendo={subiendo}
          onMarcar={marcar}
          onConfirmar={confirmarSubida}
          onCancelar={() => { setTanda(null); setFicherosTanda([]); }}
          conMarca={conMarca}
          onAlternarMarca={alternarMarca}
        />
      )}

      {error && (
        <p className="flex items-start gap-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}

      <p className="text-xs text-zinc-500">
        {cargando ? 'Cargando…' : `${total} ${total === 1 ? 'fichero' : 'ficheros'}`}
        {marcadas.size > 0 && ` · ${marcadas.size} marcada${marcadas.size === 1 ? '' : 's'}`}
      </p>

      {/* Rejilla */}
      <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
        {medios.map((m) => {
          const marcada = marcadas.has(m.ruta);
          return (
            <li key={m.ruta}>
              <button
                type="button"
                onClick={() => alternar(m)}
                title={m.ruta}
                className={`group relative block w-full overflow-hidden rounded-lg border-2 transition-colors ${
                  marcada
                    ? 'border-brand-600'
                    : 'border-transparent hover:border-zinc-300 dark:hover:border-zinc-600'
                }`}
              >
                <span className="flex aspect-square items-center justify-center bg-zinc-100 dark:bg-zinc-800 text-zinc-400">
                  {m.esImagen ? (
                    <img
                      src={conVersion(m.url, m.modificado)}
                      alt={m.alt ?? ''}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    iconoDe(m.tipo)
                  )}
                </span>

                {marcada && (
                  <span className="absolute top-1 right-1 rounded-full bg-brand-600 p-1 text-white">
                    <Check className="w-3 h-3" />
                  </span>
                )}
                {/* Un aviso callado de que a esa imagen le falta el alt. */}
                {m.esImagen && !m.alt && (
                  <span className="absolute bottom-1 left-1 rounded bg-amber-500/90 px-1 text-[9px] font-bold text-white">
                    SIN ALT
                  </span>
                )}
              </button>
              <p className="mt-1 truncate text-[10px] text-zinc-500" title={m.nombre}>
                {m.nombre}
              </p>
            </li>
          );
        })}
      </ul>

      {!cargando && medios.length === 0 && (
        <p className="py-8 text-center text-sm text-zinc-500">
          No hay nada que coincida. Arrastra ficheros aquí para subirlos.
        </p>
      )}

      {paginas > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button
            type="button"
            onClick={() => setPagina((p) => Math.max(1, p - 1))}
            disabled={pagina === 1}
            className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="text-zinc-500">
            {pagina} de {paginas}
          </span>
          <button
            type="button"
            onClick={() => setPagina((p) => Math.min(paginas, p + 1))}
            disabled={pagina === paginas}
            className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      )}

      {modo === 'elegir' && (
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pt-3">
          <button
            type="button"
            onClick={confirmar}
            disabled={marcadas.size === 0}
            className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-bold hover:bg-brand-700 disabled:opacity-40"
          >
            Usar {marcadas.size > 1 ? `las ${marcadas.size}` : 'ésta'}
          </button>
        </div>
      )}

      {abierta && (
        <FichaMedio
          medio={abierta}
          onCerrar={() => setAbierta(null)}
          onCambio={() => {
            setAbierta(null);
            cargar();
          }}
          onRefrescar={cargar}
        />
      )}
    </div>
  );
};

/** Ficha de un fichero: vista previa, texto alternativo, uso y borrado. */
const FichaMedio: React.FC<{
  medio: Medio;
  onCerrar: () => void;
  onCambio: () => void;
  /** Refresca la rejilla SIN cerrar la ficha. Ver el comentario de `onHecho`. */
  onRefrescar: () => void;
}> = ({ medio, onCerrar, onCambio, onRefrescar }) => {
  const [alt, setAlt] = useState(medio.alt ?? '');
  const [foco, setFoco] = useState<{ x: number; y: number } | null>(medio.foco ?? null);
  /* Las dos herramientas comparten el sitio de la foto en vez de apilarse: la
     ficha ya se salía de la pantalla con una sola. */
  const [herramienta, setHerramienta] = useState<'encuadre' | 'recortar' | 'tapar'>('encuadre');
  const [describiendo, setDescribiendo] = useState(false);
  /* Cambia al sustituir la foto, para que el navegador no siga enseñando la
     versión sin tapar que tiene cacheada de hace un momento. */
  const [version, setVersion] = useState(0);
  const [usos, setUsos] = useState<number | null>(null);
  const [entradasQueLoUsan, setEntradasQueLoUsan] = useState<
    { id: number; slug: string; titulo: string; estado: string; comoApertura: boolean; enElCuerpo: boolean }[]
  >([]);
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /* El uso se pide al abrir la ficha y no al pintar la rejilla: son mil
     quinientas entradas por fichero y en la rejilla hay cuarenta y ocho. */
  useEffect(() => {
    fetch(`/api/admin/medios?usos=${encodeURIComponent(medio.ruta)}`)
      .then((r) => r.json())
      .then((d) => {
        setUsos(d.usos ?? 0);
        setEntradasQueLoUsan(Array.isArray(d.entradas) ? d.entradas : []);
      })
      .catch(() => setUsos(null));
  }, [medio.ruta]);

  const guardar = async () => {
    setEstado('guardando');
    setError(null);
    const r = await fetch('/api/admin/medios', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ruta: medio.ruta, alt }),
    });
    if (r.ok) setEstado('guardado');
    else {
      setError((await r.json()).error ?? 'No se pudo guardar');
      setEstado(null);
    }
  };

  /**
   * Marcar el punto de interés guarda al momento, sin botón.
   *
   * Es un gesto de puntería —se pincha en la cara de quien habla— y obligar a
   * confirmarlo después rompe el ritmo: se prueba un punto, se mira el recorte,
   * se corrige. Con un botón de por medio, nadie itera.
   *
   * Va en su propia petición y sin el `alt` a propósito: son dos campos que se
   * tocan en momentos distintos, y mandarlos juntos haría que encuadrar pisara
   * un texto alternativo que otro acabara de escribir.
   */
  const marcarFoco = async (nuevo: { x: number; y: number } | null) => {
    const previo = foco;
    setFoco(nuevo); // se pinta ya: la espera de red no debe notarse al apuntar
    const r = await fetch('/api/admin/medios', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ruta: medio.ruta, foco: nuevo }),
    });
    if (!r.ok) {
      setFoco(previo); // no se guardó: la interfaz no debe mentir sobre lo que hay
      setError((await r.json()).error ?? 'No se pudo guardar el encuadre');
    }
  };

  const borrar = async (forzar = false) => {
    setError(null);
    const r = await fetch('/api/admin/medios', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ruta: medio.ruta, forzar }),
    });
    if (r.ok) return onCambio();

    const d = await r.json();
    /*
      El 409 no es un error del programa: es el archivo diciendo que eso está
      publicado. Se ofrece forzar, con el número delante, en vez de callarlo.
    */
    if (r.status === 409 && window.confirm(`${d.error}\n\n¿Borrarlo de todas formas?`)) {
      return borrar(true);
    }
    setError(d.error ?? 'No se pudo borrar');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onCerrar}
    >
      <div
        /*
          Ancha de verdad. Con 672 px la foto salía a menos de 300 px de alto y
          había que apuntar a una cara del tamaño de una uña: para marcar el
          punto de interés valía a duras penas, y para encuadrar un rectángulo
          sobre una cara, no. El alto de la imagen va en unidades de pantalla
          (`vh`) y no en píxeles fijos, para que en un portátil pequeño la ficha
          siga cabiendo entera sin desplazarse.
        */
        className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl bg-white dark:bg-zinc-950 p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold break-all">{medio.nombre}</h3>
          <button type="button" onClick={onCerrar} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {medio.esImagen ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
              {([
                ['encuadre', 'Encuadre', Crosshair],
                ['recortar', 'Recortar', Crop],
                ['tapar', 'Tapar caras', EyeOff],
              ] as const).map(([id, etiqueta, Icono]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setHerramienta(id)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors ${
                    herramienta === id
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icono className="h-3.5 w-3.5" />
                  {etiqueta}
                </button>
              ))}
            </div>

            {herramienta === 'encuadre' ? (
              <SelectorEncuadre
                key={version}
                medio={medio}
                alt={alt}
                foco={foco}
                onMarcar={marcarFoco}
              />
            ) : herramienta === 'recortar' ? (
              <Recortador
                key={version}
                medio={{ ...medio, url: version ? `${medio.url}?v=${version}` : medio.url }}
                foco={foco}
                onHecho={(focoNuevo) => {
                  /*
                    El punto de interés se guarda RECOLOCADO, o se borra si se ha
                    quedado fuera de lo recortado. Sin esto seguiría apuntando a
                    la misma fracción de una foto que ya tiene otro marco, y los
                    recortes automáticos de la web saldrían mal semanas después
                    sin que nadie hubiera tocado nada.
                  */
                  void marcarFoco(focoNuevo);
                  setVersion((v) => v + 1);
                  setHerramienta('encuadre');
                  onRefrescar();
                }}
              />
            ) : (
              <Tapador
                key={version}
                medio={{ ...medio, url: version ? `${medio.url}?v=${version}` : medio.url }}
                onHecho={() => {
                  /*
                    La ficha se queda ABIERTA y enseñando el resultado.

                    `onCambio` cierra la ficha —lo usa el borrado, donde tiene
                    sentido porque ya no hay ficha que enseñar— y aquí sería lo
                    contrario de lo que hace falta: quien acaba de tapar una cara
                    necesita VER que ha quedado tapada, no volver a la rejilla y
                    tener que buscar la foto otra vez para comprobarlo.
                  */
                  setVersion((v) => v + 1);
                  setHerramienta('encuadre');
                  onRefrescar();
                }}
              />
            )}
          </div>
        ) : medio.tipo.startsWith('audio/') ? (
          <audio controls src={medio.url} className="w-full" />
        ) : medio.tipo.startsWith('video/') ? (
          <video controls src={medio.url} className="max-h-72 w-full rounded-lg" />
        ) : (
          <a href={medio.url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-600 underline">
            Abrir el fichero
          </a>
        )}

        <dl className="grid grid-cols-2 gap-2 text-xs text-zinc-500">
          <div><dt className="font-semibold">Ruta</dt><dd className="font-mono break-all">{medio.url}</dd></div>
          <div><dt className="font-semibold">Tamaño</dt><dd>{pesoLegible(medio.bytes)} · {medio.tipo}</dd></div>
        </dl>

        {medio.esImagen && (
          <label className="block">
            <span className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
                Texto alternativo
              </span>
              {/*
                Escribe un BORRADOR en el campo; no guarda nada. Un texto
                alternativo describe la foto a quien no la ve, y dar por buena la
                descripción de una máquina sin leerla es justo el descuido que
                este campo existe para evitar.

                Sale sólo en imágenes y sólo a petición: cada pulsación es una
                llamada al modelo, y eso se paga.
              */}
              <button
                type="button"
                disabled={describiendo}
                onClick={async () => {
                  setDescribiendo(true);
                  setError(null);
                  try {
                    setAlt(await describirFoto(medio.url));
                    setEstado(null);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setDescribiendo(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                {describiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                Proponer
              </button>
            </span>
            <input
              value={alt}
              onChange={(e) => {
                setAlt(e.target.value);
                setEstado(null);
              }}
              placeholder="Describe la foto para quien no la ve"
              className="mt-1 w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm"
            />
            <span className="mt-1 block text-[11px] text-zinc-500">
              Lo leen los lectores de pantalla y lo usa Google. Describe lo que se ve, sin empezar por «Foto de».
            </span>
          </label>
        )}

        {error && (
          <p className="flex items-start gap-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 px-3 py-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </p>
        )}

          {medio.tipo.startsWith('audio/') && (
            <PanelTranscripcion medio={medio} onGuardado={onRefrescar} />
          )}

          {medio.esImagen && <CamposDeCredito medio={medio} onGuardado={onRefrescar} />}

        {/*
          Dónde se usa, CON NOMBRE Y ENLACE.

          Antes esto era sólo un número, y un número no responde a la pregunta que
          se hace quien está mirando: si borro esta foto, ¿qué se rompe? Y el día
          que caduque la licencia de una de agencia, ¿en qué noticias está? Con el
          titular delante se puede ir a comprobarlo; con un 3, no.
        */}
        {entradasQueLoUsan.length > 0 && (
          <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
              Se usa en {usos} {usos === 1 ? 'entrada' : 'entradas'}
            </p>
            <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto">
              {entradasQueLoUsan.map((e) => (
                <li key={e.id} className="flex items-baseline gap-2 text-sm">
                  <a
                    href={`/entrada/${e.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={e.titulo}
                    className="min-w-0 flex-1 truncate font-medium text-zinc-700 underline-offset-2 hover:text-brand-600 hover:underline dark:text-zinc-300"
                  >
                    {e.titulo}
                  </a>
                  {/* Apertura y cuerpo no son lo mismo: quitar la de apertura deja la
                      noticia sin foto en portada y al compartirla. */}
                  {e.comoApertura && (
                    <span className="shrink-0 rounded bg-brand-600/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-700 dark:text-brand-400">
                      Apertura
                    </span>
                  )}
                  {e.estado !== 'publicada' && (
                    <span className="shrink-0 text-[10px] font-semibold uppercase text-zinc-400">
                      Borrador
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-3">
          <span className="text-xs text-zinc-500">
            {usos === null ? 'Comprobando dónde se usa…'
              : usos === 0 ? 'No se usa en ninguna entrada'
              : `Se usa en ${usos} ${usos === 1 ? 'entrada' : 'entradas'}`}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => borrar(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-4 h-4" /> Borrar
            </button>
            {medio.esImagen && (
              <button
                type="button"
                onClick={guardar}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-bold hover:bg-brand-700"
              >
                {estado === 'guardando' ? 'Guardando…' : estado === 'guardado' ? 'Guardado ✓' : 'Guardar'}
              </button>
            )}
          </span>
        </div>
      </div>
    </div>
  );
};

/** El mismo archivo, en una ventana, para elegir desde otro sitio. */
export const ModalMedios: React.FC<{
  titulo?: string;
  soloClase?: string;
  multiple?: boolean;
  onElegir: (medios: Medio[]) => void;
  onCerrar: () => void;
}> = ({ titulo = 'Elegir del archivo', soloClase, multiple, onElegir, onCerrar }) => (
  <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 overflow-y-auto" onClick={onCerrar}>
    <div
      className="my-8 w-full max-w-5xl rounded-xl bg-white dark:bg-zinc-950 p-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-bold">{titulo}</h3>
        <button type="button" onClick={onCerrar} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
          <X className="w-5 h-5" />
        </button>
      </div>
      <ArchivoMedios modo="elegir" soloClase={soloClase} multiple={multiple} onElegir={onElegir} />
    </div>
  </div>
);


/**
 * La revisión previa a subir.
 *
 * Es la pantalla que justifica todo lo anterior. Enseña lo que se ha ganado —el
 * peso que se ha quitado— y, sobre todo, las dos cosas que hay que decidir
 * ANTES de publicar y no después: que una foto ya está en el archivo, y que otra
 * traía dentro las coordenadas de donde se hizo.
 *
 * Los duplicados llegan desmarcados y todo lo demás marcado. La idea es que
 * pulsar «Subir» sin leer nada haga lo correcto, y que llevar la contraria
 * cueste un clic: quien de verdad quiera subir la repetida, puede.
 */
const RevisionTanda: React.FC<{
  tanda: Preparado[];
  subiendo: boolean;
  onMarcar: (indice: number, valor: boolean) => void;
  onConfirmar: () => void;
  onCancelar: () => void;
  conMarca: boolean;
  onAlternarMarca: (valor: boolean) => void;
}> = ({ tanda, subiendo, onMarcar, onConfirmar, onCancelar, conMarca, onAlternarMarca }) => {
  const r = resumir(tanda);

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <p className="text-sm font-semibold">
            {r.marcados} de {r.total} {r.total === 1 ? 'fichero listo' : 'ficheros listos'} para subir
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {r.bytesAntes > 0 && (
              <>
                {pesoLegible(r.bytesAntes)} → {pesoLegible(r.bytesDespues)}
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {' '}({(r.ahorro * 100).toFixed(0)} % menos)
                </span>
              </>
            )}
            {r.conDatos > 0 && ` · ${r.conDatos} con metadatos retirados`}
            {r.duplicados > 0 && ` · ${r.duplicados} ya en el archivo`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tanda.some((t) => t.procesado) && (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none mr-1">
              <input
                type="checkbox"
                checked={conMarca}
                disabled={subiendo}
                onChange={(e) => onAlternarMarca(e.target.checked)}
                className="w-3.5 h-3.5 accent-brand-600"
              />
              Marca de agua
            </label>
          )}
          <button
            type="button"
            onClick={onCancelar}
            disabled={subiendo}
            className="px-3 py-1.5 rounded-lg text-sm font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            Descartar
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={subiendo || r.marcados === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
          >
            {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Subir {r.marcados > 0 ? r.marcados : ''}
          </button>
        </div>
      </div>

      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[26rem] overflow-y-auto">
        {tanda.map((t, i) => (
          <FilaRevision key={`${t.original.name}-${i}`} preparado={t} onMarcar={(v) => onMarcar(i, v)} />
        ))}
      </ul>
    </div>
  );
};

const FilaRevision: React.FC<{ preparado: Preparado; onMarcar: (v: boolean) => void }> = ({
  preparado,
  onMarcar,
}) => {
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);

  /* La miniatura sale del blob YA PROCESADO, no del original: así se ve lo que
     de verdad se va a subir, girado y recortado incluidos. */
  useEffect(() => {
    const blob = preparado.procesado?.blob;
    if (!blob || !blob.type.startsWith('image/')) return;
    const url = URL.createObjectURL(blob);
    setVistaPrevia(url);
    // Sin esto, cada tanda deja en memoria una copia de cada foto.
    return () => URL.revokeObjectURL(url);
  }, [preparado.procesado]);

  const p = preparado.procesado;

  return (
    <li className="flex items-start gap-3 px-3.5 py-2.5">
      <input
        type="checkbox"
        checked={preparado.subir}
        onChange={(e) => onMarcar(e.target.checked)}
        className="mt-1 w-4 h-4 accent-brand-600 shrink-0"
        aria-label={`Subir ${preparado.original.name}`}
      />

      <div className="w-12 h-12 rounded-md bg-zinc-100 dark:bg-zinc-800 shrink-0 overflow-hidden grid place-items-center">
        {vistaPrevia ? (
          <img src={vistaPrevia} alt="" className="w-full h-full object-cover" />
        ) : (
          <FileText className="w-5 h-5 text-zinc-400" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{p?.nombre ?? preparado.original.name}</p>

        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {p ? (
            <>
              {pesoLegible(p.bytesOriginales)} → {pesoLegible(p.bytes)}
              {p.ahorro > 0.02 && (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {' '}−{(p.ahorro * 100).toFixed(0)} %
                </span>
              )}
              {' · '}{p.ancho}×{p.alto}
            </>
          ) : preparado.motivo ? (
            <span className="text-amber-700 dark:text-amber-500">
              se subirá sin procesar: {preparado.motivo}
            </span>
          ) : (
            <>{pesoLegible(preparado.original.size)} · se sube tal cual</>
          )}
        </p>

        {preparado.duplicadoDe && (
          <p className="mt-1 inline-flex items-start gap-1.5 text-xs rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-2 py-1">
            <Copy className="w-3.5 h-3.5 shrink-0 mt-px" />
            <span>
              Ya está en el archivo como <b className="font-semibold">{preparado.duplicadoDe}</b>
              {preparado.distancia === 0 ? ' (idéntica)' : ' (prácticamente igual)'}. Márcala si
              aun así quieres subirla.
            </span>
          </p>
        )}

        {preparado.llevabaDatos && (
          <p className="mt-1 inline-flex items-start gap-1.5 text-xs rounded-md bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 px-2 py-1">
            {p?.exif.gps ? <MapPin className="w-3.5 h-3.5 shrink-0 mt-px" /> : <Sparkles className="w-3.5 h-3.5 shrink-0 mt-px" />}
            <span>
              {p?.exif.gps
                ? `Traía las coordenadas del sitio donde se hizo (${p.exif.gps.latitud.toFixed(4)}, ${p.exif.gps.longitud.toFixed(4)})`
                : `Traía datos de la cámara${p?.exif.camara ? ` (${p.exif.camara})` : ''}`}
              . Se han quitado: no salen de este navegador.
            </span>
          </p>
        )}
      </div>

      {p?.color && (
        <span
          title={`Color dominante: ${p.color.familia}`}
          className="mt-1 w-4 h-4 rounded-full border border-zinc-300 dark:border-zinc-600 shrink-0"
          style={{ backgroundColor: p.color.hex }}
        />
      )}
    </li>
  );
};


/**
 * Dónde está lo que importa de la foto.
 *
 * Sustituye al recorte desde el centro, que es lo que hace todo el mundo y lo
 * que deja fuera al alcalde que está hablando en un lado. Se pincha en la cara
 * —o en el balón, o en la pancarta— y de ese punto salen TODOS los encuadres:
 * el 16:9 de la portada, el cuadrado de Instagram y el vertical de una historia.
 *
 * Las miniaturas de debajo son lo que hace que se entienda sin explicarlo. No
 * son adorno: enseñan el resultado de los tres recortes a la vez, así que se ve
 * de un golpe si el punto está bien puesto o si en el vertical se corta una
 * cabeza. Sin ellas habría que publicar para descubrirlo.
 *
 * Y no se genera ningún fichero: la web pública aplica el mismo punto con
 * `object-position` (ver `recortes.ts`), así que el encuadre sigue siendo
 * correcto el día que cambien las proporciones del diseño.
 */
const SelectorEncuadre: React.FC<{
  medio: Medio;
  alt: string;
  foco: { x: number; y: number } | null;
  onMarcar: (foco: { x: number; y: number } | null) => void;
}> = ({ medio, alt, foco, onMarcar }) => {
  const marco = useRef<HTMLButtonElement>(null);

  const apuntar = (clienteX: number, clienteY: number) => {
    const caja = marco.current?.getBoundingClientRect();
    if (!caja || caja.width === 0 || caja.height === 0) return;
    onMarcar({
      x: Math.min(1, Math.max(0, (clienteX - caja.left) / caja.width)),
      y: Math.min(1, Math.max(0, (clienteY - caja.top) / caja.height)),
    });
  };

  /* Con el teclado se mueve de dos en dos por ciento: es la precisión con la
     que se ajusta un encuadre, y sin esto el selector sólo existe para quien
     puede usar un ratón. */
  const conTeclado = (e: React.KeyboardEvent) => {
    const paso = e.shiftKey ? 0.1 : 0.02;
    const actual = foco ?? { x: 0.5, y: 0.5 };
    const mover: Record<string, [number, number]> = {
      ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso],
    };
    const delta = mover[e.key];
    if (!delta) return;
    e.preventDefault();
    onMarcar({
      x: Math.min(1, Math.max(0, actual.x + delta[0])),
      y: Math.min(1, Math.max(0, actual.y + delta[1])),
    });
  };

  const posicion = posicionCss(foco);

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Punto de interés
        </h4>
        {foco && (
          <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
            Guardado
          </span>
        )}
      </div>

      {/*
        EL MARCO SE CIÑE A LA FOTO, sin franjas.

        Antes el <img> ocupaba todo el ancho con `object-contain`, así que con
        una foto apaisada dentro de un hueco más apaisado todavía quedaban 121 px
        de franja gris a cada lado —medido—. Y como las coordenadas se calculan
        en fracciones del marco, una fracción del marco NO era la misma fracción
        de la foto: el punto que se marcaba y las zonas que se tapaban salían
        DESPLAZADAS, tanto más cuanto más lejos del centro.

        Se puede corregir con matemáticas, restando las franjas en cada cálculo.
        Sale más barato quitarlas: si el marco mide exactamente lo que la foto,
        una fracción del marco es una fracción de la foto por construcción, y no
        hay conversión que se pueda olvidar en la siguiente herramienta.
      */}
      <div className="flex justify-center overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
      <button
        ref={marco}
        type="button"
        onClick={(e) => apuntar(e.clientX, e.clientY)}
        onKeyDown={conTeclado}
        aria-label="Marcar el punto de interés de la fotografía"
        /*
          `min-h-32` no es estética: sin altura mínima, una foto que no carga
          —un fichero que ya no está en el volumen, la red a medias— deja el
          <img> con altura cero, y con `object-contain` eso colapsa el botón
          entero. El selector desaparece de la página sin dejar rastro, y quien
          lo mira no ve un error: ve que no hay encuadre que marcar.

          Se descubrió probándolo contra un servidor que no servía el volumen,
          que es exactamente lo que le pasa a un fichero borrado a mano.
        */
        className="relative block cursor-crosshair focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand-600"
      >
        <img src={medio.url} alt={alt} className="block max-h-[52vh] max-w-full w-auto pointer-events-none" />

        {/* Sin esto, la foto no se distingue de una vista previa cualquiera y
            nadie descubre que es pinchable. La pista se va en cuanto se marca. */}
        {!foco && (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2 text-left text-xs font-semibold text-white">
            Pincha en la cara o en lo que no puede quedar fuera al recortar
          </span>
        )}

        {foco && (
          <span
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${foco.x * 100}%`, top: `${foco.y * 100}%` }}
          >
            {/* Doble aro, claro sobre oscuro: una marca de un solo color
                desaparece en cuanto la foto tiene ese color debajo. */}
            <span className="block w-6 h-6 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,.55)]" />
          </span>
        )}
      </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* La instrucción principal va sobre la foto; aquí sólo lo que allí no
            cabe. Estaban las dos y se leía el mismo aviso dos veces seguidas. */}
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {foco
            ? 'Pincha otra vez para moverlo, o afina con las flechas del teclado.'
            : 'También puedes colocarlo con las flechas del teclado.'}
        </p>
        {foco && (
          <button
            type="button"
            onClick={() => onMarcar(null)}
            className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 underline underline-offset-2"
          >
            Volver al centro
          </button>
        )}
      </div>

      {/*
        Alto FIJO y ancho derivado de la proporción, no al revés.

        Antes cada vista previa ocupaba el ancho de su columna y el alto salía de
        la proporción: la vertical 9:16 se iba a 355 px y se comía la ficha
        entera, dejando el texto alternativo y el botón de borrar fuera de
        pantalla. Se vio en cuanto se miró una captura, no leyendo el código.
      */}
      <div className="flex flex-wrap items-start justify-center gap-3">
        {(['portada', 'cuadrado', 'vertical'] as NombreRelacion[]).map((nombre) => (
          <figure key={nombre} className="space-y-1">
            <div
              className="h-20 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-900"
              style={{ aspectRatio: String(RELACIONES[nombre]) }}
            >
              <img
                src={medio.url}
                alt=""
                className="w-full h-full object-cover"
                style={{ objectPosition: posicion }}
              />
            </div>
            <figcaption className="text-[10px] text-center text-zinc-500 dark:text-zinc-400">
              {ETIQUETAS_RELACION[nombre]}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
};


/**
 * Tapar caras, matrículas y lo que no deba publicarse.
 *
 * Se dibujan rectángulos arrastrando sobre la foto y se aplican. Lo que se
 * guarda ES la foto tapada, en su misma dirección: no se deja una copia sin
 * tapar, porque tenerla en el volumen significa que sigue publicada y a un clic
 * de quien sepa la ruta. Por eso el botón avisa de que no se puede deshacer.
 *
 * Lo marca una persona. La detección automática vendrá a PROPONER regiones, no a
 * decidirlas: en una foto de clase con treinta niños, un detector que acierte el
 * 95 % se deja uno, y quien mire la pantalla verá caras tapadas y dará por hecho
 * que están todas.
 */
const Tapador: React.FC<{
  medio: Medio;
  onHecho: () => void;
}> = ({ medio, onHecho }) => {
  const [regiones, setRegiones] = useState<Region[]>([]);
  const [modo, setModo] = useState<ModoTapado>('desenfoque');
  const [dibujando, setDibujando] = useState<Region | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const marco = useRef<HTMLDivElement>(null);

  const puntoRelativo = (e: React.PointerEvent) => {
    const caja = marco.current?.getBoundingClientRect();
    if (!caja || caja.width === 0 || caja.height === 0) return null;
    return {
      x: Math.min(1, Math.max(0, (e.clientX - caja.left) / caja.width)),
      y: Math.min(1, Math.max(0, (e.clientY - caja.top) / caja.height)),
    };
  };

  const inicio = useRef<{ x: number; y: number } | null>(null);

  const empezar = (e: React.PointerEvent) => {
    const p = puntoRelativo(e);
    if (!p) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    inicio.current = p;
    setDibujando({ x: p.x, y: p.y, ancho: 0, alto: 0 });
  };

  const mover = (e: React.PointerEvent) => {
    if (!inicio.current) return;
    const p = puntoRelativo(e);
    if (!p) return;
    setDibujando({
      x: Math.min(inicio.current.x, p.x),
      y: Math.min(inicio.current.y, p.y),
      ancho: Math.abs(p.x - inicio.current.x),
      alto: Math.abs(p.y - inicio.current.y),
    });
  };

  const soltar = () => {
    /* Un rectángulo diminuto es un clic sin querer, no una región: se descarta
       en vez de dejar una mancha de dos píxeles que nadie ve y que confunde. */
    if (dibujando && dibujando.ancho > 0.02 && dibujando.alto > 0.02) {
      setRegiones((previas) => [...previas, dibujando]);
    }
    inicio.current = null;
    setDibujando(null);
  };

  const aplicar = async () => {
    if (regiones.length === 0) return;
    setGuardando(true);
    setError(null);
    try {
      /* Se parte del fichero ORIGINAL, no de lo que se ve en pantalla: lo de
         pantalla está reducido a lo que cabe en la ficha, y guardar eso
         reemplazaría la foto por una miniatura. */
      const blob = await (await fetch(medio.url)).blob();
      const bitmap = await createImageBitmap(blob);
      const lienzo = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = lienzo.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();

      const hechas = taparRegiones(ctx, lienzo.width, lienzo.height, regiones, modo);
      if (hechas === 0) throw new Error('No se pudo aplicar ninguna región.');

      /* Se guarda en el formato que ya tenía: cambiarlo aquí rompería el enlace,
         que lleva la extensión dentro. */
      const salida = await lienzo.convertToBlob({
        type: medio.tipo === 'image/png' ? 'image/png' : 'image/jpeg',
        quality: 0.92,
      });

      const cuerpo = new FormData();
      cuerpo.append('archivo', new File([salida], medio.nombre, { type: salida.type }));
      cuerpo.append('reemplazar', medio.ruta);

      const r = await fetch('/api/admin/medios', { method: 'POST', body: cuerpo });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar');

      onHecho();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const pintadas = dibujando ? [...regiones, dibujando] : regiones;

  return (
    <div className="space-y-2.5">
      <div className="flex justify-center overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
      <div
        ref={marco}
        onPointerDown={empezar}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        /* Ceñido a la foto, sin franjas: ver el comentario de SelectorEncuadre
           sobre por qué esto no es cosmética sino corrección de coordenadas. */
        className="relative block cursor-crosshair select-none touch-none"
      >
        <img src={medio.url} alt="" draggable={false} className="block max-h-[52vh] max-w-full w-auto pointer-events-none" />

        {pintadas.map((r, i) => {
          const enCurso = dibujando !== null && i === pintadas.length - 1;
          return (
            <span
              key={i}
              className="pointer-events-none absolute border-2 border-amber-400 bg-amber-400/25"
              style={{
                left: `${r.x * 100}%`, top: `${r.y * 100}%`,
                width: `${r.ancho * 100}%`, height: `${r.alto * 100}%`,
              }}
            >
              {/*
                Un aspa por región, y no sólo «quitar la última».

                Con una sola forma de deshacer, corregir la primera de cinco
                zonas obligaba a borrar las cuatro buenas de detrás. En una foto
                de grupo se marcan seis o siete y siempre hay una que se queda
                corta: es el caso normal, no el raro.

                `stopPropagation` en el pointerdown es imprescindible: sin él, el
                mismo gesto que pulsa el aspa empieza a dibujar un rectángulo
                nuevo encima del que se acaba de quitar.
              */}
              {!enCurso && (
                <button
                  type="button"
                  aria-label={`Quitar la zona ${i + 1}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setRegiones((previas) => previas.filter((_, j) => j !== i));
                  }}
                  className="pointer-events-auto absolute -right-2.5 -top-2.5 grid h-6 w-6 place-items-center rounded-full bg-zinc-900 text-white shadow-md ring-2 ring-white transition-colors hover:bg-red-600 dark:ring-zinc-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="pointer-events-none absolute left-1 top-1 rounded bg-amber-400 px-1 text-[10px] font-bold text-zinc-900">
                {i + 1}
              </span>
            </span>
          );
        })}

        {regiones.length === 0 && !dibujando && (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2 text-left text-xs font-semibold text-white">
            Arrastra sobre cada cara o matrícula que haya que tapar
          </span>
        )}

        {regiones.length > 0 && !dibujando && (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2 text-left text-xs font-medium text-white">
            Pulsa la ✕ de una zona para quitarla. Sigue arrastrando para añadir más.
          </span>
        )}
      </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(Object.keys(ETIQUETAS_MODO) as ModoTapado[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModo(m)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              modo === m
                ? 'bg-brand-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
            }`}
          >
            {ETIQUETAS_MODO[m]}
          </button>
        ))}
        {regiones.length > 0 && (
          <div className="ml-auto flex items-center gap-3">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {regiones.length} {regiones.length === 1 ? 'zona marcada' : 'zonas marcadas'}
            </span>
            <button
              type="button"
              onClick={() => setRegiones((p) => p.slice(0, -1))}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            >
              <Undo2 className="h-3.5 w-3.5" /> Deshacer
            </button>
            <button
              type="button"
              onClick={() => setRegiones([])}
              className="text-xs font-semibold text-zinc-500 underline underline-offset-2 hover:text-red-600"
            >
              Quitar todas
            </button>
          </div>
        )}
      </div>

      {/* El consejo cambia con el modo porque la elección NO es estética: el
          pixelado de un texto se puede deshacer. Ver difuminar.ts. */}
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{CONSEJO_MODO[modo]}</p>

      {error && (
        <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <button
        type="button"
        onClick={aplicar}
        disabled={regiones.length === 0 || guardando}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-40"
      >
        {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <EyeOff className="h-4 w-4" />}
        {regiones.length === 0
          ? 'Marca al menos una zona'
          : `Tapar ${regiones.length} ${regiones.length === 1 ? 'zona' : 'zonas'} y sustituir la foto`}
      </button>
      <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
        Sustituye la foto original y no se puede deshacer. No se guarda copia sin tapar:
        tenerla en el servidor sería dejarla publicada.
      </p>
    </div>
  );
};


/**
 * Recortar la foto de verdad.
 *
 * Es distinto del punto de interés, y la diferencia costaba de ver: el punto NO
 * recorta nada, sólo dice por dónde debe recortar la web cuando le hace falta un
 * cuadrado o un vertical. Aquí se corta el fichero: lo que quede fuera, se va.
 *
 * Las dos cosas conviven porque resuelven problemas distintos. El punto arregla
 * los recortes automáticos de todas las pantallas a la vez; el recorte arregla
 * una foto concreta que trae de más —una farola en el borde, medio coche, un
 * espacio muerto que resta fuerza al encuadre—.
 *
 * Al recortar se RECOLOCA el punto de interés, porque está guardado en
 * proporción y al cambiar el marco pasaría a señalar otra cosa. Si se queda
 * fuera de lo recortado se borra: un punto que no señala nada es peor que
 * ninguno, porque a falta de punto se usa el centro, que al menos es razonable.
 */
const Recortador: React.FC<{
  medio: Medio;
  foco: { x: number; y: number } | null;
  onHecho: (focoNuevo: { x: number; y: number } | null) => void;
}> = ({ medio, foco, onHecho }) => {
  const [recorte, setRecorte] = useState<Region | null>(null);
  const [relacion, setRelacion] = useState<string>('libre');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const marco = useRef<HTMLDivElement>(null);
  const inicio = useRef<{ x: number; y: number } | null>(null);

  const proporcion = RECORTES_OFRECIDOS.find((r) => r.id === relacion)?.relacion ?? null;

  const punto = (e: React.PointerEvent) => {
    const caja = marco.current?.getBoundingClientRect();
    if (!caja || caja.width === 0 || caja.height === 0) return null;
    return {
      x: Math.min(1, Math.max(0, (e.clientX - caja.left) / caja.width)),
      y: Math.min(1, Math.max(0, (e.clientY - caja.top) / caja.height)),
      caja,
    };
  };

  const empezar = (e: React.PointerEvent) => {
    const p = punto(e);
    if (!p) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    inicio.current = { x: p.x, y: p.y };
    setRecorte({ x: p.x, y: p.y, ancho: 0, alto: 0 });
  };

  const mover = (e: React.PointerEvent) => {
    if (!inicio.current) return;
    const p = punto(e);
    if (!p) return;

    let ancho = Math.abs(p.x - inicio.current.x);
    let alto = Math.abs(p.y - inicio.current.y);

    /*
      Con proporción fija manda el lado que más se ha arrastrado, y el otro se
      calcula. Hay que pasar por PÍXELES: la proporción es del rectángulo real
      de la foto, y las coordenadas van en fracciones de un marco que casi nunca
      es cuadrado. Calculándolo en fracciones, un 16:9 salía deformado según lo
      apaisada que fuera la foto.
    */
    if (proporcion) {
      const anchoPx = ancho * p.caja.width;
      const altoPx = alto * p.caja.height;
      if (anchoPx / proporcion >= altoPx) {
        alto = (anchoPx / proporcion) / p.caja.height;
      } else {
        ancho = (altoPx * proporcion) / p.caja.width;
      }
    }

    const x = p.x < inicio.current.x ? Math.max(0, inicio.current.x - ancho) : inicio.current.x;
    const y = p.y < inicio.current.y ? Math.max(0, inicio.current.y - alto) : inicio.current.y;

    setRecorte({
      x,
      y,
      ancho: Math.min(ancho, 1 - x),
      alto: Math.min(alto, 1 - y),
    });
  };

  const soltar = () => {
    inicio.current = null;
    setRecorte((r) => (r && r.ancho > 0.03 && r.alto > 0.03 ? r : null));
  };

  const aplicar = async () => {
    if (!recorte) return;
    setGuardando(true);
    setError(null);
    try {
      const blob = await (await fetch(medio.url)).blob();
      const bitmap = await createImageBitmap(blob);

      const sx = Math.round(recorte.x * bitmap.width);
      const sy = Math.round(recorte.y * bitmap.height);
      const sw = Math.max(1, Math.round(recorte.ancho * bitmap.width));
      const sh = Math.max(1, Math.round(recorte.alto * bitmap.height));

      const lienzo = new OffscreenCanvas(sw, sh);
      const ctx = lienzo.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
      bitmap.close();

      const salida = await lienzo.convertToBlob({
        type: medio.tipo === 'image/png' ? 'image/png' : 'image/jpeg',
        quality: 0.92,
      });

      const cuerpo = new FormData();
      cuerpo.append('archivo', new File([salida], medio.nombre, { type: salida.type }));
      cuerpo.append('reemplazar', medio.ruta);

      const r = await fetch('/api/admin/medios', { method: 'POST', body: cuerpo });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar');

      onHecho(mapearFoco(foco, recorte));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex justify-center overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
      <div
        ref={marco}
        onPointerDown={empezar}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        /* Ceñido a la foto, sin franjas: ver el comentario de SelectorEncuadre
           sobre por qué esto no es cosmética sino corrección de coordenadas. */
        className="relative block cursor-crosshair select-none touch-none"
      >
        <img src={medio.url} alt="" draggable={false} className="block max-h-[52vh] max-w-full w-auto pointer-events-none" />

        {recorte && (
          <>
            {/*
              Lo de fuera se oscurece con cuatro paños en vez de con un recuadro
              y `box-shadow`: así el borde del recorte queda nítido y se ve
              exactamente por dónde va a cortar, que es lo único que se mira.
            */}
            <span className="pointer-events-none absolute inset-x-0 top-0 bg-black/55" style={{ height: `${recorte.y * 100}%` }} />
            <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/55" style={{ height: `${(1 - recorte.y - recorte.alto) * 100}%` }} />
            <span className="pointer-events-none absolute left-0 bg-black/55" style={{ top: `${recorte.y * 100}%`, height: `${recorte.alto * 100}%`, width: `${recorte.x * 100}%` }} />
            <span className="pointer-events-none absolute right-0 bg-black/55" style={{ top: `${recorte.y * 100}%`, height: `${recorte.alto * 100}%`, width: `${(1 - recorte.x - recorte.ancho) * 100}%` }} />
            <span
              className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.5)]"
              style={{ left: `${recorte.x * 100}%`, top: `${recorte.y * 100}%`, width: `${recorte.ancho * 100}%`, height: `${recorte.alto * 100}%` }}
            />
          </>
        )}

        {!recorte && (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2 text-left text-xs font-semibold text-white">
            Arrastra para elegir lo que se queda. El resto se corta.
          </span>
        )}
      </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {RECORTES_OFRECIDOS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => { setRelacion(r.id); setRecorte(null); }}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              relacion === r.id
                ? 'bg-brand-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
            }`}
          >
            {r.etiqueta}
          </button>
        ))}
        {recorte && (
          <button
            type="button"
            onClick={() => setRecorte(null)}
            className="ml-auto text-xs font-semibold text-zinc-500 underline underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-200"
          >
            Empezar de nuevo
          </button>
        )}
      </div>

      {error && (
        <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <button
        type="button"
        onClick={aplicar}
        disabled={!recorte || guardando}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-40"
      >
        {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crop className="h-4 w-4" />}
        {recorte ? 'Recortar y sustituir la foto' : 'Arrastra sobre la foto para recortar'}
      </button>
      <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
        Sustituye la foto original y no se puede deshacer. Lo que quede fuera se pierde.
      </p>
    </div>
  );
};


/**
 * La papelera del archivo.
 *
 * Borrar dejó de ser definitivo: el fichero se aparta a una carpeta oculta del
 * volumen, donde ya no se sirve pero sigue existiendo. Esta vista es la otra
 * mitad de eso —sin ella, lo apartado sería lo mismo que borrado, sólo que
 * ocupando disco—.
 *
 * Se enseñan los días que le quedan a cada uno. Es el dato que decide: quien
 * duda si restaurar algo necesita saber si tiene un mes o le quedan dos días.
 */
const PanelPapelera: React.FC<{ onRestaurado: () => void }> = ({ onRestaurado }) => {
  const [lista, setLista] = useState<
    { archivo: string; rutaOriginal: string; borradoEn: string; borradoPor: string | null; diasRestantes: number }[]
  >([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restaurando, setRestaurando] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    try {
      const r = await fetch('/api/admin/medios?papelera=1');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo leer la papelera');
      setLista(d.papelera ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const restaurar = async (archivo: string) => {
    setRestaurando(archivo);
    setError(null);
    try {
      const r = await fetch('/api/admin/medios', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurar: archivo }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo restaurar');
      await recargar();
      onRestaurado();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRestaurando(null);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800">
      <div className="border-b border-zinc-200 px-3.5 py-3 dark:border-zinc-800">
        <p className="text-sm font-semibold">Papelera</p>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Lo borrado se guarda 30 días y no se sirve mientras tanto. Pasado ese plazo se
          tira de verdad.
        </p>
      </div>

      {error && (
        <p className="flex items-start gap-2 px-3.5 py-2 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {cargando ? (
        <p className="flex items-center gap-2 px-3.5 py-6 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : lista.length === 0 ? (
        <p className="px-3.5 py-6 text-center text-sm text-zinc-500">
          La papelera está vacía.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {lista.map((x) => (
            <li key={x.archivo} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={x.rutaOriginal}>
                  {x.rutaOriginal}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {new Date(x.borradoEn).toLocaleDateString('es-ES', {
                    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
                  })}
                  {x.borradoPor && ` · ${x.borradoPor}`}
                  {' · '}
                  <span className={x.diasRestantes <= 3 ? 'font-semibold text-amber-700 dark:text-amber-400' : ''}>
                    {x.diasRestantes === 0
                      ? 'se tira hoy'
                      : `${x.diasRestantes} ${x.diasRestantes === 1 ? 'día' : 'días'} para tirarse`}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => restaurar(x.archivo)}
                disabled={restaurando === x.archivo}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                {restaurando === x.archivo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                Restaurar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/**
 * Crédito y condiciones de uso de una foto.
 *
 * Publicar una foto de agencia sin crédito no es un descuido de estilo: es
 * incumplir el contrato que la trajo. Y una licencia vencida es una foto que hay
 * que retirar aunque siga en el archivo. Hasta ahora no había dónde anotar ni
 * una cosa ni la otra.
 *
 * La fecha sólo aparece cuando el tipo de licencia caduca. Pedirla para una foto
 * propia llenaría el archivo de fechas que no significan nada, y el aviso de
 * caducidad vale justo por lo raro que es.
 */
const CamposDeCredito: React.FC<{ medio: Medio; onGuardado: () => void }> = ({
  medio,
  onGuardado,
}) => {
  const [credito, setCredito] = useState(medio.credito ?? '');
  const [licencia, setLicencia] = useState(medio.licencia ?? '');
  const [caduca, setCaduca] = useState(medio.licenciaCaduca ?? '');
  const [estado, setEstado] = useState<string | null>(null);

  const caducable = Boolean(licencia && LICENCIAS[licencia]?.caduca);

  const guardar = async (cambios: Partial<{ credito: string; licencia: string; licenciaCaduca: string }>) => {
    setEstado('guardando');
    const r = await fetch('/api/admin/medios', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ruta: medio.ruta,
        credito: cambios.credito ?? credito,
        licencia: cambios.licencia ?? licencia,
        licenciaCaduca: cambios.licenciaCaduca ?? caduca,
      }),
    });
    setEstado(r.ok ? 'guardado' : 'error');
    if (r.ok) onGuardado();
  };

  return (
    <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
        <Copyright className="h-3.5 w-3.5" /> Crédito y uso
        {estado === 'guardado' && (
          <span className="ml-1 font-medium normal-case text-emerald-700 dark:text-emerald-400">
            guardado
          </span>
        )}
      </p>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <input
          value={credito}
          onChange={(e) => { setCredito(e.target.value); setEstado(null); }}
          onBlur={() => guardar({ credito })}
          placeholder="Firma: fotógrafo o agencia"
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
        <select
          value={licencia}
          onChange={(e) => {
            const nueva = e.target.value;
            setLicencia(nueva);
            /* Al pasar a un tipo que no caduca, la fecha se va: dejarla puesta
               generaría avisos sobre una foto que ya no los necesita. */
            const nuevaFecha = LICENCIAS[nueva]?.caduca ? caduca : '';
            setCaduca(nuevaFecha);
            void guardar({ licencia: nueva, licenciaCaduca: nuevaFecha });
          }}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="">Sin especificar</option>
          {Object.entries(LICENCIAS).map(([id, l]) => (
            <option key={id} value={id}>{l.etiqueta}</option>
          ))}
        </select>
      </div>

      {caducable && (
        <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          <CalendarClock className="h-3.5 w-3.5" />
          Se puede publicar hasta
          <input
            type="date"
            value={caduca}
            onChange={(e) => { setCaduca(e.target.value); void guardar({ licenciaCaduca: e.target.value }); }}
            className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
      )}
    </div>
  );
};

/**
 * Aviso de licencias vencidas o a punto de vencer.
 *
 * Enseña EN QUÉ NOTICIAS está cada foto, y ahí está todo el valor: saber que una
 * de agencia caducó el martes no dice qué hacer; saber que caducó y está en
 * cuatro noticias, dos de ellas en portada, sí.
 */
const AvisoLicencias: React.FC = () => {
  const [lista, setLista] = useState<
    {
      ruta: string; url: string; credito: string | null; caduca: string; diasRestantes: number;
      usos: { id: number; slug: string; titulo: string }[];
    }[]
  >([]);

  useEffect(() => {
    fetch('/api/admin/medios?licencias=30')
      .then((r) => r.json())
      .then((d) => setLista(Array.isArray(d.licencias) ? d.licencias : []))
      .catch(() => setLista([]));
  }, []);

  if (lista.length === 0) return null;

  const vencidas = lista.filter((x) => x.diasRestantes < 0);

  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 dark:border-amber-900 dark:bg-amber-950/40">
      <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
        {vencidas.length > 0
          ? `${vencidas.length} ${vencidas.length === 1 ? 'foto con la licencia vencida' : 'fotos con la licencia vencida'}`
          : `${lista.length} ${lista.length === 1 ? 'licencia a punto de vencer' : 'licencias a punto de vencer'}`}
      </p>
      <ul className="mt-2 space-y-2">
        {lista.slice(0, 6).map((x) => (
          <li key={x.ruta} className="flex items-start gap-2.5">
            <img src={x.url} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
            <div className="min-w-0 text-xs">
              <p className="font-medium text-amber-900 dark:text-amber-200">
                {x.credito || x.ruta.split('/').pop()}
                {' · '}
                {x.diasRestantes < 0
                  ? `venció hace ${-x.diasRestantes} ${-x.diasRestantes === 1 ? 'día' : 'días'}`
                  : x.diasRestantes === 0
                    ? 'vence hoy'
                    : `vence en ${x.diasRestantes} ${x.diasRestantes === 1 ? 'día' : 'días'}`}
              </p>
              {x.usos.length === 0 ? (
                <p className="text-amber-800 dark:text-amber-300">No está publicada en ninguna noticia.</p>
              ) : (
                <p className="text-amber-800 dark:text-amber-300">
                  Publicada en{' '}
                  {x.usos.map((u, i) => (
                    <React.Fragment key={u.id}>
                      {i > 0 && ', '}
                      <a
                        href={`/entrada/${u.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2"
                      >
                        {u.titulo}
                      </a>
                    </React.Fragment>
                  ))}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};


/**
 * Lo que se dice en un audio.
 *
 * Es la función que más material rescata de todo el gestor. En el volumen hay
 * más de cien declaraciones y entrevistas —alcaldes, plenos, ruedas de prensa—
 * y hasta ahora eran inbuscables: para saber si alguien dijo algo había que
 * acordarse de en qué fichero fue y escucharlo entero. Con el texto guardado, la
 * lupa del panel encuentra también lo que se dijo.
 *
 * Se pide a mano, uno a uno. Transcribir tarda y se paga a otro proveedor, así
 * que lanzarlo solo al abrir una ficha sería gastar sin que nadie lo haya
 * pedido.
 */
const PanelTranscripcion: React.FC<{ medio: Medio; onGuardado: () => void }> = ({
  medio,
  onGuardado,
}) => {
  const [texto, setTexto] = useState(medio.transcripcion ?? '');
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pedir = async () => {
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch('/api/admin/transcribir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruta: medio.ruta }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo transcribir');
      setTexto(d.texto);
      onGuardado();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          <FileAudio className="h-3.5 w-3.5" /> Lo que se dice
        </p>
        <button
          type="button"
          onClick={pedir}
          disabled={trabajando}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
        >
          {trabajando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
          {texto ? 'Rehacer' : 'Transcribir'}
        </button>
      </div>

      {trabajando && (
        <p className="mt-2 text-xs text-zinc-500">
          Puede tardar un minuto largo si el audio es de una rueda de prensa entera.
        </p>
      )}

      {error && (
        <p className="mt-2 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {texto ? (
        <>
          <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-sm leading-relaxed text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            {texto}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Ya se puede encontrar buscando cualquier palabra de aquí dentro.
          </p>
        </>
      ) : (
        !trabajando && (
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            Sin transcribir. Hasta que lo esté, este audio no aparece en ninguna búsqueda.
          </p>
        )
      )}
    </div>
  );
};

/**
 * Lo que se puede hacer con varias fotos a la vez.
 *
 * Es lo que convierte en usables tres funciones que ya existían. Anotar el
 * crédito de veinte fotos de la misma rueda de prensa, o describir las que no
 * tienen texto alternativo, se hacía de una en una: con 1.367 ficheros, eso no
 * es lento, es que no se hace nunca.
 *
 * Las acciones se aplican LLAMANDO A LOS MISMOS ENDPOINTS de siempre, uno por
 * fichero, en vez de inventar rutas nuevas que hagan lo mismo en bloque. Así la
 * validación, el permiso y el freno son exactamente los que ya estaban probados,
 * y no hay una segunda puerta que se pueda olvidar de comprobar algo.
 *
 * Todo lo que cuesta dinero dice cuánto va a costar ANTES, con el número
 * delante: son llamadas a un modelo y una tanda de cincuenta no se lanza sin
 * saberlo.
 */
const AccionesEnTanda: React.FC<{
  rutas: string[];
  medios: Medio[];
  onTerminado: () => void;
  onCancelar: () => void;
}> = ({ rutas, medios, onTerminado, onCancelar }) => {
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [avance, setAvance] = useState({ hechos: 0, total: 0, fallos: 0 });
  const [error, setError] = useState<string | null>(null);
  const [credito, setCredito] = useState('');
  const [licencia, setLicencia] = useState('');
  const [abrirCredito, setAbrirCredito] = useState(false);

  const imagenes = medios.filter((m) => m.esImagen);
  const sinAlt = imagenes.filter((m) => !m.alt);
  const audios = medios.filter((m) => m.tipo.startsWith('audio/'));

  /** Recorre la selección aplicando `hacer`, contando lo que falla. */
  const enTanda = async (etiqueta: string, lista: Medio[], hacer: (m: Medio) => Promise<void>) => {
    setTrabajando(etiqueta);
    setError(null);
    setAvance({ hechos: 0, total: lista.length, fallos: 0 });
    let hechos = 0;
    let fallos = 0;
    for (const m of lista) {
      try {
        await hacer(m);
        hechos += 1;
      } catch {
        /* Que una falle no puede parar las otras diecinueve: se cuenta y se
           sigue, y al final se dice cuántas quedaron sin hacer. */
        fallos += 1;
      }
      setAvance({ hechos, total: lista.length, fallos });
    }
    setTrabajando(null);
    if (fallos > 0) setError(`${fallos} de ${lista.length} no se pudieron completar.`);
    onTerminado();
  };

  const guardarCreditos = () =>
    enTanda('credito', medios, async (m) => {
      const r = await fetch('/api/admin/medios', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruta: m.ruta, credito, licencia }),
      });
      if (!r.ok) throw new Error('falló');
    });

  const describir = () =>
    enTanda('alt', sinAlt, async (m) => {
      const alt = await describirFoto(m.url);
      const r = await fetch('/api/admin/medios', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruta: m.ruta, alt }),
      });
      if (!r.ok) throw new Error('falló');
    });

  const transcribir = () =>
    enTanda('audio', audios, async (m) => {
      const r = await fetch('/api/admin/transcribir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruta: m.ruta }),
      });
      if (!r.ok) throw new Error('falló');
    });

  const borrar = async () => {
    if (!window.confirm(
      `¿Mandar ${rutas.length} ${rutas.length === 1 ? 'fichero' : 'ficheros'} a la papelera?\n\n` +
        'Se pueden recuperar durante 30 días.'
    )) return;
    await enTanda('borrar', medios, async (m) => {
      const r = await fetch('/api/admin/medios', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruta: m.ruta, forzar: true }),
      });
      if (!r.ok) throw new Error('falló');
    });
  };

  if (trabajando) {
    return (
      <div className="rounded-lg border border-zinc-200 px-3.5 py-3 dark:border-zinc-800">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          {avance.hechos} de {avance.total}
          {avance.fallos > 0 && (
            <span className="text-amber-700 dark:text-amber-400">· {avance.fallos} con problemas</span>
          )}
        </p>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className="h-full bg-brand-600 transition-[width] duration-200"
            style={{ width: `${(avance.hechos / Math.max(1, avance.total)) * 100}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-brand-600/40 bg-brand-600/5 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">
          {rutas.length} {rutas.length === 1 ? 'seleccionado' : 'seleccionados'}
        </p>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAbrirCredito((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Copyright className="h-3.5 w-3.5" /> Crédito y licencia
          </button>

          {sinAlt.length > 0 && (
            <button
              type="button"
              onClick={describir}
              title={`Son ${sinAlt.length} llamadas al modelo`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <Wand2 className="h-3.5 w-3.5" /> Describir {sinAlt.length} sin alt
            </button>
          )}

          {audios.length > 0 && (
            <button
              type="button"
              onClick={transcribir}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <FileAudio className="h-3.5 w-3.5" /> Transcribir {audios.length}
            </button>
          )}

          <button
            type="button"
            onClick={borrar}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" /> A la papelera
          </button>

          <button
            type="button"
            onClick={onCancelar}
            className="text-xs font-semibold text-zinc-500 underline underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-200"
          >
            Quitar selección
          </button>
        </div>
      </div>

      {abrirCredito && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-brand-600/20 pt-3">
          <input
            value={credito}
            onChange={(e) => setCredito(e.target.value)}
            placeholder="Firma para las seleccionadas"
            className="min-w-[12rem] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <select
            value={licencia}
            onChange={(e) => setLicencia(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">Sin cambiar licencia</option>
            {Object.entries(LICENCIAS).map(([id, l]) => (
              <option key={id} value={id}>{l.etiqueta}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={guardarCreditos}
            disabled={!credito && !licencia}
            className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
          >
            Aplicar a {rutas.length}
          </button>
        </div>
      )}

      {sinAlt.length > 0 && (
        <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          Describir cuesta una llamada al modelo por foto. Son {sinAlt.length}.
        </p>
      )}

      {error && (
        <p className="mt-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};
