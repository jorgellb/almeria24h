import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Building2, Loader2, Mail, Phone, TrendingUp } from 'lucide-react';
import { INTENCIONES, PRESUPUESTOS, nombreDeServicio } from '../../lib/comercial/servicios';
import type { Contacto, EstadoContacto } from '../../lib/cms/contactos';

/**
 * La bandeja de contactos.
 *
 * Es la otra mitad del formulario de /contacto: sin una pantalla donde leerlos,
 * guardar los contactos no sirve de nada. Y está pensada para el trabajo real
 * de una redacción pequeña, donde no hay un comercial dedicado y quien atiende
 * es quien puede ese día:
 *
 *   · Se abre en «Nuevos», que es lo único que hay que hacer hoy.
 *   · Cada uno lleva un estado y una nota, para que el siguiente que entre sepa
 *     si ya se llamó y qué se dijo. Sin eso, dos personas llaman al mismo
 *     cliente o no llama ninguna.
 *   · Arriba, qué servicios está pidiendo la gente. Es el único sitio del
 *     sistema donde se ve dónde está el negocio de verdad, y no cuesta nada
 *     porque viene con el listado.
 */

const ESTADOS: Array<{ id: EstadoContacto | ''; etiqueta: string }> = [
  { id: 'nuevo', etiqueta: 'Nuevos' },
  { id: 'en-curso', etiqueta: 'En curso' },
  { id: 'cerrado', etiqueta: 'Cerrados' },
  { id: 'descartado', etiqueta: 'Descartados' },
  { id: '', etiqueta: 'Todos' },
];

const COLOR_ESTADO: Record<EstadoContacto, string> = {
  nuevo: 'bg-brand-600 text-white',
  'en-curso': 'bg-amber-500 text-amber-950',
  cerrado: 'bg-emerald-600 text-white',
  descartado: 'bg-zinc-400 text-white dark:bg-zinc-600',
};

export const PanelContactos: React.FC = () => {
  const [filtro, setFiltro] = useState<EstadoContacto | ''>('nuevo');
  const [contactos, setContactos] = useState<Contacto[] | null>(null);
  const [demanda, setDemanda] = useState<Array<{ servicio: string; n: number }>>([]);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setContactos(null);
    try {
      const r = await fetch(`/api/admin/contactos${filtro ? `?estado=${filtro}` : ''}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudieron cargar');
      setContactos(d.contactos ?? []);
      setDemanda(d.demanda ?? []);
      setMensaje(null);
    } catch (error) {
      setMensaje((error as Error).message);
      setContactos([]);
    }
  }, [filtro]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const guardar = async (id: number, cambios: { estado?: EstadoContacto; nota?: string }) => {
    /*
      Se pinta antes de que conteste el servidor y se recarga después. Cambiar
      de estado es lo que más se pulsa aquí, y esperar medio segundo por cada
      clic hace que se pulse dos veces.
    */
    setContactos((antes) =>
      antes?.map((c) => (c.id === id ? { ...c, ...cambios } as Contacto : c)) ?? antes
    );

    try {
      const r = await fetch('/api/admin/contactos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...cambios }),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? 'No se pudo guardar');
      /* Si el cambio de estado lo saca del filtro actual, hay que recargar
         para que desaparezca de la lista. */
      if (cambios.estado && filtro) cargar();
    } catch (error) {
      setMensaje((error as Error).message);
      cargar();
    }
  };

  const totalDemanda = useMemo(() => demanda.reduce((n, d) => n + d.n, 0), [demanda]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif-title text-xl font-black">Contactos</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Lo que llega por la página de contacto: anunciantes, avisos de lectores
          y notas de prensa. No se borran; se marcan como descartados.
        </p>
      </div>

      {/* ── Qué pide la gente ── */}
      {demanda.length > 0 && (
        <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
            <TrendingUp className="h-3.5 w-3.5" /> Servicios más pedidos · últimos 90 días
          </p>
          <div className="mt-3 space-y-1.5">
            {demanda.slice(0, 6).map((d) => (
              <div key={d.servicio} className="flex items-center gap-3">
                <span className="w-44 shrink-0 truncate text-sm">
                  {nombreDeServicio(d.servicio) ?? d.servicio}
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <span
                    className="block h-full rounded-full bg-brand-600"
                    style={{ width: `${Math.round((d.n / totalDemanda) * 100)}%` }}
                  />
                </span>
                <span className="w-8 shrink-0 text-right font-mono text-sm tabular-nums text-zinc-500">
                  {d.n}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Filtros ── */}
      <div className="flex flex-wrap gap-1.5">
        {ESTADOS.map((e) => (
          <button
            key={e.id || 'todos'}
            type="button"
            onClick={() => setFiltro(e.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors ${
              filtro === e.id
                ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                : 'border border-zinc-300 text-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:hover:text-white'
            }`}
          >
            {e.etiqueta}
          </button>
        ))}
      </div>

      {mensaje && (
        <p className="inline-flex items-center gap-1.5 text-sm font-bold text-red-600">
          <AlertCircle className="h-4 w-4" /> {mensaje}
        </p>
      )}

      {contactos === null ? (
        <p className="flex items-center gap-2 py-12 text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : contactos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 py-12 text-center text-sm text-zinc-500 dark:border-zinc-700">
          No hay contactos aquí.
        </p>
      ) : (
        <ul className="space-y-3">
          {contactos.map((c) => (
            <Ficha key={c.id} contacto={c} onGuardar={guardar} />
          ))}
        </ul>
      )}
    </div>
  );
};

