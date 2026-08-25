import React, { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import {
  LogOut, Loader2, AlertCircle, Megaphone, FileText, FolderTree, Settings, Star, BarChart3, Images, Users, Radio , Inbox, Clapperboard } from 'lucide-react';
import { PanelPublicidad } from './admin/PanelPublicidad';
import { PanelEntradas } from './admin/PanelEntradas';
import { PanelCategorias } from './admin/PanelCategorias';
import { PanelAjustes } from './admin/PanelAjustes';
import { PanelUsuarios } from './admin/PanelUsuarios';
import { PanelPortada } from './admin/PanelPortada';
import { PanelContactos } from './admin/PanelContactos';
import { PanelVideos } from './admin/PanelVideos';
import { PanelEstadisticas } from './admin/PanelEstadisticas';
import { PanelEpisodios } from './admin/PanelEpisodios';
import { ArchivoMedios } from './admin/ArchivoMedios';
import type { Categoria } from '../lib/cms/types';

/**
 * Contenedor del panel: login, pestañas y estado compartido.
 *
 * Las categorías se cargan una vez aquí y se pasan a las pestañas que las
 * necesitan, en lugar de que cada una las pida por su cuenta. El editor de
 * entradas tiene que mostrar la lista para asignarlas, así que si cada panel
 * consultara por separado se vería desincronizado al crear una nueva.
 */

type Pestana =
  | 'estadisticas'
  | 'contactos'
  | 'videos' | 'portada' | 'entradas' | 'medios' | 'podcast' | 'categorias'
  | 'publicidad' | 'usuarios' | 'ajustes';

/**
 * `soloAdmin` marca lo que un editor no puede tocar, y se corresponde una a una
 * con lo que el servidor exige en `requireRol`. Si aquí se abriera una pestaña
 * de más, el editor la vería y recibiría un 403 al guardar: es incómodo, pero
 * no es un agujero. Al revés —abrirla en el servidor y esconderla aquí— sí lo
 * sería, y por eso la lista de verdad es la de allí.
 */
const PESTANAS: { id: Pestana; label: string; icono: React.ReactNode; soloAdmin?: boolean }[] = [
  { id: 'estadisticas', label: 'Estadísticas', icono: <BarChart3 className="w-4 h-4" /> },
  { id: 'portada', label: 'Portada', icono: <Star className="w-4 h-4" /> },
  { id: 'contactos', label: 'Contactos', icono: <Inbox className="w-4 h-4" /> },
  { id: 'videos', label: 'Vídeos', icono: <Clapperboard className="w-4 h-4" /> },
  { id: 'entradas', label: 'Entradas', icono: <FileText className="w-4 h-4" /> },
  { id: 'medios', label: 'Medios', icono: <Images className="w-4 h-4" /> },
  { id: 'podcast', label: 'Podcast', icono: <Radio className="w-4 h-4" /> },
  { id: 'categorias', label: 'Categorías', icono: <FolderTree className="w-4 h-4" /> },
  { id: 'publicidad', label: 'Publicidad', icono: <Megaphone className="w-4 h-4" />, soloAdmin: true },
  { id: 'usuarios', label: 'Usuarios', icono: <Users className="w-4 h-4" />, soloAdmin: true },
  { id: 'ajustes', label: 'Ajustes', icono: <Settings className="w-4 h-4" />, soloAdmin: true },
];

interface Sesion {
  nombre: string;
  rol: 'editor' | 'admin';
  esMaestra: boolean;
}

export const AdminPanel: React.FC = () => {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [autenticado, setAutenticado] = useState<boolean | null>(null);
  // Se abre en estadísticas, que es la primera pestaña: tenerla la primera y
  // abrir en otra distinta desconcierta.
  const [pestana, setPestana] = useState<Pestana>('estadisticas');
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [error, setError] = useState<string | null>(null);

  const cargarCategorias = useCallback(async () => {
    /*
      Primero quién es y después qué hay. Al recargar la página, el panel sólo
      sabía que la cookie valía; ahora pregunta también por el rol, que es lo
      que decide qué pestañas tienen sentido para esta persona.
    */
    const s = await fetch('/api/admin/sesion');
    if (s.status === 401) {
      setSesion(null);
      setAutenticado(false);
      return;
    }
    if (!s.ok) {
      setError('No se pudo comprobar la sesión. Vuelve a intentarlo en un momento.');
      return;
    }
    const datosSesion = await s.json();
    setSesion(datosSesion.sesion);

    const r = await fetch('/api/admin/categorias');
    if (r.status === 401) {
      setSesion(null);
      setAutenticado(false);
      return;
    }
    const d = await r.json();
    if (!r.ok) {
      setError(d.error ?? 'No se pudieron cargar las categorías');
      return;
    }
    setAutenticado(true);
    setCategorias(d.categorias);
  }, []);

  useEffect(() => {
    cargarCategorias();
  }, [cargarCategorias]);

  const visibles = useMemo(
    () => PESTANAS.filter((p) => !p.soloAdmin || sesion?.rol === 'admin'),
    [sesion?.rol]
  );

  /* Si alguien pierde el mando mientras tiene el panel abierto, la pestaña en
     la que estuviera deja de existir: se vuelve a la primera en vez de dejar
     la pantalla en blanco. */
  useEffect(() => {
    if (autenticado && !visibles.some((p) => p.id === pestana)) setPestana('estadisticas');
  }, [autenticado, pestana, visibles]);

  if (autenticado === null) {
    return (
      <p className="flex items-center gap-2 text-zinc-500 py-16">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
      </p>
    );
  }

  if (!autenticado) return <Login onEntrar={cargarCategorias} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800">
        <nav className="flex items-end gap-1" role="tablist">
          {visibles.map((p) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={pestana === p.id}
              onClick={() => setPestana(p.id)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-bold uppercase tracking-wide border-b-2 -mb-px transition-colors ${
                pestana === p.id
                  ? 'border-brand-600 text-zinc-900 dark:text-white'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {p.icono}
              {p.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 pb-3">
          {/* Quién firma lo que se guarde. En una redacción donde antes había
              una contraseña compartida, verlo escrito evita el «creía que
              estaba con mi usuario». */}
          {sesion && (
            <span className="text-sm text-zinc-500">
              {sesion.nombre}
              {sesion.rol === 'admin' && !sesion.esMaestra && ' · administra'}
            </span>
          )}
          <button
          onClick={async () => {
            /*
              El Content-Type no es adorno. Sin él, el chequeo de origen de
              Astro trata la petición como el envío de un formulario y la
              rechaza con 403; con JSON se salta ese chequeo porque es el propio
              navegador quien exige preflight a lo que venga de otro sitio.

              Y se mira la respuesta antes de dar por cerrada la sesión: antes
              se cambiaba la pantalla sin comprobar nada, así que un 403 dejaba
              la cookie viva ocho horas mientras el panel decía que habías
              salido. En un ordenador compartido eso no es un detalle.
            */
            const r = await fetch('/api/admin/login', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
            });

            if (!r.ok) {
              setError('No se ha podido cerrar la sesión. Recarga la página e inténtalo de nuevo.');
              return;
            }

            setSesion(null);
            setAutenticado(false);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-brand-600"
        >
          <LogOut className="w-4 h-4" /> Salir
          </button>
        </div>
      </div>

      {error && (
        <p className="flex items-start gap-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}

      {pestana === 'estadisticas' && <PanelEstadisticas />}
      {pestana === 'portada' && <PanelPortada />}
      {pestana === 'contactos' && <PanelContactos />}
      {pestana === 'videos' && <PanelVideos />}
      {pestana === 'entradas' && (
        <PanelEntradas categorias={categorias} onCambio={cargarCategorias} />
      )}
      {pestana === 'medios' && <ArchivoMedios modo="biblioteca" />}
      {pestana === 'categorias' && (
        <PanelCategorias categorias={categorias} onCambio={cargarCategorias} />
      )}
      {pestana === 'publicidad' && sesion?.rol === 'admin' && (
        <PanelPublicidad onNoAutorizado={() => setAutenticado(false)} />
      )}
      {pestana === 'podcast' && <PanelEpisodios />}
      {pestana === 'usuarios' && sesion?.rol === 'admin' && <PanelUsuarios />}
      {pestana === 'ajustes' && sesion?.rol === 'admin' && <PanelAjustes />}
    </div>
  );
};

const Login: React.FC<{ onEntrar: () => void }> = ({ onEntrar }) => {
  const [password, setPassword] = useState('');
  const [usuario, setUsuario] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const entrar = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);

    const r = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      /* El usuario va sólo si se ha escrito: vacío significa clave maestra,
         que es la de las variables del servidor. */
      body: JSON.stringify(usuario ? { usuario, password } : { password }),
    });
    const d = await r.json();
    setEnviando(false);

    if (!r.ok) {
      setError(d.error ?? 'No se pudo entrar');
      return;
    }
    setPassword('');
    setUsuario('');
    onEntrar();
  };

  return (
    <form onSubmit={entrar} className="max-w-sm mx-auto py-16 space-y-4">
      <h2 className="font-serif-title text-2xl font-black">Acceso al panel</h2>
      <input
        type="text"
        value={usuario}
        onChange={(e) => setUsuario(e.target.value)}
        placeholder="Usuario"
        autoFocus
        autoComplete="username"
        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2.5"
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Contraseña"
        autoComplete="current-password"
        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2.5"
      />
      {error && (
        <p className="flex items-start gap-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}
      <button
        type="submit"
        disabled={enviando || !password}
        className="w-full px-4 py-3 rounded-lg bg-brand-600 text-white font-extrabold uppercase tracking-wide text-sm hover:bg-brand-700 disabled:opacity-50"
      >
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
      {/* La clave maestra del servidor entra sin usuario: es la salida de
          emergencia si la base no responde o no queda ningún administrador. */}
      <p className="text-xs text-zinc-500">
        Deja el usuario en blanco para entrar con la clave del servidor.
      </p>
    </form>
  );
};
