import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Loader2, Search, Star, X } from 'lucide-react';
import type { PiezaElegible } from '../../lib/cms/types';
import { SelectorEstiloPortada } from './SelectorEstiloPortada';
import { VistaPreviaPortada } from './VistaPreviaPortada';
/* Sólo el tipo: `import type` se borra al compilar, así que el módulo del
   servidor —que lee variables de entorno— no viaja al navegador. */
import type { ResultadoDespliegue } from '../../lib/cms/reconstruir';
import {
  COLOR_CONTRASTE_POR_DEFECTO,
  ESTILO_POR_DEFECTO,
  colorValido,
  estiloValido,
  type EstiloPortada,
} from '../../lib/portadaEstilos';

/**
 * La pestaña de Portada: el estilo del bloque de apertura y qué noticia abre.
 *
 * Las dos cosas viven juntas porque se deciden a la vez —al cerrar la portada—
 * pero son independientes: el estilo es la maqueta y la apertura es el
 * contenido. Cada una guarda por su cuenta y lleva su propio aviso de estado,
 * para que cambiar de estilo no ponga un «Guardado» sobre el selector de
 * noticia, que es donde el director estaría mirando.
 *
 * Por defecto abre la noticia más reciente. Aquí se puede fijar otra, y la
 * elegida deja de salir en cualquier otro sitio de la portada: ni en los
 * titulares de apoyo, ni en su bloque de sección, ni en la lista completa. En
 * su categoría sigue apareciendo con normalidad.
 *
 * Al guardar se pide un despliegue, porque la portada se arma en el build.
 */