const Ficha: React.FC<{
  contacto: Contacto;
  onGuardar: (id: number, cambios: { estado?: EstadoContacto; nota?: string }) => void;
}> = ({ contacto: c, onGuardar }) => {
  const [nota, setNota] = useState(c.nota ?? '');
  const intencion = INTENCIONES.find((i) => i.id === c.intencion);
  const presupuesto = PRESUPUESTOS.find((p) => p.id === c.presupuesto);

  return (
    <li className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${COLOR_ESTADO[c.estado]}`}
            >
              {c.estado}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">
              {intencion?.titulo ?? c.intencion}
            </span>
            <span className="font-mono text-[10px] text-zinc-400">
              {new Date(c.creado_en).toLocaleString('es-ES', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>

          <p className="mt-1.5 font-serif-title text-[17px] font-black">{c.nombre}</p>

          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-zinc-500">
            <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:text-brand-600">
              <Mail className="h-3.5 w-3.5" /> {c.email}
            </a>
            {c.telefono && (
              <a
                href={`tel:${c.telefono.replace(/[^+0-9]/g, '')}`}
                className="inline-flex items-center gap-1 hover:text-brand-600"
              >
                <Phone className="h-3.5 w-3.5" /> {c.telefono}
              </a>
            )}
            {c.empresa && (
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" /> {c.empresa}
              </span>
            )}
          </div>
        </div>

        <select
          value={c.estado}
          onChange={(e) => onGuardar(c.id, { estado: e.target.value as EstadoContacto })}
          className="shrink-0 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-bold dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="nuevo">Nuevo</option>
          <option value="en-curso">En curso</option>
          <option value="cerrado">Cerrado</option>
          <option value="descartado">Descartado</option>
        </select>
      </div>

      {(c.servicio || presupuesto) && (
        <p className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
          {c.servicio && (
            <span className="rounded bg-brand-600/10 px-2 py-1 font-bold text-brand-600 dark:text-brand-500">
              {nombreDeServicio(c.servicio) ?? c.servicio}
            </span>
          )}
          {presupuesto && (
            <span className="rounded bg-zinc-100 px-2 py-1 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {presupuesto.etiqueta}
            </span>
          )}
        </p>
      )}

      {/* `whitespace-pre-wrap`: el mensaje se guarda con sus saltos de línea y
          se lee como lo escribió quien lo mandó. */}
      <p className="mt-3 whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 font-news-body text-[15px] leading-relaxed dark:bg-zinc-900/60">
        {c.mensaje}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          /* Se guarda al salir del campo, no en cada tecla: cada guardado es un
             viaje a la base, y escribir una nota son cincuenta pulsaciones. */
          onBlur={() => nota !== (c.nota ?? '') && onGuardar(c.id, { nota })}
          maxLength={2000}
          placeholder="Nota interna: qué se ha hablado, cuándo volver a llamar…"
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <a
          href={`mailto:${c.email}?subject=${encodeURIComponent('Tu consulta en Actualidad Almanzora')}`}
          className="shrink-0 rounded-full bg-zinc-900 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900"
        >
          Responder
        </a>
      </div>
    </li>
  );
};
