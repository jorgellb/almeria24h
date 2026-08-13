import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Upload, Trash2, X, Loader2, AlertCircle, Check,
  Image as ImageIcon, Music, Video, FileText,
} from 'lucide-react';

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
  }, [pagina, busqueda, clase]);

  /* La búsqueda espera a que se deje de teclear: si no, cada letra es una
     petición que recorre mil setecientos ficheros. */
  useEffect(() => {
    const t = setTimeout(cargar, busqueda ? 300 : 0);
    return () => clearTimeout(t);
  }, [cargar, busqueda]);

  useEffect(() => setPagina(1), [busqueda, clase]);

  const subir = useCallback(
    async (ficheros: FileList | File[]) => {
      const lista = [...ficheros];
      if (lista.length === 0) return;

      setSubiendo(true);
      setError(null);
      try {
        const cuerpo = new FormData();
        for (const f of lista) cuerpo.append('archivo', f);

        const r = await fetch('/api/admin/medios', { method: 'POST', body: cuerpo });
        const d = await r.json();
        if (!r.ok && !d.subidos?.length) throw new Error(d.error ?? 'No se pudo subir');

        if (d.fallos?.length) {
          setError(
            `No se subieron ${d.fallos.length}: ` +
              d.fallos.map((f: { nombre: string; motivo: string }) => `${f.nombre} (${f.motivo})`).join('; ')
          );
        }
        setBusqueda('');
        setPagina(1);
        await cargar();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSubiendo(false);
      }
    },
    [cargar]
  );

  const alternar = (m: Medio) => {
    if (modo !== 'elegir') {
      setAbierta(m);
      return;
    }
    setMarcadas((previas) => {
      const copia = new Set(multiple ? previas : []);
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
        if (e.dataTransfer.files.length) subir(e.dataTransfer.files);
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

        <input
          ref={entrada}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && subir(e.target.files)}
        />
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
                      src={m.url}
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
}> = ({ medio, onCerrar, onCambio }) => {
  const [alt, setAlt] = useState(medio.alt ?? '');
  const [usos, setUsos] = useState<number | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /* El uso se pide al abrir la ficha y no al pintar la rejilla: son mil
     quinientas entradas por fichero y en la rejilla hay cuarenta y ocho. */
  useEffect(() => {
    fetch(`/api/admin/medios?usos=${encodeURIComponent(medio.ruta)}`)
      .then((r) => r.json())
      .then((d) => setUsos(d.usos ?? 0))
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
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white dark:bg-zinc-950 p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold break-all">{medio.nombre}</h3>
          <button type="button" onClick={onCerrar} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {medio.esImagen ? (
          <img src={medio.url} alt={alt} className="max-h-72 w-full rounded-lg object-contain bg-zinc-100 dark:bg-zinc-900" />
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
            <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
              Texto alternativo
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
