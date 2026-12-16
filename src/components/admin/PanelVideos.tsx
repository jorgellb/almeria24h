import React, { useCallback, useEffect, useId, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Check, Loader2, Plus, Trash2, MonitorPlay } from 'lucide-react';
import { CANAL_URL, idDeYoutube, miniaturaDe, urlPublica, type Video } from '../../lib/video/youtube';

/**
 * Los vídeos que salen en el bloque «En vídeo» de la portada.
 *
 * LA LISTA ES CURADA, Y NO POR PEREZA. Se probaron tres formas de sacar los
 * shorts de un canal automáticamente y sin clave de API, y ninguna funciona: el
 * RSS no dice cuáles son shorts, la redirección de `/shorts/` muere en la
 * página de consentimiento de la UE y el oEmbed devuelve las medidas del
 * reproductor y no las del vídeo.
 *
 * Pero además, aunque funcionara, sacar los quince últimos vídeos a la portada
 * sin que nadie los mire es lo que ningún diario hace con su primera página. En
 * el canal hay ahora mismo cuatro clips casi idénticos de un incendio: eso
 * automatizado son cuatro huecos de portada gastados en lo mismo.
 *
 * Lo que sí se automatiza es el trabajo aburrido: el botón de abajo trae los
 * últimos del canal y se añaden de un clic, sin copiar direcciones a mano.
 */

interface Sugerencia {
  youtubeId: string;
  titulo: string;
  fecha: string | null;
}

