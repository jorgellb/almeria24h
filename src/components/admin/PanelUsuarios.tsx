import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, KeyRound, Check, AlertCircle } from 'lucide-react';

/**
 * Quién puede entrar en el panel.
 *
 * Antes era una contraseña única compartida, y en el archivo hay dieciocho
 * firmas distintas: nadie podía saber quién publicó o cambió qué, y si alguien
 * dejaba la redacción había que cambiarle la clave a todos.
 *
 * LA CLAVE MAESTRA SIGUE VALIENDO, y se dice aquí en pantalla. Es la de las
 * variables del servidor, la única que no depende de que la base responda ni
 * de que nadie recuerde su usuario. Ocultarla sería peor: el día que haga
 * falta, nadie sabría que existe.
 *
 * Las contraseñas no se pueden leer, sólo escribir otra encima. Es lo correcto
 * y conviene decirlo, porque la pregunta sale sola.
 */

interface Usuario {
  id: number;
  usuario: string;
  nombre: string;
  rol: 'editor' | 'admin';
  activo: boolean;
  ultimoAcceso: string | null;
}

const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : 'nunca';

export const PanelUsuarios: React.FC = () => {
  const [usuarios, setUsuarios] = useState<Usuario[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState({ usuario: '', nombre: '', clave: '', rol: 'editor' as const });
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/usuarios');
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? 'No se pudieron cargar los usuarios');
    setUsuarios(d.usuarios);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const pedir = async (metodo: string, cuerpo?: unknown, busca = '') => {
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch(`/api/admin/usuarios${busca}`, {
        method: metodo,
        headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar');
      await cargar();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const crear = async () => {
    if (await pedir('POST', nuevo)) {
      setNuevo({ usuario: '', nombre: '', clave: '', rol: 'editor' });
      setAviso('Usuario creado.');
    }
  };

  const cambiarClave = async (u: Usuario) => {
    const clave = window.prompt(`Nueva contraseña para ${u.nombre} (mínimo 8 caracteres)`);
    if (!clave) return;
    if (await pedir('PUT', { id: u.id, datos: { clave } })) {
      setAviso(`Contraseña de ${u.nombre} cambiada.`);
    }
  };

  const borrar = async (u: Usuario) => {
    if (!window.confirm(`¿Borrar a ${u.nombre}? No se puede deshacer.`)) return;
    await pedir('DELETE', undefined, `?id=${u.id}`);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h2 className="font-serif-title text-xl font-black">Quién entra en el panel</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Cada persona con su usuario y su contraseña. Las contraseñas no se
            pueden leer: si alguien la pierde, se le pone otra.
          </p>
        </div>

        {error && (
          <p className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/40 px-3 py-2 text-sm text-red-700 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}
        {aviso && (
          <p className="flex items-start gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
            <Check className="mt-0.5 h-4 w-4 shrink-0" /> {aviso}
          </p>
        )}

        {!usuarios ? (
          <p className="flex items-center gap-2 py-6 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </p>
        ) : usuarios.length === 0 ? (
          <p className="py-6 text-sm text-zinc-500">
            Todavía no hay usuarios. Mientras no los haya, se entra con la clave
            maestra del servidor.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800">
            {usuarios.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">
                    {u.nombre}
                    {!u.activo && <span className="ml-2 text-xs font-normal text-zinc-400">desactivado</span>}
                  </span>
                  <span className="block font-mono text-xs text-zinc-500">
                    {u.usuario} · último acceso {fecha(u.ultimoAcceso)}
                  </span>
                </span>

                <select
                  value={u.rol}
                  disabled={guardando}
                  onChange={(e) => pedir('PUT', { id: u.id, datos: { rol: e.target.value } })}
                  className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs"
                >
                  <option value="editor">Editor</option>
                  <option value="admin">Administrador</option>
                </select>

                <button
                  onClick={() => cambiarClave(u)}
                  disabled={guardando}
                  title="Poner otra contraseña"
                  className="rounded p-1.5 text-zinc-500 hover:text-brand-600 disabled:opacity-40"
                >
                  <KeyRound className="h-4 w-4" />
                </button>
                <button
                  onClick={() => borrar(u)}
                  disabled={guardando}
                  title="Borrar"
                  className="rounded p-1.5 text-zinc-400 hover:text-red-600 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <h2 className="font-serif-title text-lg font-black">Añadir a alguien</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            value={nuevo.nombre}
            onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
            placeholder="Nombre y apellidos"
            className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
          />
          <input
            value={nuevo.usuario}
            onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value })}
            placeholder="usuario (sin espacios)"
            className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 font-mono text-sm"
          />
          <input
            type="password"
            value={nuevo.clave}
            onChange={(e) => setNuevo({ ...nuevo, clave: e.target.value })}
            placeholder="contraseña (mínimo 8)"
            className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
          />
          <button
            onClick={crear}
            disabled={guardando}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-extrabold uppercase tracking-wide text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Crear
          </button>
        </div>
      </section>

      <p className="text-xs leading-relaxed text-zinc-500">
        La contraseña maestra del servidor sigue funcionando y entra sin usuario.
        Es la salida de emergencia: sirve aunque la base no responda o aunque no
        quede ningún administrador. No la quites.
      </p>
    </div>
  );
};
