import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus, Save, Trash2, ArrowLeft, Loader2, Check, AlertCircle,
  Eye, FileText, Search, ChevronRight, Images, Clock,
} from 'lucide-react';
import { EditorVisual } from './EditorVisual';
import { ModalMedios } from './ArchivoMedios';
import { CampoSeo } from './CampoSeo';
import { SelectorRelacionadas } from './SelectorRelacionadas';
import type { Categoria, Entrada } from '../../lib/cms/types';
import { slugify } from '../../lib/slug';

interface Props {
  categorias: Categoria[];
  onCambio: () => void;
}

/**
 * La fecha, entre la base y la casilla del navegador.
 *
 * La base la guarda en UTC —`timestamptz`— y el campo `datetime-local` habla en
 * la hora del que mira. Convertir a mano restando el desfase es lo que hace que
 * una noticia programada a las nueve de la mañana aparezca a las siete en
 * verano, así que se deja que el propio navegador haga la cuenta.
 */
function aCampoLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/**
 * En qué estado está de verdad una entrada.
 *
 * La base sólo guarda «borrador» o «publicada», pero una publicada con la
 * fecha por delante no se ve en la web: las páginas piden `publicada_en <=
 * now()`. Para el editor eso es un tercer estado, y no distinguirlo sería
 * decirle que su noticia ya está fuera cuando todavía no.
 */
export function estadoDe(e: { estado?: string; publicadaEn?: string | null }):
  | 'borrador'
  | 'programada'
  | 'publicada' {
  if (e.estado !== 'publicada') return 'borrador';
  if (e.publicadaEn && new Date(e.publicadaEn).getTime() > Date.now()) return 'programada';
  return 'publicada';
}

/** Vacío devuelve null: significa «sella la fecha al publicar». */
function deCampoLocal(valor: string): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const VACIA: Partial<Entrada> = {
  titulo: '',
  slug: '',
  entradilla: '',
  cuerpoHtml: '',
  estado: 'borrador',
  categorias: [],
  noindex: false,
};

/**
 * La foto de portada de la entrada, en pequeño.
 *
 * El dato ya viajaba: `listarEntradas` devuelve `imagen_url` incluso pidiendo
 * la lista sin cuerpo, así que enseñarla no cuesta ni una consulta más.
 *
 * SE CARGA EN DIFERIDO Y CON MEDIDAS FIJAS. La lista del panel no está
 * paginada —salen las mil y pico entradas de golpe—, y el archivo no tiene
 * versiones reducidas: cada `src` es la foto original. Con `loading="lazy"` el
 * navegador sólo pide las que entran en pantalla, y con el alto y el ancho
 * escritos no hay salto de maquetación al ir llegando.
 *
 * La que no tiene foto no deja un hueco mudo: enseña el marco vacío. En un
 * periódico eso es información, no decoración; una pieza sin imagen se ve de
 * un vistazo y se puede arreglar antes de publicarla.
 */
const Miniatura: React.FC<{ url?: string | null }> = ({ url }) => {
  /* Una foto borrada del archivo deja la URL apuntando a nada. Sin esto
     saldría el icono de imagen rota del navegador, que no dice qué pasa. */
  const [rota, setRota] = useState(false);

  if (!url || rota) {
    return (
      <span
        title={url ? 'La foto ya no está en el archivo' : 'Sin foto'}
        className="shrink-0 grid place-items-center w-16 h-12 rounded-md bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-600"
      >
        <Images className="w-4 h-4" />
      </span>
    );
  }

  return (
    <img
      src={url}
      /* Vacío a propósito: el titular va al lado y dice lo mismo. Repetirlo
         obligaría a oírlo dos veces con un lector de pantalla. */
      alt=""
      width={64}
      height={48}
      loading="lazy"
      decoding="async"
      onError={() => setRota(true)}
      className="shrink-0 w-16 h-12 rounded-md object-cover bg-zinc-100 dark:bg-zinc-800"
    />
  );
};