export const PanelVideos: React.FC = () => {
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [sugerencias, setSugerencias] = useState<Sugerencia[] | null>(null);
  const [pegado, setPegado] = useState('');
  const idPegado = useId();
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/videos');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudieron cargar');
      setVideos(d.videos ?? []);
      setMensaje(null);
    } catch (error) {
      setMensaje((error as Error).message);
      setVideos([]);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  /** Lo que devuelva la API sobre el despliegue, dicho en pantalla. */
  const contarDespliegue = (d: unknown) => {
    const estado = (d as { estado?: string } | null)?.estado;
    if (estado === 'sin-configurar') {
      setAviso('Guardado, pero falta DEPLOY_HOOK_URL: la portada no cambiará hasta el próximo despliegue.');
    } else if (estado === 'fallo') {
      setAviso('Guardado, pero el despliegue no salió. La portada seguirá como estaba.');
    } else {
      setAviso(null);
    }
  };

  const anadir = async (url: string, titulo = '') => {
    if (!url.trim() || ocupado) return;
    setOcupado(true);
    setMensaje(null);
    try {
      const r = await fetch('/api/admin/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, titulo }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo añadir');
      contarDespliegue(d.despliegue);
      setPegado('');
      await cargar();
    } catch (error) {
      setMensaje((error as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const guardar = async (id: number, cambios: Record<string, unknown>) => {
    setVideos((antes) => antes?.map((v) => (v.id === id ? ({ ...v, ...cambios } as Video) : v)) ?? antes);
    try {
      const r = await fetch('/api/admin/videos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...cambios }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar');
      contarDespliegue(d.despliegue);
    } catch (error) {
      setMensaje((error as Error).message);
      cargar();
    }
  };

  const retirar = async (id: number) => {
    try {
      const r = await fetch(`/api/admin/videos?id=${id}`, { method: 'DELETE' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo retirar');
      contarDespliegue(d.despliegue);
      await cargar();
    } catch (error) {
      setMensaje((error as Error).message);
    }
  };

  /**
   * Sube o baja un vídeo intercambiando su orden con el vecino.
   *
   * Se intercambian los dos valores en vez de renumerar la lista entera: son
   * dos guardados en lugar de veinte, y así reordenar no reescribe filas que
   * nadie ha tocado.
   */
  const mover = async (indice: number, paso: -1 | 1) => {
    if (!videos) return;
    const otro = indice + paso;
    if (otro < 0 || otro >= videos.length) return;
    const a = videos[indice];
    const b = videos[otro];
    await Promise.all([
      guardar(a.id, { orden: b.orden }),
      guardar(b.id, { orden: a.orden }),
    ]);
    await cargar();
  };

  const traerDelCanal = async () => {
    setOcupado(true);
    setMensaje(null);
    try {
      const r = await fetch('/api/admin/videos?canal=1');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo leer el canal');
      setSugerencias(d.sugerencias ?? []);
    } catch (error) {
      setMensaje((error as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const yaPuestos = new Set((videos ?? []).map((v) => v.youtube_id));
  const valido = idDeYoutube(pegado) !== null;

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="font-serif-title text-xl font-black">Vídeos de portada</h2>
        <p className="mt-1 text-sm text-zinc-500">
          La fila «En vídeo» de la home. Se eligen a mano: YouTube no permite
          sacar sólo los shorts de un canal sin clave de API, y de todos modos la
          portada no debe llenarse sola con lo último que se haya subido.
        </p>
      </div>

      {aviso && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {aviso}
        </p>
      )}
      {mensaje && (
        <p className="inline-flex items-center gap-1.5 text-sm font-bold text-red-600">
          <AlertCircle className="h-4 w-4" /> {mensaje}
        </p>
      )}

      {/* ── Pegar una dirección ── */}
      <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <label htmlFor={idPegado} className="block text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          Pega la dirección del vídeo
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            id={idPegado}
            type="text"
            value={pegado}
            onChange={(e) => setPegado(e.target.value)}
            placeholder="youtube.com/shorts/… · youtu.be/… · o el identificador"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="button"
            onClick={() => anadir(pegado)}
            disabled={!valido || ocupado}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Añadir
          </button>
        </div>
        {pegado && !valido && (
          <p className="mt-1.5 text-xs font-bold text-red-600">
            No reconozco ninguna dirección de YouTube ahí.
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={traerDelCanal}
            disabled={ocupado}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide hover:border-brand-600 hover:text-brand-600 disabled:opacity-50 dark:border-zinc-700"
          >
            {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MonitorPlay className="h-3.5 w-3.5" />}
            Traer los últimos del canal
          </button>
          <a
            href={CANAL_URL}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-zinc-500 hover:text-brand-600"
          >
            Abrir el canal
          </a>
        </div>

        {sugerencias && (
          <div className="mt-3">
            {sugerencias.length === 0 ? (
              <p className="text-sm text-zinc-500">El canal no ha devuelto vídeos.</p>
            ) : (
              <>
                <p className="mb-2 text-xs text-zinc-500">
                  Últimos del canal. Comprueba cuáles son verticales antes de
                  añadirlos: el feed no lo dice, y uno apaisado en la fila se ve
                  con franjas negras.
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {sugerencias.map((s) => {
                    const puesto = yaPuestos.has(s.youtubeId);
                    return (
                      <button
                        key={s.youtubeId}
                        type="button"
                        disabled={puesto || ocupado}
                        onClick={() => anadir(urlPublica(s.youtubeId), s.titulo)}
                        className={`group overflow-hidden rounded-lg border text-left transition-colors ${
                          puesto
                            ? 'border-emerald-500/50 opacity-60'
                            : 'border-zinc-200 hover:border-brand-600 dark:border-zinc-700'
                        }`}
                      >
                        <img
                          src={miniaturaDe(s.youtubeId)}
                          alt=""
                          loading="lazy"
                          className="aspect-video w-full bg-zinc-900 object-cover"
                        />
                        <span className="block p-2 text-[11px] leading-snug line-clamp-2">
                          {puesto && <Check className="mr-1 inline h-3 w-3 text-emerald-600" />}
                          {s.titulo || s.youtubeId}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── La lista ── */}
      {videos === null ? (
        <p className="flex items-center gap-2 py-10 text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : videos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 py-10 text-center text-sm text-zinc-500 dark:border-zinc-700">
          Todavía no hay vídeos. Sin ninguno, el bloque no sale en la portada.
        </p>
      ) : (
        <ul className="space-y-2">
          {videos.map((v, i) => (
            <li
              key={v.id}
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                v.activo
                  ? 'border-zinc-200 dark:border-zinc-800'
                  : 'border-dashed border-zinc-300 opacity-60 dark:border-zinc-700'
              }`}
            >
              <img
                src={miniaturaDe(v.youtube_id)}
                alt=""
                loading="lazy"
                className="h-14 w-24 shrink-0 rounded bg-zinc-900 object-cover"
              />

              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={v.titulo}
                  onChange={(e) =>
                    setVideos((a) => a?.map((x) => (x.id === v.id ? { ...x, titulo: e.target.value } : x)) ?? a)
                  }
                  /* Se guarda al salir del campo, no en cada tecla: cada
                     guardado es un viaje a la base y además pide un despliegue. */
                  onBlur={() => guardar(v.id, { titulo: v.titulo })}
                  placeholder="Título en la portada"
                  className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 font-serif-title text-[15px] font-bold hover:border-zinc-300 focus:border-brand-600 focus:outline-none dark:hover:border-zinc-700"
                />
                <a
                  href={urlPublica(v.youtube_id)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 block font-mono text-[11px] text-zinc-400 hover:text-brand-600"
                >
                  {v.youtube_id}
                </a>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Boton etiqueta="Subir" onPulsar={() => mover(i, -1)} desactivado={i === 0}>
                  <ArrowUp className="h-4 w-4" />
                </Boton>
                <Boton
                  etiqueta="Bajar"
                  onPulsar={() => mover(i, 1)}
                  desactivado={i === videos.length - 1}
                >
                  <ArrowDown className="h-4 w-4" />
                </Boton>

                <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={v.activo}
                    onChange={(e) => guardar(v.id, { activo: e.target.checked })}
                    className="h-4 w-4 accent-brand-600"
                  />
                  Visible
                </label>

                <Boton etiqueta="Retirar" onPulsar={() => retirar(v.id)} peligro>
                  <Trash2 className="h-4 w-4" />
                </Boton>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="text-sm text-zinc-500">
        La portada se arma al desplegar, así que cada cambio pide un despliegue
        automáticamente. Tarda un par de minutos en verse.
      </p>
    </div>
  );
};

const Boton: React.FC<{
  etiqueta: string;
  onPulsar: () => void;
  desactivado?: boolean;
  peligro?: boolean;
  children: React.ReactNode;
}> = ({ etiqueta, onPulsar, desactivado, peligro, children }) => (
  <button
    type="button"
    onClick={onPulsar}
    disabled={desactivado}
    title={etiqueta}
    aria-label={etiqueta}
    className={`grid h-8 w-8 place-items-center rounded-lg transition-colors disabled:opacity-25 ${
      peligro
        ? 'text-zinc-400 hover:bg-red-500/10 hover:text-red-600'
        : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white'
    }`}
  >
    {children}
  </button>
);
