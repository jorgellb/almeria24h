import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Save, LogOut, Check, AlertCircle, Loader2, GripVertical } from 'lucide-react';
import {
  DEFAULT_ROTATION_MS,
  MAX_ROTATION_MS,
  MIN_ROTATION_MS,
  type AdMedia,
  type AdMediaType,
  type AdSlot,
} from '../data/ads';

const TIPOS: { value: AdMediaType; label: string; ayuda: string }[] = [
  { value: 'image', label: 'Imagen', ayuda: 'URL de la imagen (300×600)' },
  { value: 'video', label: 'Vídeo', ayuda: 'URL de un fichero .mp4' },
  { value: 'youtube', label: 'YouTube', ayuda: 'Pega la URL del vídeo o su ID' },
];

export const AdminPanel: React.FC = () => {
  const [slots, setSlots] = useState<AdSlot[] | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setError(null);
    const response = await fetch('/api/admin/slots');
    if (response.status === 401) {
      setNeedsLogin(true);
      return;
    }
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? 'No se pudieron cargar los anuncios');
      return;
    }
    setNeedsLogin(false);
    setSlots(data.slots);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (needsLogin) return <Login onDone={cargar} />;

  if (!slots) {
    return (
      <p className="flex items-center gap-2 text-zinc-500 py-12">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
      </p>
    );
  }

  const izquierda = slots.filter((s) => s.id.startsWith('izq'));
  const derecha = slots.filter((s) => s.id.startsWith('der'));

  return (
    <div className="space-y-8">
      {error && <Aviso tono="error">{error}</Aviso>}

      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-500">
          Los cambios se ven en la web en menos de un minuto. No hace falta desplegar.
        </p>
        <button
          onClick={async () => {
            await fetch('/api/admin/login', { method: 'DELETE' });
            setNeedsLogin(true);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-brand-600"
        >
          <LogOut className="w-4 h-4" /> Salir
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
        <Columna titulo="Raíl izquierdo" nota="Sólo visible a partir de 1800px" slots={izquierda} onSaved={cargar} />
        <Columna titulo="Raíl derecho" nota="Visible a partir de 1400px" slots={derecha} onSaved={cargar} />
      </div>
    </div>
  );
};

const Columna: React.FC<{
  titulo: string;
  nota: string;
  slots: AdSlot[];
  onSaved: () => void;
}> = ({ titulo, nota, slots, onSaved }) => (
  <section className="space-y-4">
    <div className="border-b-2 border-zinc-900 dark:border-zinc-100 pb-2">
      <h2 className="font-serif-title text-xl font-black uppercase">{titulo}</h2>
      <p className="text-xs text-zinc-500 mt-0.5">{nota}</p>
    </div>
    {slots.map((slot) => (
      <SlotEditor key={slot.id} slot={slot} onSaved={onSaved} />
    ))}
  </section>
);

const SlotEditor: React.FC<{ slot: AdSlot; onSaved: () => void }> = ({ slot, onSaved }) => {
  const [borrador, setBorrador] = useState<AdSlot>(slot);
  const [estado, setEstado] = useState<'limpio' | 'guardando' | 'guardado' | 'error'>('limpio');
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => setBorrador(slot), [slot]);

  const cambiar = (patch: Partial<AdSlot>) => {
    setBorrador((prev) => ({ ...prev, ...patch }));
    setEstado('limpio');
    setMensaje(null);
  };

  const guardar = async () => {
    setEstado('guardando');
    setMensaje(null);

    const response = await fetch('/api/admin/slots', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: borrador.id,
        patch: {
          advertiser: borrador.advertiser ?? null,
          href: borrador.href ?? null,
          media: borrador.media,
          rotationMs: borrador.rotationMs ?? null,
          html: borrador.html ?? null,
          active: borrador.active !== false,
        },
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      setEstado('error');
      setMensaje(data.error ?? 'No se pudo guardar');
      return;
    }
    setEstado('guardado');
    onSaved();
  };

  const vaciar = async () => {
    if (!confirm(`¿Vaciar el hueco ${borrador.id}? Se retira la campaña de la web.`)) return;
    await fetch(`/api/admin/slots?id=${encodeURIComponent(borrador.id)}`, { method: 'DELETE' });
    onSaved();
  };

  const tienePiezas = borrador.media.length > 0;

  return (
    <article className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-zinc-900 text-white dark:bg-zinc-700">
            {borrador.id}
          </span>
          <span className="text-sm text-zinc-500">{borrador.label}</span>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={borrador.active !== false}
            onChange={(e) => cambiar({ active: e.target.checked })}
            className="accent-brand-600 w-4 h-4"
          />
          Activo
        </label>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Campo
          etiqueta="Anunciante"
          value={borrador.advertiser ?? ''}
          onChange={(v) => cambiar({ advertiser: v || undefined })}
          placeholder="Muebles Vera"
        />
        <Campo
          etiqueta="Enlace al pulsar"
          value={borrador.href ?? ''}
          onChange={(v) => cambiar({ href: v || undefined })}
          placeholder="https://cliente.es"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wide text-zinc-500">
            Piezas ({borrador.media.length})
          </span>
          <button
            onClick={() =>
              cambiar({ media: [...borrador.media, { type: 'image', url: '' }] })
            }
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" /> Añadir
          </button>
        </div>

        {borrador.media.map((pieza, index) => (
          <PiezaEditor
            key={index}
            pieza={pieza}
            onChange={(nueva) =>
              cambiar({ media: borrador.media.map((p, i) => (i === index ? nueva : p)) })
            }
            onRemove={() =>
              cambiar({ media: borrador.media.filter((_, i) => i !== index) })
            }
            onMove={(dir) => {
              const destino = index + dir;
              if (destino < 0 || destino >= borrador.media.length) return;
              const copia = [...borrador.media];
              [copia[index], copia[destino]] = [copia[destino], copia[index]];
              cambiar({ media: copia });
            }}
          />
        ))}

        {!tienePiezas && (
          <p className="text-xs text-zinc-500 italic">
            Sin piezas: este hueco no se pinta en la web.
          </p>
        )}
      </div>

      {borrador.media.length > 1 && (
        <div className="flex items-center gap-3">
          <label className="text-xs font-bold uppercase tracking-wide text-zinc-500 shrink-0">
            Velocidad
          </label>
          <input
            type="range"
            min={MIN_ROTATION_MS}
            max={MAX_ROTATION_MS}
            step={500}
            value={borrador.rotationMs ?? DEFAULT_ROTATION_MS}
            onChange={(e) => cambiar({ rotationMs: Number(e.target.value) })}
            className="flex-1 accent-brand-600"
          />
          <span className="font-mono text-sm tabular-nums w-16 text-right">
            {((borrador.rotationMs ?? DEFAULT_ROTATION_MS) / 1000).toFixed(1)}s
          </span>
        </div>
      )}

      <footer className="flex items-center justify-between gap-2 pt-1">
        <button
          onClick={vaciar}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-red-600"
        >
          <Trash2 className="w-3.5 h-3.5" /> Vaciar
        </button>

        <div className="flex items-center gap-3">
          {estado === 'guardado' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
              <Check className="w-3.5 h-3.5" /> Guardado
            </span>
          )}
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
            {estado === 'guardando' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Guardar
          </button>
        </div>
      </footer>
    </article>
  );
};

