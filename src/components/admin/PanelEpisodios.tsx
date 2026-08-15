import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Mic,
  Pencil,
  Radio,
  Search,
  Trash2,
  Upload,
  CalendarDays,
} from 'lucide-react';

/**
 * Los informativos de Radio Actualidad.
 *
 * LA FECHA ES EL ARCHIVO. Un informativo diario no se clasifica con etiquetas:
 * se clasifica por el día en que se emitió. Así que la lista va agrupada por año
 * y mes, plegada, y se abre el mes que interese. Con 563 episodios —y uno más
 * cada día— cualquier otra cosa obliga a buscar antes de encontrar.
 *
 * SE DISTINGUE INFORMATIVO DE AGENDA porque son dos programas distintos que
 * salen el mismo día: 292 y 269 en el archivo. Los que no dicen ni una cosa ni
 * otra quedan marcados en ámbar para que alguien los coloque; no se adivina por
 * ellos.
 *
 * SUBIR ES UN SOLO GESTO. Se elige el mp3 y se crea la ficha en BORRADOR con el
 * título y la fecha sacados del nombre del fichero cuando se puede
 * —`23-JUNIO-INFORMATIVO.mp3` lo dice todo—, para que subir el informativo del
 * día no sea rellenar un formulario. Nace en borrador a propósito: publicar
 * avisa a los suscriptores de Spotify y Apple, y eso no se deshace.
 */

type Tipo = 'informativo' | 'agenda' | 'otro';
type Estado = 'publicado' | 'borrador';

interface Episodio {
  id: number;
  titulo: string;
  slug: string;
  tipo: Tipo;
  estado: Estado;
  ruta: string | null;
  bytes: number | null;
  duracionS: number | null;
  publicadoEn: string | null;
  guid: string | null;
  descripcion?: string | null;
}