export const PanelEntradas: React.FC<Props> = ({ categorias, onCambio }) => {
  const [entradas, setEntradas] = useState<Entrada[] | null>(null);
  const [editando, setEditando] = useState<Partial<Entrada> | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [seccion, setSeccion] = useState('');
  const [autor, setAutor] = useState('');
  /*
    Qué se está mirando. Empieza en «borradores» si hay alguno, y si no en
    todas: quien deja una noticia a medias vuelve al panel a terminarla, y lo
    primero que tiene que ver es lo que dejó a medias, no las mil quinientas
    que ya publicó.
  */
  const [vista, setVista] = useState<'todas' | 'borrador' | 'publicada' | 'papelera'>('todas');
  const [vistaFijada, setVistaFijada] = useState(false);
  /* Qué entrada se está trayendo de la base para abrirla. */
  const [abriendo, setAbriendo] = useState<number | null>(null);

  /*
    ABRIR UNA ENTRADA PIDE LA ENTRADA ENTERA.

    La lista viene SIN CUERPO —son 4,3 MB de artículos que no se pintan—, así
    que la fila que trae no sirve para editar: al guardar habría escrito un
    cuerpo vacío encima del artículo. Se pide por identificador, que es lo que
    la API ya sabía hacer.
  */
  const abrir = useCallback(async (id: number) => {
    setAbriendo(id);
    setError(null);
    try {
      const r = await fetch(`/api/admin/entradas?id=${id}`);
      const d = await r.json();
      if (!r.ok || !d.entrada) throw new Error(d.error ?? 'No se pudo abrir la entrada');
      setEditando(d.entrada);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAbriendo(null);
    }
  }, []);
  const [error, setError] = useState<string | null>(null);

  /* La papelera se pide aparte al servidor: lo apartado no viaja con la lista
     normal, así no puede colarse en ella por descuido. */
  const [papelera, setPapelera] = useState<Entrada[] | null>(null);

  const cargarPapelera = useCallback(async () => {
    const r = await fetch('/api/admin/entradas?papelera=si');
    const d = await r.json();
    if (r.ok) setPapelera(d.entradas ?? []);
  }, []);

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/entradas');
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? 'No se pudieron cargar las entradas');
    setEntradas(d.entradas);
  }, []);

  useEffect(() => {
    cargar();
    cargarPapelera();
  }, [cargar, cargarPapelera]);

  const devolver = useCallback(
    async (id: number) => {
      await fetch(`/api/admin/entradas?id=${id}`, { method: 'PATCH' });
      await Promise.all([cargar(), cargarPapelera()]);
      onCambio?.();
    },
    [cargar, cargarPapelera, onCambio]
  );

  const borrarDelTodo = useCallback(
    async (e: Entrada) => {
      /* La única operación del panel sin vuelta atrás: se avisa de que también
         se lleva el historial, que es lo que la gente no espera. */
      const seguro = window.confirm(
        `¿Borrar «${e.titulo}» definitivamente?\n\nSe irá también su historial de cambios. Esto no se puede deshacer.`
      );
      if (!seguro) return;
      await fetch(`/api/admin/entradas?id=${e.id}&definitivo=si`, { method: 'DELETE' });
      await cargarPapelera();
    },
    [cargarPapelera]
  );


  const cuantos = useMemo(() => {
    const b = entradas?.filter((e) => e.estado === 'borrador').length ?? 0;
    return {
      todas: entradas?.length ?? 0,
      borrador: b,
      publicada: (entradas?.length ?? 0) - b,
      papelera: papelera?.length ?? 0,
    };
  }, [entradas, papelera]);

  /* Al cargar, si hay borradores se abre por ellos. Sólo una vez: si luego el
     editor elige otra pestaña, no se la cambiamos por debajo. */
  useEffect(() => {
    if (!entradas || vistaFijada) return;
    setVistaFijada(true);
    if (cuantos.borrador > 0) setVista('borrador');
  }, [entradas, vistaFijada, cuantos.borrador]);

  /* Los autores que hay de verdad, sacados de lo cargado. Escribirlos a mano
     en una lista se quedaría viejo en cuanto firmara alguien nuevo. */
  const autores = useMemo(() => {
    const vistos = new Set<string>();
    for (const e of entradas ?? []) if (e.autor) vistos.add(e.autor);
    return [...vistos].sort((a, b) => a.localeCompare(b, 'es'));
  }, [entradas]);

  const filtradas = useMemo(() => {
    const fuente = vista === 'papelera' ? papelera : entradas;
    if (!fuente) return [];
    const q = busqueda.trim().toLowerCase();
    const idSeccion = seccion ? Number(seccion) : null;
    return fuente.filter((e) => {
      if (vista !== 'todas' && vista !== 'papelera' && e.estado !== vista) return false;
      if (idSeccion !== null && !(e.categorias ?? []).includes(idSeccion)) return false;
      if (autor && e.autor !== autor) return false;
      if (!q) return true;
      return e.titulo.toLowerCase().includes(q) || e.slug.includes(q);
    });
  }, [entradas, papelera, busqueda, vista, seccion, autor]);

  if (editando) {
    return (
      <Editor
        inicial={editando}
        categorias={categorias}
        onCerrar={() => setEditando(null)}
        onGuardado={() => {
          cargar();
          onCambio();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      {error && <Aviso>{error}</Aviso>}

      {/*
        Las tres pestañas. Sin ellas los borradores existían pero no servían
        para nada: el único que había quedaba perdido entre mil quinientas
        publicadas y no había manera de volver a él salvo recordar el título.
      */}
      <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {([
          ['borrador', 'Borradores'],
          ['publicada', 'Publicadas'],
          ['todas', 'Todas'],
          ['papelera', 'Papelera'],
        ] as const).map(([clave, etiqueta]) => {
          const activa = vista === clave;
          return (
            <button
              key={clave}
              onClick={() => setVista(clave)}
              aria-pressed={activa}
              className={`px-3 py-2 -mb-px border-b-2 text-sm font-bold transition-colors ${
                activa
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {etiqueta}
              <span className="ml-1.5 font-mono text-xs tabular-nums opacity-70">
                {cuantos[clave]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por título o slug…"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent"
          />
        </label>

        {/* Sección y autor. Filtran sobre lo que ya está cargado, que son
            todas: la lista del panel no está paginada. */}
        <select
          value={seccion}
          onChange={(e) => setSeccion(e.target.value)}
          className="selector-panel"
        >
          <option value="">Todas las secciones</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>

        <select
          value={autor}
          onChange={(e) => setAutor(e.target.value)}
          className="selector-panel"
        >
          <option value="">Cualquier firma</option>
          {autores.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        {(seccion || autor || busqueda) && (
          <button
            onClick={() => {
              setSeccion('');
              setAutor('');
              setBusqueda('');
            }}
            className="text-xs font-bold uppercase tracking-wide text-zinc-500 hover:text-brand-600"
          >
            Quitar filtros
          </button>
        )}

        <button
          onClick={() => setEditando({ ...VACIA })}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-600 text-white text-sm font-extrabold uppercase tracking-wide hover:bg-brand-700"
        >
          <Plus className="w-4 h-4" /> Nueva entrada
        </button>
      </div>

      {!entradas ? (
        <p className="flex items-center gap-2 text-zinc-500 py-10">
          <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
        </p>
      ) : filtradas.length === 0 ? (
        <div className="text-center py-16 text-zinc-500">
          <FileText className="w-8 h-8 mx-auto mb-3 opacity-40" />
          <p>
            {busqueda || seccion || autor
              ? 'Ninguna entrada coincide con los filtros.'
              : vista === 'borrador'
                ? 'No hay borradores. Los que dejes a medias aparecerán aquí.'
                : vista === 'papelera'
                  ? 'La papelera está vacía.'
                  : 'Todavía no hay entradas.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
          {filtradas.map((entrada) =>
            vista === 'papelera' ? (
              <li key={entrada.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Miniatura url={entrada.imagenUrl} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-serif-title text-base font-bold text-zinc-500">
                    {entrada.titulo}
                  </span>
                  <span className="block font-mono text-xs text-zinc-400">
                    apartada el {new Date(entrada.borradaEn ?? '').toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </span>
                <button
                  onClick={() => devolver(entrada.id)}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold uppercase hover:border-brand-600 hover:text-brand-600 dark:border-zinc-700"
                >
                  Devolver
                </button>
                <button
                  onClick={() => borrarDelTodo(entrada)}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold uppercase text-zinc-400 hover:text-red-600"
                >
                  Borrar del todo
                </button>
              </li>
            ) : (
            <li key={entrada.id}>
              <button
                onClick={() => abrir(entrada.id)}
                disabled={abriendo !== null}
                className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
              >
                <Miniatura url={entrada.imagenUrl} />

                {/*
                  Tres estados y no dos. Una entrada «publicada» con la fecha
                  por delante NO se ve en la web —las páginas piden
                  `publicada_en <= now()`—, así que llamarla publicada sería
                  decirle al editor que ya está fuera cuando no lo está.
                */}
                <span
                  /* Ancho fijo a propósito: «Programada» es más larga que
                     «Borrador», y con el distintivo ajustado al texto cada
                     titular arrancaba en una x distinta. En una lista que se
                     recorre de arriba abajo, ese borde irregular obliga a
                     buscar el principio de cada línea. */
                  className={`shrink-0 w-[5.5rem] text-center text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded ${
                    estadoDe(entrada) === 'publicada'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : estadoDe(entrada) === 'programada'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {estadoDe(entrada) === 'publicada'
                    ? 'Publicada'
                    : estadoDe(entrada) === 'programada'
                      ? 'Programada'
                      : 'Borrador'}
                </span>

                <span className="flex-1 min-w-0">
                  <span className="block font-serif-title text-base font-bold truncate">
                    {entrada.titulo}
                  </span>
                  <span className="block text-xs text-zinc-500 font-mono truncate">
                    /entrada/{entrada.slug}
                    {entrada.categorias.length > 0 && (
                      <> · {entrada.categorias.length} categoría{entrada.categorias.length > 1 ? 's' : ''}</>
                    )}
                  </span>
                </span>

                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            </li>
            )
          )}
        </ul>
      )}
    </div>
  );
};

const Editor: React.FC<{
  inicial: Partial<Entrada>;
  categorias: Categoria[];
  onCerrar: () => void;
  onGuardado: () => void;
}> = ({ inicial, categorias, onCerrar, onGuardado }) => {
  const [datos, setDatos] = useState<Partial<Entrada>>(inicial);
  const [estado, setEstado] = useState<'limpio' | 'guardando' | 'guardado' | 'error'>('limpio');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [slugTocado, setSlugTocado] = useState(Boolean(inicial.slug));

  /* Publicada pero con la fecha por delante: la web todavía no la enseña. */
  const programada =
    datos.estado === 'publicada' &&
    Boolean(datos.publicadaEn) &&
    new Date(datos.publicadaEn as string).getTime() > Date.now();

  const esNueva = !inicial.id;
  const cambiar = (patch: Partial<Entrada>) => {
    setDatos((prev) => ({ ...prev, ...patch }));
    setEstado('limpio');
  };

  // El slug sigue al título mientras no se toque a mano, como en WordPress.
  useEffect(() => {
    if (slugTocado || !datos.titulo) return;
    setDatos((prev) => ({ ...prev, slug: slugify(prev.titulo ?? '') }));
  }, [datos.titulo, slugTocado]);

  const guardar = async (estadoDestino?: Entrada['estado']) => {
    setEstado('guardando');
    setMensaje(null);

    const cuerpo = {
      titulo: datos.titulo ?? '',
      slug: datos.slug ?? '',
      entradilla: datos.entradilla ?? null,
      cuerpoHtml: datos.cuerpoHtml ?? '',
      imagenUrl: datos.imagenUrl ?? null,
      imagenPie: datos.imagenPie ?? null,
      imagenAlt: datos.imagenAlt ?? null,
      autor: datos.autor ?? null,
      estado: estadoDestino ?? datos.estado ?? 'borrador',
      metaTitulo: datos.metaTitulo ?? null,
      metaDescripcion: datos.metaDescripcion ?? null,
      metaImagen: datos.metaImagen ?? null,
      canonical: datos.canonical ?? null,
      noindex: datos.noindex ?? false,
      categorias: datos.categorias ?? [],
      relacionadas: datos.relacionadas ?? [],
    };

    const r = await fetch('/api/admin/entradas', {
      method: esNueva ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(esNueva ? cuerpo : { id: inicial.id, datos: cuerpo }),
    });
    const d = await r.json();

    if (!r.ok) {
      setEstado('error');
      setMensaje(d.error ?? 'No se pudo guardar');
      return;
    }

    setDatos(d.entrada);
    setSlugTocado(true);
    setEstado('guardado');
    onGuardado();
  };

  const borrar = async () => {
    if (!inicial.id) return onCerrar();
    if (!confirm(`¿Borrar «${datos.titulo}»? No se puede deshacer.`)) return;
    await fetch(`/api/admin/entradas?id=${inicial.id}`, { method: 'DELETE' });
    onGuardado();
    onCerrar();
  };

  const alternarCategoria = (id: number) => {
    const actuales = datos.categorias ?? [];
    cambiar({
      categorias: actuales.includes(id)
        ? actuales.filter((c) => c !== id)
        : [...actuales, id],
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onCerrar}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-brand-600"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al listado
        </button>

        <div className="flex items-center gap-2">
          {estado === 'guardado' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
              <Check className="w-4 h-4" /> Guardado
            </span>
          )}
          {estado === 'error' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600">
              <AlertCircle className="w-4 h-4" /> {mensaje}
            </span>
          )}

          {!esNueva && datos.estado === 'publicada' && (
            <a
              href={`/entrada/${datos.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-bold"
            >
              <Eye className="w-3.5 h-3.5" /> Ver
            </a>
          )}

          <button
            onClick={() => guardar('borrador')}
            disabled={estado === 'guardando'}
            className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-bold uppercase disabled:opacity-50"
          >
            Guardar borrador
          </button>

          <button
            onClick={() => guardar('publicada')}
            disabled={estado === 'guardando'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-extrabold uppercase tracking-wide hover:bg-brand-700 disabled:opacity-50"
          >
            {estado === 'guardando' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Publicar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-4 min-w-0">
          <input
            value={datos.titulo ?? ''}
            onChange={(e) => cambiar({ titulo: e.target.value })}
            placeholder="Titular de la noticia"
            className="w-full font-serif-title text-2xl md:text-3xl font-black bg-transparent border-b-2 border-zinc-200 dark:border-zinc-800 focus:border-brand-600 outline-none py-2"
          />

          <label className="flex items-center gap-2 text-xs font-mono text-zinc-500">
            <span className="shrink-0">/entrada/</span>
            <input
              value={datos.slug ?? ''}
              onChange={(e) => {
                setSlugTocado(true);
                cambiar({ slug: e.target.value });
              }}
              placeholder="direccion-de-la-noticia"
              className="flex-1 min-w-0 bg-transparent border-b border-dashed border-zinc-300 dark:border-zinc-700 outline-none focus:border-brand-600 py-1"
            />
          </label>

          <textarea
            value={datos.entradilla ?? ''}
            onChange={(e) => cambiar({ entradilla: e.target.value })}
            placeholder="Entradilla. Si se deja en blanco se toma el principio del cuerpo."
            rows={2}
            className="w-full text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 resize-y"
          />

          <EditorVisual
            value={datos.cuerpoHtml ?? ''}
            onChange={(html) => cambiar({ cuerpoHtml: html })}
            /*
              La copia de seguridad se guarda por entrada. Con una clave común,
              el borrador de una noticia se ofrecería al abrir otra distinta.
            */
            borradorClave={datos.id ? String(datos.id) : `nueva-${datos.slug ?? ''}`}
          />
        </div>

        <aside className="space-y-5" aria-label="Datos de la entrada">
          <Bloque titulo="Categorías">
            {categorias.length === 0 ? (
              <p className="text-xs text-zinc-500">Crea antes alguna categoría.</p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {categorias.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(datos.categorias ?? []).includes(c.id)}
                      onChange={() => alternarCategoria(c.id)}
                      className="accent-brand-600 w-4 h-4"
                    />
                    <span>{c.nombre}</span>
                    {!c.visible && <span className="text-[10px] text-zinc-400">(oculta)</span>}
                  </label>
                ))}
              </div>
            )}
          </Bloque>

          {/*
            La fecha de publicación. El motor ya la admitía —`resolverFecha` la
            acepta y la web sólo enseña lo que tiene `publicada_en <= now()`—
            pero no había casilla, así que no se podía ni programar una noticia
            para mañana ni corregir una mal fechada.
          */}
          <Bloque titulo="Fecha de publicación">
            <input
              type="datetime-local"
              value={aCampoLocal(datos.publicadaEn)}
              onChange={(e) => cambiar({ publicadaEn: deCampoLocal(e.target.value) })}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
            />
            {programada && (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-500">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Programada: no se verá en la web hasta esa fecha.
              </p>
            )}
            {!datos.publicadaEn && (
              <p className="mt-2 text-xs text-zinc-500">
                Vacío: al publicar se sella la fecha de ese momento.
              </p>
            )}
          </Bloque>

          {!esNueva && <Historial entradaId={inicial.id as number} onRecuperar={cambiar} />}

          <Bloque titulo="Ficha">
            <Campo etiqueta="Autor" value={datos.autor ?? ''} onChange={(v) => cambiar({ autor: v })} placeholder="Redacción" />
            <ImagenDestacada
              url={datos.imagenUrl ?? ''}
              pie={datos.imagenPie ?? ''}
              alt={datos.imagenAlt ?? ''}
              onChange={(cambios) => cambiar(cambios)}
            />
          </Bloque>

          <SelectorRelacionadas
            valor={datos.relacionadas ?? []}
            onChange={(relacionadas) => cambiar({ relacionadas })}
            slugPropio={datos.slug}
          />

          <CampoSeo
            datos={datos}
            onChange={cambiar}
            urlPrevia={`/entrada/${datos.slug || 'direccion'}`}
            tituloPorDefecto={datos.titulo ?? ''}
            descripcionPorDefecto={datos.entradilla ?? ''}
            conCanonical
          />

          {!esNueva && (
            <button
              onClick={borrar}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-red-600"
            >
              <Trash2 className="w-3.5 h-3.5" /> Borrar esta entrada
            </button>
          )}
        </aside>
      </div>
    </div>
  );
};

export const Bloque: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
    <h3 className="text-xs font-black uppercase tracking-widest text-zinc-500">{titulo}</h3>
    {children}
  </section>
);

export const Campo: React.FC<{
  etiqueta: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  ayuda?: string;
  maxLength?: number;
}> = ({ etiqueta, value, onChange, placeholder, ayuda, maxLength }) => (
  <label className="block">
    <span className="flex items-baseline justify-between text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1">
      {etiqueta}
      {maxLength && (
        <span className={`font-mono ${value.length > maxLength ? 'text-red-600' : 'text-zinc-400'}`}>
          {value.length}/{maxLength}
        </span>
      )}
    </span>
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
    />
    {ayuda && <span className="block mt-1 text-[11px] text-zinc-500">{ayuda}</span>}
  </label>
);

const Aviso: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="flex items-start gap-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 px-3 py-2">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{children}</span>
  </p>
);


/**
 * Imagen principal de la entrada.
 *
 * Era un campo de texto donde había que pegar una URL a mano. Con el archivo de
 * medios delante eso ya no tiene sentido: se elige de la biblioteca, se ve lo
 * que se ha elegido —que es la mitad del asunto— y se puede quitar.
 *
 * El pie hereda el texto alternativo que la imagen tenga guardado en el archivo,
 * pero SÓLO si está vacío: quien ya escribió un pie para esta entrada no quiere
 * que se lo pise elegir otra foto. Son dos cosas distintas aunque se parezcan
 * —el alt describe la imagen para quien no la ve, el pie la contextualiza para
 * quien sí—, así que el heredado es un punto de partida, no la respuesta.
 */
const ImagenDestacada: React.FC<{
  url: string;
  pie: string;
  alt: string;
  onChange: (cambios: {
    imagenUrl?: string | null;
    imagenPie?: string | null;
    imagenAlt?: string | null;
  }) => void;
}> = ({ url, pie, alt, onChange }) => {
  const [eligiendo, setEligiendo] = useState(false);

  return (
    <div className="space-y-2">
      <span className="block text-[11px] font-bold uppercase tracking-wide text-zinc-500">
        Imagen destacada
      </span>

      {url ? (
        <div className="flex gap-3">
          <img
            src={url}
            alt=""
            className="h-24 w-32 shrink-0 rounded-lg object-cover bg-zinc-100 dark:bg-zinc-800"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="truncate font-mono text-[11px] text-zinc-500" title={url}>{url}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEligiendo(true)}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700"
              >
                Cambiar
              </button>
              <button
                type="button"
                onClick={() => onChange({ imagenUrl: null })}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                Quitar
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setEligiendo(true)}
          className="flex h-24 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-zinc-300 dark:border-zinc-700 text-sm font-semibold text-zinc-500 hover:border-brand-600 hover:text-brand-600"
        >
          <Images className="w-4 h-4" /> Elegir del archivo de medios
        </button>
      )}

      <Campo etiqueta="Pie de foto" value={pie} onChange={(v) => onChange({ imagenPie: v })} />

      {/*
        La descripción es para quien no ve la foto, y no es lo mismo que el pie.
        El pie da contexto —quién sale, cuándo—; la descripción cuenta qué se
        ve. Sin ella, un lector de pantalla oía dos veces el mismo titular: el
        de la página y el de la foto.
      */}
      <Campo
        etiqueta="Qué se ve en la foto"
        value={alt}
        onChange={(v) => onChange({ imagenAlt: v })}
      />
      <p className="-mt-2 text-xs text-zinc-500">
        Para quien no puede verla. Descríbela en una frase: «Bomberos remojando
        una ladera quemada». Si lo dejas vacío se usa el pie de foto y, si
        tampoco hay, el titular.
      </p>

      {eligiendo && (
        <ModalMedios
          titulo="Imagen destacada"
          soloClase="imagen"
          onElegir={(elegidas) => {
            const m = elegidas[0];
            if (m) {
              onChange({
                imagenUrl: m.url,
                // Sólo si no había pie: ver el comentario de arriba.
                ...(pie.trim() ? {} : { imagenPie: m.alt ?? '' }),
              });
            }
            setEligiendo(false);
          }}
          onCerrar={() => setEligiendo(false)}
        />
      )}
    </div>
  );
};

/**
 * El historial de una entrada.
 *
 * Recuperar NO guarda: devuelve el texto viejo al editor y deja que quien está
 * delante lo vea y decida. Un botón que escribiera directo en la entrada sería
 * otro cambio a ciegas encima del que se quería deshacer.
 */
const Historial: React.FC<{
  entradaId: number;
  onRecuperar: (cambios: Record<string, unknown>) => void;
}> = ({ entradaId, onRecuperar }) => {
  const [versiones, setVersiones] = useState<
    Array<{ id: number; guardadoPor: string; creadaEn: string; titulo: string }> | null
  >(null);
  const [trayendo, setTrayendo] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/admin/versiones?entrada=${entradaId}`)
      .then((r) => (r.ok ? r.json() : { versiones: [] }))
      .then((d) => vivo && setVersiones(d.versiones ?? []))
      .catch(() => vivo && setVersiones([]));
    return () => {
      vivo = false;
    };
  }, [entradaId]);

  const recuperar = async (id: number) => {
    setTrayendo(true);
    try {
      const r = await fetch(`/api/admin/versiones?version=${id}`);
      const d = await r.json();
      if (!r.ok || !d.version) throw new Error('no');
      const v = d.version;
      onRecuperar({
        titulo: v.titulo,
        entradilla: v.entradilla,
        cuerpoHtml: v.cuerpoHtml,
        imagenUrl: v.imagenUrl,
        imagenPie: v.imagenPie,
        imagenAlt: v.imagenAlt,
        autor: v.autor,
      });
    } catch {
      /* Si falla, no se toca nada de lo que hay en pantalla. */
    } finally {
      setTrayendo(false);
    }
  };

  const cuando = (iso: string) =>
    new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  if (versiones === null) return null;

  return (
    <Bloque titulo="Historial">
      {versiones.length === 0 ? (
        <p className="text-xs text-zinc-500">
          Todavía no hay cambios guardados. A partir del próximo, aquí queda una
          copia de cómo estaba antes.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {versiones.map((v) => (
            <li key={v.id} className="flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0">
                <span className="block font-mono text-zinc-500">{cuando(v.creadaEn)}</span>
                <span className="block truncate text-zinc-500">{v.guardadoPor}</span>
              </span>
              <button
                type="button"
                onClick={() => recuperar(v.id)}
                disabled={trayendo}
                className="shrink-0 rounded border border-zinc-300 px-2 py-1 font-bold uppercase tracking-wide hover:border-brand-600 hover:text-brand-600 disabled:opacity-40 dark:border-zinc-700"
              >
                Recuperar
              </button>
            </li>
            )
          )}
        </ul>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
        Recuperar trae ese texto al editor. No se guarda hasta que pulses
        publicar o guardar borrador.
      </p>
    </Bloque>
  );
};