const PiezaEditor: React.FC<{
  pieza: AdMedia;
  onChange: (p: AdMedia) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}> = ({ pieza, onChange, onRemove, onMove }) => {
  const tipo = TIPOS.find((t) => t.value === pieza.type) ?? TIPOS[0];

  return (
    <div className="flex items-start gap-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 p-2">
      <div className="flex flex-col text-zinc-400">
        <button onClick={() => onMove(-1)} className="hover:text-zinc-900 dark:hover:text-white text-xs leading-none" aria-label="Subir">▲</button>
        <GripVertical className="w-3 h-3 my-0.5" />
        <button onClick={() => onMove(1)} className="hover:text-zinc-900 dark:hover:text-white text-xs leading-none" aria-label="Bajar">▼</button>
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex gap-2">
          <select
            value={pieza.type}
            onChange={(e) => onChange({ ...pieza, type: e.target.value as AdMediaType })}
            className="text-xs font-semibold rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5"
          >
            {TIPOS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <input
            value={pieza.url}
            onChange={(e) => onChange({ ...pieza, url: e.target.value })}
            placeholder={tipo.ayuda}
            className="flex-1 min-w-0 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5"
          />
        </div>

        {pieza.type === 'video' && (
          <input
            value={pieza.poster ?? ''}
            onChange={(e) => onChange({ ...pieza, poster: e.target.value || undefined })}
            placeholder="Imagen de portada mientras carga (opcional)"
            className="w-full text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5"
          />
        )}
      </div>

      <button onClick={onRemove} className="text-zinc-400 hover:text-red-600 p-1" aria-label="Quitar pieza">
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
};

const Campo: React.FC<{
  etiqueta: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}> = ({ etiqueta, value, onChange, placeholder }) => (
  <label className="block">
    <span className="block text-xs font-bold uppercase tracking-wide text-zinc-500 mb-1">
      {etiqueta}
    </span>
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
    />
  </label>
);

const Login: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);

    const response = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await response.json();
    setEnviando(false);

    if (!response.ok) {
      setError(data.error ?? 'No se pudo entrar');
      return;
    }
    setPassword('');
    onDone();
  };

  return (
    <form onSubmit={entrar} className="max-w-sm mx-auto py-12 space-y-4">
      <h2 className="font-serif-title text-2xl font-black">Acceso al panel</h2>
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Contraseña"
        autoFocus
        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2.5"
      />
      {error && <Aviso tono="error">{error}</Aviso>}
      <button
        type="submit"
        disabled={enviando || !password}
        className="w-full px-4 py-3 rounded-lg bg-brand-600 text-white font-extrabold uppercase tracking-wide text-sm hover:bg-brand-700 disabled:opacity-50"
      >
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
};

const Aviso: React.FC<{ tono: 'error'; children: React.ReactNode }> = ({ children }) => (
  <p className="flex items-start gap-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 px-3 py-2">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{children}</span>
  </p>
);