interface Mes {
  anio: number;
  mes: number;
  total: number;
  informativos: number;
  agendas: number;
  sinAudio: number;
}

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const reloj = (s: number | null) => {
  if (s === null) return '—';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${m}:${String(r).padStart(2, '0')}`;
};

const pesa = (b: number | null) => (b === null ? '—' : `${Math.round(b / 1048576)} MB`);

const dia = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : 'sin fecha';

const paraInput = (iso: string | null) => (iso ? iso.slice(0, 16) : '');

/** Sin tildes y en minúsculas, para que buscar «informativo» encuentre todo. */
const plano = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const MES_POR_NOMBRE: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

/**
 * Lo que se puede leer del nombre del fichero, y nada más.
 *
 * Los del archivo se llaman `23-JUNIO-INFORMATIVO.mp3`: día, mes y programa.
 * El AÑO no está en el nombre, así que se toma el actual y se deja a la vista en
 * el formulario para corregirlo. Si el nombre no dice nada reconocible no se
 * inventa: se deja el nombre del fichero como título y la fecha de hoy.
 */
function leerDelNombre(nombre: string): { titulo: string; fecha: string; tipo: Tipo } {
  const limpio = nombre.replace(/\.[^.]+$/, '');
  const hoy = new Date();

  const t = plano(limpio);
  const tipo: Tipo = t.includes('agenda')
    ? 'agenda'
    : t.includes('informativo')
      ? 'informativo'
      : 'otro';

  let dia = hoy.getDate();
  let mes = hoy.getMonth() + 1;

  const conNombre = /(\d{1,2})[-_ ]+([a-z]+)/.exec(t);
  const conNumeros = /(\d{1,2})[-_/.](\d{1,2})(?:[-_/.](\d{2,4}))?/.exec(t);

  if (conNombre && MES_POR_NOMBRE[conNombre[2]]) {
    dia = Number(conNombre[1]);
    mes = MES_POR_NOMBRE[conNombre[2]];
  } else if (conNumeros) {
    dia = Number(conNumeros[1]);
    mes = Number(conNumeros[2]);
  }

  const anio = hoy.getFullYear();
  const valida = dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12;
  const fecha = valida
    ? `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}T09:00`
    : paraInput(hoy.toISOString());

  const nombrePrograma =
    tipo === 'agenda' ? 'Agenda' : tipo === 'informativo' ? 'Informativo' : limpio;
  const titulo = valida && tipo !== 'otro'
    ? `${nombrePrograma} ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`
    : limpio;

  return { titulo, fecha, tipo };
}

/**
 * Cuánto dura el audio, preguntándoselo al navegador.
 *
 * El feed necesita la duración de cada episodio, y de los 563 importados sólo
 * cincuenta la traían: el resto hubo que medirlos uno a uno sobre los ficheros
 * del servidor. Para los que se suban de ahora en adelante no hace falta llegar
 * a eso: el navegador ya lee la cabecera del mp3 al cargarlo, así que se le
 * pregunta antes de enviarlo y el episodio nace con su duración puesta.
 *
 * Si no puede leerla —formato raro, fichero a medias— devuelve `null` y no se
 * inventa un número: en el panel se ve un guion y se corrige a mano.
 */
function duracionDe(fichero: File): Promise<number | null> {
  return new Promise((resolver) => {
    const url = URL.createObjectURL(fichero);
    const audio = new Audio();
    let resuelto = false;

    const acabar = (valor: number | null) => {
      if (resuelto) return;
      resuelto = true;
      URL.revokeObjectURL(url);
      resolver(valor);
    };

    audio.addEventListener('loadedmetadata', () =>
      acabar(Number.isFinite(audio.duration) ? Math.round(audio.duration) : null)
    );
    audio.addEventListener('error', () => acabar(null));
    /* Un mp3 de sesenta megas por una red lenta no puede dejar la subida
       colgada: a los ocho segundos se sigue sin duración. */
    setTimeout(() => acabar(null), 8000);

    audio.preload = 'metadata';
    audio.src = url;
  });
}

const SELLO: Record<Tipo, { texto: string; clase: string }> = {
  informativo: { texto: 'Informativo', clase: 'bg-brand-600/15 text-brand-700 dark:text-brand-400' },
  agenda: { texto: 'Agenda', clase: 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400' },
  otro: { texto: 'Sin clasificar', clase: 'bg-amber-500/20 text-amber-700 dark:text-amber-400' },
};

export const PanelEpisodios: React.FC = () => {
  const [episodios, setEpisodios] = useState<Episodio[] | null>(null);
  const [meses, setMeses] = useState<Mes[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'todos' | Tipo>('todos');
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [editando, setEditando] = useState<Episodio | null>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const ficheroRef = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/episodios');
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? 'No se pudieron cargar los episodios');
    setEpisodios(d.episodios);
    setMeses(d.meses);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const pedir = async (metodo: string, cuerpo?: unknown, busqueda = '') => {
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch(`/api/admin/episodios${busqueda}`, {
        method: metodo,
        headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar');
      await cargar();
      return d;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setOcupado(false);
    }
  };

  /* ---------- subir el audio ---------- */

  const subir = async (ficheros: FileList | null) => {
    if (!ficheros || ficheros.length === 0) return;
    setError(null);
    setAviso(null);

    let altas = 0;
    for (const fichero of Array.from(ficheros)) {
      setSubiendo(fichero.name);
      try {
        const formulario = new FormData();
        formulario.append('archivo', fichero);
        const r = await fetch('/api/admin/medios', { method: 'POST', body: formulario });
        const d = await r.json();
        const subido = d.subidos?.[0];
        if (!subido) throw new Error(d.fallos?.[0]?.motivo ?? 'no se pudo subir');

        const leido = leerDelNombre(fichero.name);
        const duracionS = await duracionDe(fichero);
        await fetch('/api/admin/episodios', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            titulo: leido.titulo,
            tipo: leido.tipo,
            estado: 'borrador',
            ruta: subido.ruta,
            bytes: fichero.size,
            duracionS,
            publicadoEn: new Date(leido.fecha).toISOString(),
          }),
        });
        altas += 1;
      } catch (e) {
        setError(`${fichero.name}: ${(e as Error).message}`);
      }
    }

    setSubiendo(null);
    if (ficheroRef.current) ficheroRef.current.value = '';
    if (altas > 0) {
      setAviso(
        `${altas} ${altas === 1 ? 'episodio subido' : 'episodios subidos'} como BORRADOR. ` +
          'Revisa el título y la fecha antes de publicar: al publicar se avisa a los suscriptores.'
      );
    }
    await cargar();
  };

  /* ---------- lo que se ve ---------- */

  const visibles = useMemo(() => {
    if (!episodios) return [];
    const q = plano(busca.trim());
    return episodios.filter(
      (e) =>
        (filtroTipo === 'todos' || e.tipo === filtroTipo) &&
        (q === '' || plano(e.titulo).includes(q))
    );
  }, [episodios, busca, filtroTipo]);

  /* Agrupados por año y mes, que es el archivo de verdad. */
  const grupos = useMemo(() => {
    const mapa = new Map<string, { anio: number; mes: number; lista: Episodio[] }>();
    for (const e of visibles) {
      const f = e.publicadoEn ? new Date(e.publicadoEn) : null;
      const anio = f ? f.getFullYear() : 0;
      const mes = f ? f.getMonth() + 1 : 0;
      const clave = `${anio}-${mes}`;
      if (!mapa.has(clave)) mapa.set(clave, { anio, mes, lista: [] });
      mapa.get(clave)!.lista.push(e);
    }
    return [...mapa.entries()]
      .map(([clave, v]) => ({ clave, ...v }))
      .sort((a, b) => b.anio - a.anio || b.mes - a.mes);
  }, [visibles]);

  /* Buscando se abre todo: si no, hay que ir mes por mes a ver dónde cayó. */
  const buscando = busca.trim() !== '' || filtroTipo !== 'todos';

  const alternar = (clave: string) => {
    setAbiertos((previos) => {
      const s = new Set(previos);
      if (s.has(clave)) s.delete(clave);
      else s.add(clave);
      return s;
    });
  };

  const totales = useMemo(() => {
    const t = { total: 0, informativos: 0, agendas: 0, sinAudio: 0, borradores: 0, sinTipo: 0 };
    for (const e of episodios ?? []) {
      t.total += 1;
      if (e.tipo === 'informativo') t.informativos += 1;
      if (e.tipo === 'agenda') t.agendas += 1;
      if (e.tipo === 'otro') t.sinTipo += 1;
      if (!e.ruta) t.sinAudio += 1;
      if (e.estado === 'borrador') t.borradores += 1;
    }
    return t;
  }, [episodios]);

  const abrir = async (id: number) => {
    const r = await fetch(`/api/admin/episodios?id=${id}`);
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? 'No se pudo abrir el episodio');
    setEditando(d.episodio);
  };

  if (!episodios) {
    return (
      <p className="flex items-center gap-2 py-10 text-sm text-zinc-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando el archivo de podcast…
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {/* ---------- cabecera con el estado del archivo ---------- */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-3">
          <Radio className="h-5 w-5 text-brand-600" />
          <div>
            <h2 className="font-serif-title text-lg font-black">Podcast · Informativos</h2>
            <p className="text-xs text-zinc-500">
              {totales.total} episodios · {totales.informativos} informativos ·{' '}
              {totales.agendas} agendas · {meses.length} meses de archivo
            </p>
          </div>

          <label className="ml-auto flex cursor-pointer items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-700">
            {subiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {subiendo ? 'Subiendo…' : 'Subir audio'}
            <input
              ref={ficheroRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.ogg,.wav"
              multiple
              className="hidden"
              onChange={(e) => subir(e.target.files)}
            />
          </label>
        </div>

        {/* Lo que hay que mirar, no una lista de números bonitos. */}
        {(totales.borradores > 0 || totales.sinAudio > 0 || totales.sinTipo > 0) && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {totales.borradores > 0 && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 font-bold text-amber-700 dark:text-amber-400">
                {totales.borradores} sin publicar
              </span>
            )}
            {totales.sinAudio > 0 && (
              <span className="rounded-full bg-red-500/15 px-2.5 py-1 font-bold text-red-700 dark:text-red-400">
                {totales.sinAudio} sin audio
              </span>
            )}
            {totales.sinTipo > 0 && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 font-bold text-amber-700 dark:text-amber-400">
                {totales.sinTipo} sin clasificar
              </span>
            )}
          </div>
        )}

        {subiendo && (
          <p className="mt-3 truncate text-xs text-zinc-500">Subiendo {subiendo}…</p>
        )}
      </div>

      {error && (
        <p className="flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </p>
      )}
      {aviso && (
        <p className="flex items-start gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
          <Check className="mt-0.5 h-4 w-4 shrink-0" /> {aviso}
        </p>
      )}

      {/* ---------- filtros ---------- */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por título…"
            className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
        {(['todos', 'informativo', 'agenda', 'otro'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFiltroTipo(t)}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              filtroTipo === t
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
            }`}
          >
            {t === 'todos' ? 'Todos' : t === 'otro' ? 'Sin clasificar' : SELLO[t].texto}
          </button>
        ))}
      </div>

      {/* ---------- el archivo, por meses ---------- */}
      {grupos.length === 0 && (
        <p className="py-8 text-center text-sm text-zinc-500">No hay episodios que coincidan.</p>
      )}

      <div className="space-y-2">
        {grupos.map((g) => {
          const abierto = buscando || abiertos.has(g.clave);
          return (
            <div
              key={g.clave}
              className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800"
            >
              <button
                onClick={() => alternar(g.clave)}
                className="flex w-full items-center gap-3 bg-zinc-50 px-4 py-3 text-left transition-colors hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                {abierto ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                )}
                <CalendarDays className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="font-serif-title text-base font-bold capitalize">
                  {g.anio === 0 ? 'Sin fecha' : `${MESES[g.mes - 1]} ${g.anio}`}
                </span>
                <span className="ml-auto font-mono text-xs tabular-nums text-zinc-500">
                  {g.lista.length}
                </span>
              </button>

              {abierto && (
                <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {g.lista.map((e) => (
                    <li
                      key={e.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                    >
                      <span className="w-14 shrink-0 font-mono text-xs tabular-nums text-zinc-500">
                        {dia(e.publicadoEn)}
                      </span>

                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${SELLO[e.tipo].clase}`}
                      >
                        {SELLO[e.tipo].texto}
                      </span>

                      <span className="min-w-[10rem] flex-1 truncate text-sm font-semibold">
                        {e.titulo}
                      </span>

                      {e.estado === 'borrador' && (
                        <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                          Borrador
                        </span>
                      )}
                      {!e.ruta && (
                        <span className="shrink-0 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700 dark:text-red-400">
                          Sin audio
                        </span>
                      )}

                      <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-400">
                        {reloj(e.duracionS)} · {pesa(e.bytes)}
                      </span>

                      <button
                        onClick={() => abrir(e.id)}
                        className="shrink-0 rounded p-1.5 text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                        aria-label={`Editar ${e.titulo}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {editando && (
        <FichaEpisodio
          episodio={editando}
          ocupado={ocupado}
          onCerrar={() => setEditando(null)}
          onGuardar={async (datos) => {
            const d = await pedir('PUT', { id: editando.id, datos });
            if (d) {
              setEditando(null);
              setAviso('Episodio guardado.');
            }
          }}
          onBorrar={async () => {
            const d = await pedir('DELETE', undefined, `?id=${editando.id}`);
            if (d) {
              setEditando(null);
              setAviso('Ficha borrada. El audio sigue en la biblioteca de medios.');
            }
          }}
        />
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- */

const FichaEpisodio: React.FC<{
  episodio: Episodio;
  ocupado: boolean;
  onCerrar: () => void;
  onGuardar: (datos: Record<string, unknown>) => void;
  onBorrar: () => void;
}> = ({ episodio, ocupado, onCerrar, onGuardar, onBorrar }) => {
  const [titulo, setTitulo] = useState(episodio.titulo);
  const [tipo, setTipo] = useState<Tipo>(episodio.tipo);
  const [estado, setEstado] = useState<Estado>(episodio.estado);
  const [fecha, setFecha] = useState(paraInput(episodio.publicadoEn));
  const [descripcion, setDescripcion] = useState(episodio.descripcion ?? '');
  const [confirmando, setConfirmando] = useState(false);

  const publicandoPorPrimeraVez = episodio.estado === 'borrador' && estado === 'publicado';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      onClick={onCerrar}
    >
      <div
        className="my-8 w-full max-w-2xl rounded-xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center gap-2">
          <Mic className="h-5 w-5 text-brand-600" />
          <h3 className="font-serif-title text-lg font-black">Episodio {episodio.id}</h3>
          <button
            onClick={onCerrar}
            className="ml-auto text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            Cerrar
          </button>
        </div>

        {/* Se puede escuchar antes de publicarlo. Publicar avisa a medio mundo. */}
        {episodio.ruta && (
          <audio
            controls
            preload="none"
            src={`/podcast-download/${episodio.id}/${episodio.slug}.mp3`}
            className="mb-4 w-full"
          />
        )}

        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
              Título
            </span>
            <input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                Programa
              </span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as Tipo)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="informativo">Informativo</option>
                <option value="agenda">Agenda</option>
                <option value="otro">Sin clasificar</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                Estado
              </span>
              <select
                value={estado}
                onChange={(e) => setEstado(e.target.value as Estado)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="borrador">Borrador</option>
                <option value="publicado">Publicado</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
                Emisión
              </span>
              <input
                type="datetime-local"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500">
              Descripción
            </span>
            <textarea
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              rows={4}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
          </label>
        </div>

        {/*
          El guid a la vista, y sin poder tocarlo.

          Es lo que identifica el episodio en Spotify y Apple. Se enseña porque
          cuando algo va mal en un agregador es el primer dato que hace falta, y
          no se deja editar porque cambiarlo reenvía el aviso a todos los
          suscriptores de un episodio que ya oyeron.
        */}
        <div className="mt-4 rounded-lg bg-zinc-100 p-3 dark:bg-zinc-800/60">
          <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">
            Identificador en las plataformas (no se cambia)
          </p>
          <p className="mt-1 break-all font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
            {episodio.guid ?? '—'}
          </p>
          <p className="mt-2 break-all font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
            /podcast-download/{episodio.id}/{episodio.slug}.mp3
          </p>
        </div>

        {publicandoPorPrimeraVez && (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            Al publicarlo entrará en el feed y los agregadores avisarán a los suscriptores.
            Comprueba el título y la fecha: eso no se deshace.
          </p>
        )}

        <div className="mt-5 flex items-center gap-2">
          <button
            disabled={ocupado}
            onClick={() =>
              onGuardar({
                titulo,
                tipo,
                estado,
                descripcion,
                publicadoEn: fecha ? new Date(fecha).toISOString() : null,
              })
            }
            className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
          >
            {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Guardar
          </button>

          {confirmando ? (
            <>
              <span className="text-xs text-zinc-500">¿Seguro?</span>
              <button
                onClick={onBorrar}
                className="rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-700"
              >
                Sí, borrar la ficha
              </button>
              <button
                onClick={() => setConfirmando(false)}
                className="text-sm text-zinc-500 hover:underline"
              >
                No
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmando(true)}
              className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-500/10"
            >
              <Trash2 className="h-4 w-4" /> Borrar ficha
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