export const PanelPortada: React.FC = () => {
  const [noticias, setNoticias] = useState<PiezaElegible[] | null>(null);
  const [elegida, setElegida] = useState<string>('');
  const [guardado, setGuardado] = useState<string>('');
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<'limpio' | 'guardando' | 'guardado' | 'error'>('limpio');
  const [mensaje, setMensaje] = useState<string | null>(null);

  /* El estilo lleva su propio estado, no comparte el de la apertura. */
  const [estilo, setEstilo] = useState<string>(ESTILO_POR_DEFECTO);
  const [estadoEstilo, setEstadoEstilo] =
    useState<'limpio' | 'guardando' | 'guardado' | 'error'>('limpio');
  const [mensajeEstilo, setMensajeEstilo] = useState<string | null>(null);
  const [estiloEnCurso, setEstiloEnCurso] = useState<EstiloPortada | null>(null);
  const [color, setColor] = useState<string>(COLOR_CONTRASTE_POR_DEFECTO);
  /* Por qué estilo abrir el visor. Null = cerrado. */
  const [viendo, setViendo] = useState<EstiloPortada | null>(null);
  /* Qué ha pasado con el último despliegue pedido. Lo comparten las dos
     mitades de la pestaña: da igual si se cambió el estilo o la apertura, lo
     que hay que contar es si eso va a llegar a verse. */
  const [despliegue, setDespliegue] = useState<ResultadoDespliegue | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [rNoticias, rAjustes] = await Promise.all([
        fetch('/api/admin/noticias'),
        fetch('/api/admin/ajustes'),
      ]);

      const dNoticias = await rNoticias.json();
      const dAjustes = await rAjustes.json();

      if (!rNoticias.ok) throw new Error(dNoticias.error ?? 'No se pudieron cargar las noticias');
      if (!rAjustes.ok) throw new Error(dAjustes.error ?? 'No se pudieron cargar los ajustes');

      /*
        Sólo noticias ingeridas. El endpoint devuelve además las entradas
        propias —las necesita el selector de relacionadas—, pero la apertura de
        portada se busca entre las ingeridas: fijar una entrada propia haría que
        la portada no la encontrase y volviera a automática sin decir nada.
      */
      setNoticias(dNoticias.noticias.filter((n: { tipo?: string }) => n.tipo !== 'entrada'));
      setElegida(dAjustes.ajustes.portadaSlug ?? '');
      setGuardado(dAjustes.ajustes.portadaSlug ?? '');
      setEstilo(dAjustes.ajustes.portadaEstilo ?? ESTILO_POR_DEFECTO);
      setColor(colorValido(dAjustes.ajustes.portadaContrasteColor));
    } catch (error) {
      setMensaje((error as Error).message);
      setEstado('error');
      setNoticias([]);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const guardar = async (slug: string) => {
    setEstado('guardando');
    setMensaje(null);

    const r = await fetch('/api/admin/ajustes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portadaSlug: slug }),
    });
    const d = await r.json();

    if (!r.ok) {
      setEstado('error');
      setMensaje(d.error ?? 'No se pudo guardar');
      return;
    }
    setElegida(d.ajustes.portadaSlug ?? '');
    setGuardado(d.ajustes.portadaSlug ?? '');
    setDespliegue(d.despliegue ?? null);
    setEstado('guardado');
  };

  /**
   * Guardar el estilo.
   *
   * Se pinta elegido ANTES de que conteste el servidor y se revierte si falla.
   * Sin eso, el selector se quedaba muerto los dos segundos que tarda la
   * llamada —que además lanza un despliegue— y daba la sensación de que la
   * pulsación no había entrado, así que se pulsaba otra vez.
   */
  const guardarEstilo = async (nuevo: EstiloPortada) => {
    if (nuevo === estilo) return;
    const previo = estilo;

    setEstilo(nuevo);
    setEstiloEnCurso(nuevo);
    setEstadoEstilo('guardando');
    setMensajeEstilo(null);

    try {
      const r = await fetch('/api/admin/ajustes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portadaEstilo: nuevo }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar');

      setEstilo(d.ajustes.portadaEstilo ?? previo);
      setDespliegue(d.despliegue ?? null);
      setEstadoEstilo('guardado');
    } catch (error) {
      setEstilo(previo);
      setMensajeEstilo((error as Error).message);
      setEstadoEstilo('error');
    } finally {
      setEstiloEnCurso(null);
    }
  };

  /**
   * Guardar el color del panel de «Contraste».
   *
   * Comparte el estado de aviso con el estilo porque son la misma decisión
   * para quien mira: los dos cambian cómo se ve la apertura y los dos piden un
   * despliegue. Dos mensajes distintos en la misma pantalla sólo repartirían la
   * atención.
   */
  const guardarColor = async (hex: string) => {
    const limpio = colorValido(hex);
    if (limpio === color) return;
    const previo = color;

    setColor(limpio);
    setEstadoEstilo('guardando');
    setMensajeEstilo(null);

    try {
      const r = await fetch('/api/admin/ajustes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portadaContrasteColor: limpio }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar');

      setColor(colorValido(d.ajustes.portadaContrasteColor));
      setDespliegue(d.despliegue ?? null);
      setEstadoEstilo('guardado');
    } catch (error) {
      setColor(previo);
      setMensajeEstilo((error as Error).message);
      setEstadoEstilo('error');
    }
  };

  const filtradas = useMemo(() => {
    if (!noticias) return [];
    const q = busqueda.trim().toLowerCase();
    if (!q) return noticias.slice(0, 40);
    return noticias
      .filter(
        (n) => n.titulo.toLowerCase().includes(q) || n.seccion.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [noticias, busqueda]);

  if (!noticias) {
    return (
      <p className="flex items-center gap-2 text-zinc-500 py-12">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando noticias…
      </p>
    );
  }

  const fijada = noticias.find((n) => n.slug === guardado);

  return (
    <div className="max-w-4xl space-y-5">
      <AvisoDespliegue resultado={despliegue} />

      <SelectorEstiloPortada
        valor={estilo}
        onElegir={guardarEstilo}
        estado={estadoEstilo}
        mensaje={mensajeEstilo}
        guardando={estiloEnCurso}
        onVer={setViendo}
        color={color}
        onColor={guardarColor}
      />

      {viendo && (
        <VistaPreviaPortada
          puesto={estiloValido(estilo)}
          inicial={viendo}
          onCerrar={() => setViendo(null)}
          onAplicar={guardarEstilo}
          color={color}
        />
      )}

      <hr className="border-zinc-200 dark:border-zinc-800" />

      <div>
        <h2 className="font-serif-title text-xl font-black">Apertura de portada</h2>
        <p className="mt-1 text-sm text-zinc-500">
          La noticia que abre la home. La elegida no vuelve a salir en ningún
          otro sitio de la portada; en su sección sí aparece.
        </p>
      </div>

      {/* Qué hay puesto ahora */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        {fijada ? (
          <div className="flex items-start gap-3">
            <img
              src={fijada.imagen}
              alt=""
              className="w-24 h-16 shrink-0 rounded object-cover bg-zinc-100 dark:bg-zinc-900"
            />
            <div className="min-w-0 flex-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-600">
                <Star className="w-3.5 h-3.5 fill-current" /> Fijada a mano
              </p>
              <p className="mt-0.5 font-serif-title font-bold leading-snug">{fijada.titulo}</p>
              <p className="mt-1 text-[11px] font-mono uppercase text-zinc-500">
                {fijada.seccion} · {fechaLegible(fijada.fecha)}
              </p>
            </div>
            <button
              onClick={() => guardar('')}
              disabled={estado === 'guardando'}
              className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-red-600 disabled:opacity-50"
            >
              <X className="w-4 h-4" /> Quitar
            </button>
          </div>
        ) : (
          <p className="text-sm text-zinc-500">
            <strong className="text-zinc-900 dark:text-zinc-100">Automática.</strong> Abre
            la noticia más reciente
            {guardado && ' — la que estaba fijada ya no está entre las últimas'}.
          </p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar entre las últimas noticias…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
          />
        </label>

        {estado === 'guardando' && (
          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Guardando…
          </span>
        )}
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
      </div>

      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        {filtradas.map((n) => {
          const esta = n.slug === elegida;
          return (
            <li key={n.slug}>
              <button
                onClick={() => guardar(esta ? '' : n.slug)}
                disabled={estado === 'guardando'}
                className={`w-full text-left flex items-center gap-3 px-3 py-2.5 transition-colors disabled:opacity-60 ${
                  esta
                    ? 'bg-brand-600/10'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                }`}
              >
                <span
                  className={`shrink-0 w-5 h-5 rounded-full grid place-items-center border-2 ${
                    esta ? 'border-brand-600 bg-brand-600 text-white' : 'border-zinc-300 dark:border-zinc-600'
                  }`}
                >
                  {esta && <Check className="w-3 h-3" />}
                </span>
                <img
                  src={n.imagen}
                  alt=""
                  loading="lazy"
                  className="w-16 h-11 shrink-0 rounded object-cover bg-zinc-100 dark:bg-zinc-900"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-serif-title text-sm font-bold leading-snug line-clamp-2">
                    {n.titulo}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-mono uppercase text-zinc-500">
                    {n.seccion} · {fechaLegible(n.fecha)} · {n.fuente}
                  </span>
                </span>
              </button>
            </li>
          );
        })}

        {filtradas.length === 0 && (
          <li className="px-3 py-8 text-center text-sm text-zinc-500">
            Sin resultados para “{busqueda}”.
          </li>
        )}
      </ul>

      <p className="text-sm text-zinc-500">
        La portada se arma al desplegar, así que al elegir una apertura se pide
        un despliegue automáticamente. Tarda un par de minutos en verse.
      </p>
    </div>
  );
};

/**
 * Qué ha pasado con el despliegue, dicho en pantalla.
 *
 * Existe porque el modo de fallo de esta pestaña es SILENCIOSO. Todo lo que se
 * elige aquí —el estilo y la apertura— sólo se ve cuando la portada se vuelve
 * a armar, y la portada es estática. Si el servidor no tiene DEPLOY_HOOK_URL,
 * guardar funciona, el panel dice «Guardado» y la portada no cambia nunca.
 * Desde el panel eso es indistinguible de que la función esté rota, y lo que
 * de verdad falta es una variable de entorno en Coolify.
 *
 * Los dos casos malos se pintan en ámbar y con la causa delante, para que
 * quien lo lea sepa dónde ir a arreglarlo. Los buenos van discretos: son lo
 * que se espera, y un cartel verde en cada guardado deja de leerse.
 */
const AvisoDespliegue: React.FC<{ resultado: ResultadoDespliegue | null }> = ({ resultado }) => {
  if (!resultado) return null;

  if (resultado.estado === 'sin-configurar') {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="text-amber-900 dark:text-amber-200">
          <strong>Guardado, pero la portada no va a cambiar.</strong> El servidor
          no tiene configurada <code className="font-mono text-[12px]">DEPLOY_HOOK_URL</code>,
          así que no se ha podido pedir el despliegue. La portada se arma al
          desplegar, de modo que esto no se verá hasta el próximo. Hay que
          añadir esa variable en Coolify.
        </p>
      </div>
    );
  }

  if (resultado.estado === 'fallo') {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="text-amber-900 dark:text-amber-200">
          <strong>Guardado, pero el despliegue no salió.</strong> El webhook
          respondió: {resultado.detalle}. La portada seguirá como estaba hasta
          que se despliegue.
        </p>
      </div>
    );
  }

  return (
    <p className="flex items-center gap-2 text-sm text-zinc-500">
      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
      {resultado.estado === 'lanzado'
        ? 'Despliegue pedido. La portada tarda un par de minutos en cambiar.'
        : `Despliegue en cola: sale en ${resultado.segundos}s y la portada cambia poco después.`}
    </p>
  );
};

/*
  Acepta el nulo explícitamente, y hay que descartarlo ANTES de construir la
  fecha. `new Date(null)` no da fecha inválida: da el 1 de enero de 1970, así
  que el guardián de `Number.isNaN` lo dejaba pasar y una entrada propia sin
  fecha de publicación se pintaba en la lista como «1 ene 70». No se veía porque
  el tipo de aquí decía `string` mientras el servidor mandaba `string | null`.
*/
function fechaLegible(iso: string | null): string {
  if (!iso) return '';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  return f.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' });
}
