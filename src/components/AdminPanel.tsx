import React, { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import {
  LogOut, Loader2, AlertCircle, Megaphone, FileText, FolderTree, Settings, Star, BarChart3, Images, Users, Radio , Inbox, Clapperboard, ExternalLink } from 'lucide-react';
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
import { Logo } from './Logo';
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

  /* Estable entre pintados: los paneles la usan dentro de sus `useCallback`, y
     una función nueva en cada pintado los haría recargar sin parar. */
  const alCaducarLaSesion = useCallback(() => setAutenticado(false), []);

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

  /*
    Cerrar sesión.

    El Content-Type no es adorno. Sin él, el chequeo de origen de Astro trata
    la petición como el envío de un formulario y la rechaza con 403; con JSON
    se salta ese chequeo porque es el propio navegador quien exige preflight a
    lo que venga de otro sitio.

    Y se mira la respuesta antes de dar por cerrada la sesión: antes se cambiaba
    la pantalla sin comprobar nada, así que un 403 dejaba la cookie viva ocho
    horas mientras el panel decía que habías salido. En un ordenador compartido
    eso no es un detalle.
  */
  const salir = async () => {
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
  };

  const seccionActual = PESTANAS.find((p) => p.id === pestana);

  /*
    EL MENÚ SE PARTE POR DONDE SE PARTEN LOS PERMISOS.

    No hace falta un campo nuevo: `soloAdmin` ya marca lo que un editor no
    puede tocar, y esa es exactamente la frontera que el rótulo dibuja. Así el
    separador dice algo cierto en vez de repartir once enlaces por gusto, y el
    día que una pestaña cambie de bando el menú se entera solo.
  */
  const grupos: { titulo: string; pestanas: typeof visibles }[] = [
    { titulo: 'Redacción', pestanas: visibles.filter((p) => !p.soloAdmin) },
    { titulo: 'Dirección', pestanas: visibles.filter((p) => p.soloAdmin) },
  ].filter((g) => g.pestanas.length > 0);

  return (
    /*
      El panel ocupa todo el ancho y se parte en dos: raíl y papel.

      El raíl va en tinta oscura en los dos temas, a propósito. El diario ya
      distingue el papel del aparato: el cuerpo es papel color hueso y la barra
      de la radio es un equipo negro anclado abajo. El menú es mando, no
      contenido, así que pertenece al aparato; y de paso deja de competir con
      lo que se está editando, que es lo único que debe pedir la vista.
    */
    <div className="lg:flex lg:items-start">
      <aside
        aria-label="Menú del gestor"
        className="
          lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto
          flex flex-col bg-zinc-950 text-zinc-300 border-b lg:border-b-0 lg:border-r border-zinc-800
        "
      >
        <div className="px-5 pt-5 pb-4">
          {/* `logo-pie` y no la inversión del tema oscuro: el raíl es oscuro
              en los DOS temas, igual que el pie del diario, así que el
              logotipo tiene que ir invertido siempre. Sin esto salía tinta
              negra sobre tinta negra y no se leía. */}
          <a href="/" className="inline-block" title="Ir al diario">
            <Logo variante="compacto" className="logo-pie" />
          </a>
        </div>

        {/* En pantalla estrecha el raíl se tumba y se recorre de lado: un menú
            vertical de once entradas se comería la primera pantalla entera. */}
        <nav
          aria-label="Secciones del panel"
          className="flex-1 flex flex-row gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-x-visible lg:pb-6"
        >
          {grupos.map((g) => (
            <React.Fragment key={g.titulo}>
              <p className="hidden lg:block px-3 pt-4 pb-1.5 font-util text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-600">
                {g.titulo}
              </p>
              {g.pestanas.map((p) => {
                const activa = pestana === p.id;
                return (
                  <button
                    key={p.id}
                    aria-current={activa ? 'true' : undefined}
                    onClick={() => setPestana(p.id)}
                    className={`
                      relative shrink-0 inline-flex items-center gap-2.5 rounded-lg
                      px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500
                      ${activa
                        ? 'bg-white/10 text-white'
                        : 'text-zinc-400 hover:bg-white/5 hover:text-white'}
                    `}
                  >
                    {/* El filete azul sólo aparece en el raíl vertical: tumbado
                        marcaría el borde izquierdo de una pestaña cualquiera y
                        no se leería como «estás aquí». */}
                    {activa && (
                      <span
                        aria-hidden="true"
                        className="hidden lg:block absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-brand-500"
                      />
                    )}
                    {p.icono}
                    {p.label}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </nav>

        {/* Quién firma lo que se guarde. En una redacción donde antes había una
            contraseña compartida, verlo escrito evita el «creía que estaba con
            mi usuario». El hueco de abajo deja sitio a la barra de la radio,
            que va fija y taparía el botón de salir. */}
        <div className="hidden lg:block border-t border-zinc-800 px-5 py-4 pb-28">
          {sesion && (
            <p className="text-sm font-semibold text-zinc-200">
              {sesion.nombre}
              {sesion.rol === 'admin' && !sesion.esMaestra && (
                <span className="block font-util text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                  administra
                </span>
              )}
            </p>
          )}
          <button
            onClick={salir}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-400 hover:text-white"
          >
            <LogOut className="w-4 h-4" /> Salir
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        {/* La barra se queda arriba al desplazar: con mil quinientas entradas,
            saber en qué sección estás no puede depender de volver al principio. */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-zinc-200 bg-[#FAF8F5]/90 px-5 py-4 backdrop-blur-sm lg:px-8 dark:border-zinc-800 dark:bg-zinc-950/90">
          <h1 className="font-serif-title text-2xl font-black lg:text-3xl">
            {seccionActual?.label ?? 'Panel'}
          </h1>

          <div className="flex items-center gap-4">
            <a
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-brand-600"
            >
              Ver el diario <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {/* En estrecho el raíl no enseña el pie, así que salir vive aquí. */}
            <button
              onClick={salir}
              className="lg:hidden inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-brand-600"
            >
              <LogOut className="w-4 h-4" /> Salir
            </button>
          </div>
        </header>

        <div className="space-y-6 px-5 py-6 lg:px-8">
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
        <PanelPublicidad onNoAutorizado={alCaducarLaSesion} />
      )}
      {pestana === 'podcast' && <PanelEpisodios />}
      {pestana === 'usuarios' && sesion?.rol === 'admin' && <PanelUsuarios />}
      {pestana === 'ajustes' && sesion?.rol === 'admin' && <PanelAjustes />}
        </div>
      </main>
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
        // La pantalla de acceso no tiene otra cosa que hacer que escribir aquí.
        // oxlint-disable-next-line jsx-a11y/no-autofocus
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
