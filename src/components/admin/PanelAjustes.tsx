import React, { useCallback, useEffect, useState } from 'react';
import { Save, Loader2, Check, AlertCircle, RotateCcw } from 'lucide-react';
// Sólo tipos y límites: importar el módulo con las consultas arrastraría `pg`
// al navegador y dejaría el panel sin montar.
import {
  AJUSTES_POR_DEFECTO,
  LIMITES_AJUSTES,
  type AjustesSitio,
} from '../../lib/cms/ajustesTipos';

/**
 * Ajustes del sitio.
 *
 * La vista previa aplica los tamaños en el momento, sin guardar, para poder
 * tantear el logo sin desplegar. Lo guardado es lo que verá la web.
 */
export const PanelAjustes: React.FC = () => {
  const [ajustes, setAjustes] = useState<AjustesSitio | null>(null);
  const [estado, setEstado] = useState<'limpio' | 'guardando' | 'guardado' | 'error'>('limpio');
  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/ajustes');
    const d = await r.json();
    if (!r.ok) {
      setMensaje(d.error ?? 'No se pudieron cargar los ajustes');
      setEstado('error');
      return;
    }
    setAjustes(d.ajustes);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const cambiar = (patch: Partial<AjustesSitio>) => {
    setAjustes((prev) => (prev ? { ...prev, ...patch } : prev));
    setEstado('limpio');
  };

  const guardar = async () => {
    if (!ajustes) return;
    setEstado('guardando');
    setMensaje(null);

    const r = await fetch('/api/admin/ajustes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ajustes),
    });
    const d = await r.json();

    if (!r.ok) {
      setEstado('error');
      setMensaje(d.error ?? 'No se pudo guardar');
      return;
    }
    setAjustes(d.ajustes);
    setEstado('guardado');
  };

  if (!ajustes) {
    return (
      <p className="flex items-center gap-2 text-zinc-500 py-12">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
      </p>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-5">
        <div>
          <h2 className="font-serif-title text-xl font-black">Tamaño del logo</h2>
          <p className="mt-1 text-sm text-zinc-500">
            La vista previa cambia al instante; en la web se aplica al guardar.
          </p>
        </div>

        {/* Vista previa: el logo real, al tamaño que se está eligiendo. */}
        <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900 p-5 flex items-center justify-center">
          <img
            src="/img/Actualidad-Almanzora_Logo2.jpg"
            alt="Vista previa del logo"
            className="logo-marca"
            style={{ height: ajustes.logoAltoEscritorio, mixBlendMode: 'multiply' }}
          />
        </div>

        <Deslizador
          etiqueta="Cabecera en escritorio"
          valor={ajustes.logoAltoEscritorio}
          limites={LIMITES_AJUSTES.logoAltoEscritorio}
          onChange={(v) => cambiar({ logoAltoEscritorio: v })}
        />
        <Deslizador
          etiqueta="Cabecera en móvil"
          valor={ajustes.logoAltoMovil}
          limites={LIMITES_AJUSTES.logoAltoMovil}
          onChange={(v) => cambiar({ logoAltoMovil: v })}
        />
        <Deslizador
          etiqueta="Pie de página"
          valor={ajustes.logoAltoPie}
          limites={LIMITES_AJUSTES.logoAltoPie}
          onChange={(v) => cambiar({ logoAltoPie: v })}
        />

        <footer className="flex items-center justify-between gap-3 pt-1">
          <button
            onClick={() => cambiar(AJUSTES_POR_DEFECTO)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Valores por defecto
          </button>

          <div className="flex items-center gap-3">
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
            <button
              onClick={guardar}
              disabled={estado === 'guardando'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-extrabold uppercase tracking-wide hover:bg-brand-700 disabled:opacity-50"
            >
              {estado === 'guardando' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Guardar
            </button>
          </div>
        </footer>
      </section>

      <p className="text-sm text-zinc-500">
        La portada se construye por adelantado, así que el cambio se ve ahí en el
        siguiente despliegue —como mucho diez minutos—. Las fichas de noticia y
        las páginas de sección lo cogen en menos de un minuto.
      </p>
    </div>
  );
};

const Deslizador: React.FC<{
  etiqueta: string;
  valor: number;
  limites: { minimo: number; maximo: number };
  onChange: (v: number) => void;
}> = ({ etiqueta, valor, limites, onChange }) => (
  <label className="block">
    <span className="flex items-baseline justify-between text-xs font-bold uppercase tracking-wide text-zinc-500 mb-2">
      {etiqueta}
      <span className="font-mono text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
        {valor} px
      </span>
    </span>
    <input
      type="range"
      min={limites.minimo}
      max={limites.maximo}
      step={2}
      value={valor}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-brand-600"
    />
  </label>
);
