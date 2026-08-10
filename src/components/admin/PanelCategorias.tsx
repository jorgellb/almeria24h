import React, { useState } from 'react';
import { Plus, Save, Trash2, Loader2, Check, AlertCircle, EyeOff } from 'lucide-react';
import { CampoSeo } from './CampoSeo';
import { Bloque, Campo } from './PanelEntradas';
import type { Categoria } from '../../lib/cms/types';

interface Props {
  categorias: Categoria[];
  onCambio: () => void;
}

export const PanelCategorias: React.FC<Props> = ({ categorias, onCambio }) => {
  const [creando, setCreando] = useState(false);

  /*
    Cada subsección va justo detrás de la suya. Ordenadas sólo por `orden`, los
    catorce municipios quedaban repartidos por toda la lista y no había forma
    de ver de un vistazo qué cuelga de qué.
  */
  const ordenadas = React.useMemo(() => {
    const principales = categorias.filter((c) => !c.padreId);
    const hijasDe = (id: number) => categorias.filter((c) => c.padreId === id);
    return principales.flatMap((p) => [p, ...hijasDe(p.id)]);
  }, [categorias]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-500">
          El orden define la posición en el menú. Las ocultas siguen existiendo
          pero no se muestran. Una sección puede colgar de otra: los municipios
          cuelgan de Pueblos.
        </p>
        <button
          onClick={() => setCreando(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-600 text-white text-sm font-extrabold uppercase tracking-wide hover:bg-brand-700 shrink-0"
        >
          <Plus className="w-4 h-4" /> Nueva categoría
        </button>
      </div>

      {creando && (
        <Ficha
          inicial={{ nombre: '', slug: '', orden: 100, visible: true }}
          todas={categorias}
          onGuardado={() => {
            setCreando(false);
            onCambio();
          }}
          onCancelar={() => setCreando(false)}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {ordenadas.map((categoria) => (
          <Ficha
            key={categoria.id}
            inicial={categoria}
            todas={categorias}
            onGuardado={onCambio}
          />
        ))}
      </div>
    </div>
  );
};

const Ficha: React.FC<{
  inicial: Partial<Categoria>;
  todas: Categoria[];
  onGuardado: () => void;
  onCancelar?: () => void;
}> = ({ inicial, todas, onGuardado, onCancelar }) => {
  const [datos, setDatos] = useState<Partial<Categoria>>(inicial);
  const [estado, setEstado] = useState<'limpio' | 'guardando' | 'guardado' | 'error'>('limpio');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(!inicial.id);

  const esNueva = !inicial.id;
  const cambiar = (patch: Record<string, unknown>) => {
    setDatos((prev) => ({ ...prev, ...patch }));
    setEstado('limpio');
  };

  const guardar = async () => {
    setEstado('guardando');
    setMensaje(null);

    const cuerpo = {
      nombre: datos.nombre ?? '',
      slug: datos.slug ?? '',
      descripcion: datos.descripcion ?? null,
      orden: datos.orden ?? 100,
      visible: datos.visible ?? true,
      padreId: datos.padreId ?? null,
      metaTitulo: datos.metaTitulo ?? null,
      metaDescripcion: datos.metaDescripcion ?? null,
      metaImagen: datos.metaImagen ?? null,
      noindex: datos.noindex ?? false,
    };

    const r = await fetch('/api/admin/categorias', {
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

    setDatos(d.categoria);
    setEstado('guardado');
    onGuardado();
    if (esNueva) onCancelar?.();
  };

  const borrar = async () => {
    if (!inicial.id) return;
    const aviso =
      `¿Borrar la categoría «${datos.nombre}»?\n\n` +
      'Las entradas NO se borran: sólo dejan de pertenecer a esta categoría.';
    if (!confirm(aviso)) return;

    await fetch(`/api/admin/categorias?id=${inicial.id}`, { method: 'DELETE' });
    onGuardado();
  };

  return (
    <article className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
      <header className="flex items-center justify-between gap-2">
        <button
          onClick={() => setAbierto((v) => !v)}
          className="flex items-center gap-2 min-w-0 text-left"
        >
          <span className="font-mono text-[11px] font-bold px-2 py-1 rounded bg-zinc-900 text-white dark:bg-zinc-700 shrink-0">
            {datos.orden ?? 100}
          </span>
          <span className="min-w-0">
            <span className="block font-serif-title text-lg font-bold truncate">
              {/* Sangría visual: se ve de un vistazo qué cuelga de qué. */}
              {datos.padreId ? <span className="text-zinc-400">└ </span> : null}
              {datos.nombre || 'Sin nombre'}
            </span>
            <span className="block text-[11px] font-mono text-zinc-500 truncate">
              /seccion/{datos.slug || '…'}
              {inicial.numEntradas !== undefined && <> · {inicial.numEntradas} entradas</>}
            </span>
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {datos.visible === false && <EyeOff className="w-4 h-4 text-zinc-400" />}
          {estado === 'guardado' && <Check className="w-4 h-4 text-emerald-600" />}
        </div>
      </header>

      {abierto && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Nombre" value={datos.nombre ?? ''} onChange={(v) => cambiar({ nombre: v })} placeholder="Sucesos" />
            <Campo etiqueta="Slug" value={datos.slug ?? ''} onChange={(v) => cambiar({ slug: v })} placeholder="sucesos" />
          </div>

          <Campo
            etiqueta="Descripción"
            value={datos.descripcion ?? ''}
            onChange={(v) => cambiar({ descripcion: v })}
            ayuda="Se muestra en la cabecera de la página de la categoría."
          />

          <label className="block">
            <span className="block text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1">
              Sección superior
            </span>
            <select
              value={datos.padreId ?? ''}
              onChange={(e) =>
                cambiar({ padreId: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
            >
              <option value="">Ninguna (es una sección principal)</option>
              {todas
                /*
                  No puede colgar de sí misma ni de otra que ya cuelgue: el
                  servidor lo rechaza igualmente, pero ofrecerlo aquí sería
                  invitar a un error que luego hay que explicar.
                */
                .filter((c) => c.id !== inicial.id && !c.padreId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
            </select>
          </label>

          <div className="flex items-end gap-4">
            <label className="block w-24">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1">Orden</span>
              <input
                type="number"
                value={datos.orden ?? 100}
                onChange={(e) => cambiar({ orden: Number(e.target.value) })}
                className="w-full text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
              />
            </label>

            <label className="flex items-center gap-2 text-sm cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={datos.visible ?? true}
                onChange={(e) => cambiar({ visible: e.target.checked })}
                className="accent-brand-600 w-4 h-4"
              />
              Visible en el menú
            </label>
          </div>

          <CampoSeo
            datos={datos}
            onChange={cambiar}
            urlPrevia={`/seccion/${datos.slug || 'seccion'}`}
            tituloPorDefecto={datos.nombre ?? ''}
            descripcionPorDefecto={datos.descripcion ?? ''}
          />

          <footer className="flex items-center justify-between gap-2 pt-1">
            {esNueva ? (
              <button onClick={onCancelar} className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
                Cancelar
              </button>
            ) : (
              <button onClick={borrar} className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-red-600">
                <Trash2 className="w-3.5 h-3.5" /> Borrar
              </button>
            )}

            <div className="flex items-center gap-3">
              {estado === 'error' && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600">
                  <AlertCircle className="w-3.5 h-3.5" /> {mensaje}
                </span>
              )}
              <button
                onClick={guardar}
                disabled={estado === 'guardando'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-extrabold uppercase tracking-wide hover:bg-brand-700 disabled:opacity-50"
              >
                {estado === 'guardando' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Guardar
              </button>
            </div>
          </footer>
        </div>
      )}
    </article>
  );
};
