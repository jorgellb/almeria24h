import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import '../styles/tiempo.css';
import { CURVAS, LUGARES, MUNICIPIOS_LEVANTE, RELIEVE, RIOS, VECINOS, VISTA, type MunicipioMapa } from '../data/levante';
import { MUNICIPIO_TIEMPO_POR_DEFECTO, validarMunicipioTiempo } from '../data/municipiosTiempo';
import {
  fuerzaViento,
  resumenComarca,
  vientoLocal,
  vientoMedio,
  vistaDe,
  type Glifo as TipoGlifo,
  type Modo,
  type Vista,
} from '../lib/cielo';
import type { Tiempo } from '../lib/tiempo';
import { ArcoSolar } from './tiempo/ArcoSolar';
import { Curva24 } from './tiempo/Curva24';
import { Glifo, GlifoG } from './tiempo/Glifo';
import { BrujulaMini, RosaVientos } from './tiempo/RosaVientos';
import { useMedia } from './tiempo/useMedia';
import { rutaDelTiempo } from '../lib/tiempoRutas';
import { CamarasMojacar, MUNICIPIO_MOJACAR } from './tiempo/CamarasMojacar';
import { CamarasPulpi, MUNICIPIO_PULPI } from './tiempo/CamarasPulpi';
import { CamarasVera, MUNICIPIO_VERA } from './tiempo/CamarasVera';

/**
 * El tiempo en el Levante almeriense, sobre el mapa de sus catorce municipios.
 *
 * El mapa sigue siendo un LOCALIZADOR y no un mapa de calor: en una comarca
 * de treinta kilómetros las máximas de un día caben en tres o cuatro grados, y
 * una escala de color pintaría diferencias que no existen. El dato va escrito
 * y el cielo va dibujado, con su animación, encima de cada término.
 *
 * Lo que es de aquí y no de cualquier mapa del tiempo: el relieve de verdad
 * (Cabrera, Almagrera, los Filabres), el mar con sus ondas siguiendo la costa,
 * y el viento con su nombre de esta orilla en una rosa de los vientos, con
 * trazos que cruzan el mapa a su velocidad.
 *
 * Los trazados, el relieve y los ríos salen de `data/levante.ts`, que genera
 * `scripts/dibujar-levante.mjs` a partir de OpenStreetMap y Copernicus.
 */

interface Fila {
  codigo: string;
  nombre: string;
  tiempo: Tiempo | null;
}

/* ------------------------------------------------------------------ */
/* Ayudantes                                                            */
/* ------------------------------------------------------------------ */

/** Una consulta de medios que React puede leer sin efectos ni avisos de hidratación. */
const FAMILIA: Record<TipoGlifo, string> = {
  despejado: 'sol',
  pocasNubes: 'sol',
  entreNubes: 'nubes',
  nuboso: 'nubes',
  niebla: 'niebla',
  llovizna: 'lluvia',
  chubascos: 'lluvia',
  lluvia: 'lluvia',
  tormenta: 'tormenta',
  nieve: 'nieve',
};

const FECHA_LARGA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' });
const DIA_CORTO = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'Europe/Madrid' });
const RELOJ = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
/* Las fechas de MET son días («2026-12-18»): a mediodía UTC caen en ese día en Madrid. */
const delDia = (fecha: string) => new Date(`${fecha}T12:00:00Z`);
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const textoLluvia = (mm: number | null | undefined) =>
  mm == null ? '—' : mm === 0 ? 'Sin lluvia' : `${mm.toLocaleString('es-ES', { maximumFractionDigits: 1 })} l/m²`;

const nivelUv = (uv: number) =>
  uv < 3 ? 'Bajo' : uv < 6 ? 'Moderado' : uv < 8 ? 'Alto' : uv < 11 ? 'Muy alto' : 'Extremo';

/** El dibujo que más se repite en la comarca: el del selector de días. */
function glifoComun(vistas: Array<Vista | null>): { glifo: TipoGlifo; noche: boolean } | null {
  const cuenta = new Map<TipoGlifo, number>();
  let noches = 0;
  let total = 0;
  for (const v of vistas) {
    if (!v) continue;
    total++;
    if (v.noche) noches++;
    cuenta.set(v.glifo, (cuenta.get(v.glifo) ?? 0) + 1);
  }
  if (total === 0) return null;
  const [glifo] = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0];
  return { glifo, noche: noches > total / 2 };
}

/*
  Dónde va el rótulo de cada municipio. De fábrica, en el polo del término
  (el punto más ancho); en el centro de la comarca hay seis términos en poco
  sitio y algunos se apartan para no pisarse. Los desplazamientos salen de una
  búsqueda que mide la caja de cada rótulo (dibujo, grados, mínima y nombre)
  al tamaño de escritorio y al del móvil, y exige que el dibujo quede dentro de
  su término. Garrucha, que no tiene sitio dentro, sale al mar con una guía.
*/
const AJUSTES: Record<string, { dx: number; dy: number }> = {
  '04016': { dx: 0, dy: -48 }, // Antas
  '04022': { dx: -18, dy: -48 }, // Bédar
  '04035': { dx: 0, dy: -6 }, // Cuevas del Almanzora
  '04048': { dx: 6, dy: 12 }, // Los Gallardos
  '04059': { dx: 0, dy: -24 }, // Lubrín
  '04064': { dx: 42, dy: 54 }, // Mojácar
  '04075': { dx: -18, dy: 0 }, // Pulpí: que la mínima no roce el borde del móvil
  '04093': { dx: -6, dy: 0 }, // Turre
  '04100': { dx: 0, dy: 6 }, // Vera
};

const posicionRotulo = (m: MunicipioMapa) => {
  const base = m.etiqueta ?? { x: m.cx, y: m.cy };
  const ajuste = AJUSTES[m.codigo] ?? { dx: 0, dy: 0 };
  return { x: base.x + ajuste.dx, y: base.y + ajuste.dy };
};

/* Los trazos del viento: líneas suaves y paralelas que luego se giran todas. */
const SOPLOS = Array.from({ length: 15 }, (_, i) => {
  const y = -770 + i * 110;
  return {
    d: `M-900,${y} C-450,${y - 26} -450,${y + 26} 0,${y} S450,${y - 26} 900,${y}`,
    fase: ((i * 137) % 570) / 570,
  };
});

/* ------------------------------------------------------------------ */
/* El componente                                                        */
/* ------------------------------------------------------------------ */

export const MapaTiempo: React.FC = () => {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modo, setModo] = useState<Modo>('ahora');
  const [elegido, setElegido] = useState<string>(MUNICIPIO_TIEMPO_POR_DEFECTO);
  const [reloj, setReloj] = useState<number | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const ficha = useRef<HTMLElement>(null);
  const quieto = useMedia('(prefers-reduced-motion: reduce)');
  const ancho = useMedia('(min-width: 1024px)');

  // Quien llega desde el tiempo de la cabecera (/tiempo?municipio=04100) ve la ficha de ese municipio.
  useEffect(() => {
    const pedido = validarMunicipioTiempo(new URLSearchParams(location.search).get('municipio') ?? '');
    // oxlint-disable-next-line react/set-state-in-effect -- la dirección solo se conoce en el navegador; leerla al pintar descuadraría la hidratación
    if (pedido) setElegido(pedido);
  }, []);

  /*
    El servidor contesta al momento con lo que tenga. Si falta algún
    municipio —MET falló en ese punto— se enseña lo que hay y se vuelve a
    preguntar dos veces más, con calma.
  */
  useEffect(() => {
    let vivo = true;
    let espera: ReturnType<typeof setTimeout>;
    const ESPERAS = [15_000, 60_000];
    let vuelta = 0;

    const preguntar = () => {
      fetch('/api/tiempo/levante.json', { cache: 'no-store' })
        .then((r) => {
          if (!r.ok) throw new Error(`respuesta ${r.status}`);
          return r.json();
        })
        .then((d) => {
          if (!vivo) return;
          const municipios: Fila[] = d.municipios ?? [];
          setFilas(municipios);
          setReloj(Date.now());
          setError(
            municipios.some((m) => m.tiempo)
              ? null
              : 'La predicción no está disponible ahora mismo. Vuelve a intentarlo en unos minutos.'
          );
          if (!d.completo && vuelta < ESPERAS.length) espera = setTimeout(preguntar, ESPERAS[vuelta++]);
        })
        .catch(() => {
          if (!vivo) return;
          setFilas((f) => f ?? []);
          setError('No se ha podido consultar la predicción. Comprueba la conexión y recarga la página.');
        });
    };

    preguntar();
    // El reloj avanza solo: el sol del arco y el «ahora» de la curva no se quedan donde se abrió la página.
    const minuto = setInterval(() => setReloj((r) => (r === null ? r : Date.now())), 60_000);
    return () => {
      vivo = false;
      clearTimeout(espera);
      clearInterval(minuto);
    };
  }, []);

  /* Fuera de la vista, todo quieto: las animaciones no gastan batería mientras se lee otra cosa. */
  useEffect(() => {
    const nodo = raiz.current;
    if (!nodo || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(([entrada]) => {
      nodo.dataset.quieto = entrada.isIntersecting ? '0' : '1';
    });
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);

  const porCodigo = useMemo(() => new Map((filas ?? []).map((f) => [f.codigo, f])), [filas]);

  const dias = useMemo(() => {
    const conDias = (filas ?? []).find((f) => f.tiempo?.proximos?.length);
    return (conDias?.tiempo?.proximos ?? []).map((d) => d.fecha);
  }, [filas]);

  const vistas = useMemo(
    () => new Map(MUNICIPIOS_LEVANTE.map((m) => [m.codigo, vistaDe(porCodigo.get(m.codigo)?.tiempo, modo)])),
    [porCodigo, modo]
  );

  const viento = useMemo(
    () => vientoMedio([...vistas.values()].map((v) => ({ kmh: v?.vientoKmh, grados: v?.vientoGrados }))),
    [vistas]
  );

  const elegir = (codigo: string, desdeElMapa = false) => {
    setElegido(codigo);
    // En una columna la ficha queda debajo del mapa: se baja hasta ella para que se vea qué ha cambiado.
    if (desdeElMapa && !ancho) ficha.current?.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
  };

  const cargando = filas === null;
  const municipio = MUNICIPIOS_LEVANTE.find((m) => m.codigo === elegido) ?? MUNICIPIOS_LEVANTE[0];

  return (
    <div ref={raiz} className="cielo-t space-y-6">
      <Portada filas={filas} vistas={vistas} modo={modo} viento={viento} reloj={reloj} quieto={quieto} />

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300" role="alert">
          {error}
        </p>
      )}

      <SelectorDias modo={modo} dias={dias} porCodigo={porCodigo} onModo={setModo} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
        <Mapa
          vistas={vistas}
          cargando={cargando}
          modo={modo}
          elegido={elegido}
          viento={viento}
          onElegir={(c) => elegir(c, true)}
        />
        <Ficha
          ref={ficha}
          municipio={municipio}
          fila={porCodigo.get(elegido) ?? null}
          cargando={cargando}
          modo={modo}
          reloj={reloj}
          onModo={setModo}
        />
      </div>

      {elegido === MUNICIPIO_VERA && <CamarasVera quieto={quieto} />}
      {elegido === MUNICIPIO_MOJACAR && <CamarasMojacar quieto={quieto} />}
      {elegido === MUNICIPIO_PULPI && <CamarasPulpi quieto={quieto} />}

      <section aria-labelledby="catorce-titulo">
        <h2 id="catorce-titulo" className="antetitulo-t mb-3">
          Los catorce municipios · {modo === 'ahora' ? 'ahora' : modo === 'hoy' ? 'hoy' : DIA_CORTO.format(delDia(modo))}
        </h2>
        <ul className="catorce-t">
          {[...MUNICIPIOS_LEVANTE]
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
            .map((m) => {
              const v = vistas.get(m.codigo);
              return (
                <li key={m.codigo}>
                  <button type="button" className="pueblo-t" aria-pressed={elegido === m.codigo} onClick={() => elegir(m.codigo, true)}>
                    {v ? <Glifo tipo={v.glifo} noche={v.noche} quieto /> : <span className="h-9 w-9" />}
                    <span className="n">{m.nombre}</span>
                    <span className="g">{v?.principal != null ? `${v.principal}°` : cargando ? '·' : '—'}</span>
                  </button>
                </li>
              );
            })}
        </ul>
      </section>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* La cabecera                                                          */
/* ------------------------------------------------------------------ */

const Portada: React.FC<{
  filas: Fila[] | null;
  vistas: Map<string, Vista | null>;
  modo: Modo;
  viento: { kmh: number; grados: number } | null;
  reloj: number | null;
  quieto: boolean;
}> = ({ filas, vistas, modo, viento, reloj, quieto }) => {
  const nombres = new Map(MUNICIPIOS_LEVANTE.map((m) => [m.codigo, m.nombre]));
  const lista = [...vistas.entries()].filter((e): e is [string, Vista] => e[1] !== null);
  const deNoche = lista.length > 0 && lista.filter(([, v]) => v.noche).length > lista.length / 2;
  const resumen = resumenComarca(
    lista.map(([c, v]) => ({ nombre: nombres.get(c) ?? c, temperatura: v.principal, icono: FAMILIA[v.glifo] })),
    { noche: deNoche }
  );
  const minimas =
    modo === 'ahora'
      ? null
      : resumenComarca(lista.map(([c, v]) => ({ nombre: nombres.get(c) ?? c, temperatura: v.secundaria, icono: FAMILIA[v.glifo] })));
  const local = viento ? vientoLocal(viento.grados) : null;

  const fecha =
    modo === 'ahora' || modo === 'hoy'
      ? reloj
        ? mayuscula(FECHA_LARGA.format(reloj))
        : 'Hoy'
      : mayuscula(FECHA_LARGA.format(delDia(modo)));

  return (
    <section className="portada-t">
      <div>
        <p className="antetitulo-t">
          {fecha}
          {modo === 'ahora' && reloj ? ` · ${RELOJ.format(reloj)}` : ''}
        </p>
        {/* Se anuncia el parte, no el reloj de arriba: con él dentro, el lector de pantalla hablaba cada minuto. */}
        <div aria-live="polite">
        <h2 className="titular-t">
          {filas === null ? 'Consultando el cielo de la comarca…' : resumen ? resumen.cielo : 'Sin predicción por ahora'}
        </h2>
        {/* El párrafo está siempre, también mientras se consulta: con su alto
            reservado en tiempo.css, al llegar los datos no empuja hacia abajo
            los días y el mapa (CLS de 0,11 en móvil, 20-dic). */}
        <p className="entradilla-t" aria-hidden={resumen ? undefined : true}>
          {resumen && (<>{modo === 'ahora' ? (
              resumen.frio.temperatura === resumen.calor.temperatura ? (
                <>
                  Ahora hay <strong>{resumen.calor.temperatura}°</strong> en toda la comarca.
                </>
              ) : (
                <>
                  Ahora, <strong>{resumen.frio.temperatura}°</strong> en {resumen.frio.nombre} y{' '}
                  <strong>{resumen.calor.temperatura}°</strong> en {resumen.calor.nombre}.
                </>
              )
            ) : (
              <>
                Máxima de <strong>{resumen.calor.temperatura}°</strong> en {resumen.calor.nombre}
                {minimas ? (
                  <>
                    ; mínima de <strong>{minimas.frio.temperatura}°</strong> en {minimas.frio.nombre}
                  </>
                ) : null}
                .
              </>
            )}{' '}
            {viento && local && viento.kmh >= 5
              ? `${mayuscula(local.nombre)} ${fuerzaViento(viento.kmh)}, a ${viento.kmh} km/h de media.`
              : viento
                ? 'Viento en calma.'
                : ''}
          </>)}
        </p>
        </div>
      </div>
      {/* Y el hueco del arco del sol, del mismo tamaño, hasta que se sabe la hora. */}
      {reloj !== null ? (
        <ArcoSolar ahora={reloj} lat={37.2435} lon={-1.8591} quieto={quieto} />
      ) : (
        <div className="arco-t arco-hueco" aria-hidden="true" />
      )}
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* El selector de días                                                  */
/* ------------------------------------------------------------------ */

const SelectorDias: React.FC<{
  modo: Modo;
  dias: string[];
  porCodigo: Map<string, Fila>;
  onModo: (m: Modo) => void;
}> = ({ modo, dias, porCodigo, onModo }) => {
  const opciones: Modo[] = ['ahora', 'hoy', ...dias];
  const grupo = useRef<HTMLDivElement>(null);

  const conFlechas = (e: React.KeyboardEvent) => {
    const i = opciones.indexOf(modo);
    const siguiente = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : null;
    if (siguiente === null) return;
    e.preventDefault();
    const j = (siguiente + opciones.length) % opciones.length;
    onModo(opciones[j]);
    grupo.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[j]?.focus();
  };

  return (
    <div ref={grupo} className="dias-t" role="radiogroup" tabIndex={-1} aria-label="Qué día ver" onKeyDown={conFlechas}>
      {opciones.map((o) => {
        const vistas = MUNICIPIOS_LEVANTE.map((m) => vistaDe(porCodigo.get(m.codigo)?.tiempo, o));
        const comun = glifoComun(vistas);
        const principales = vistas.map((v) => v?.principal).filter((n): n is number => n != null);
        const segundas = vistas.map((v) => (o === 'ahora' ? v?.principal : v?.secundaria)).filter((n): n is number => n != null);
        const activo = o === modo;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={activo}
            tabIndex={activo ? 0 : -1}
            className="dia-t"
            onClick={() => onModo(o)}
          >
            {comun ? <Glifo tipo={comun.glifo} noche={comun.noche} quieto /> : <span className="h-9 w-9" />}
            <span className="nombre-dia">{o === 'ahora' ? 'Ahora' : o === 'hoy' ? 'Hoy' : DIA_CORTO.format(delDia(o))}</span>
            <span className="grados-dia">
              {principales.length ? `${Math.max(...principales)}°` : '—'}
              {segundas.length ? <span>{Math.min(...segundas)}°</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* El mapa                                                              */
/* ------------------------------------------------------------------ */

const ONDAS = [96, 70, 48, 30, 16];

const Mapa: React.FC<{
  vistas: Map<string, Vista | null>;
  cargando: boolean;
  modo: Modo;
  elegido: string;
  viento: { kmh: number; grados: number } | null;
  onElegir: (codigo: string) => void;
}> = ({ vistas, cargando, modo, elegido, viento, onElegir }) => {
  const id = useId().replace(/[^\w-]/g, '');
  const compacto = useMedia('(max-width: 639px)');
  /*
    En el móvil el mapa ocupa la pantalla de lado a lado y se recorta a la
    comarca, sin la rosa (el viento ya lo dicen la cabecera, la ficha y los
    trazos): así los rótulos pueden crecer un veinte por ciento sin pisarse.
  */
  const escala = compacto ? 1.2 : 1;
  const encuadre = compacto ? '0 0 910 1190' : `0 0 ${VISTA.ancho} ${VISTA.alto}`;
  const elegidoM = MUNICIPIOS_LEVANTE.find((m) => m.codigo === elegido);
  const sopla = viento && viento.kmh >= 5;
  const duracion = sopla ? Math.min(20, Math.max(2.2, 570 / (viento.kmh * 3.2))) : 0;

  const tierra = (
    <>
      <path d={VECINOS} />
      {MUNICIPIOS_LEVANTE.map((m) => (
        <path key={m.codigo} d={m.d} />
      ))}
    </>
  );

  return (
    <figure className="mapa-t">
      <svg viewBox={encuadre} role="group" aria-label="Mapa del tiempo del Levante almeriense">
        <defs>
          <clipPath id={`${id}-tierra`}>{tierra}</clipPath>
        </defs>

        {/* El mar, con ondas que siguen la costa: cada una es la tierra con un trazo ancho debajo. */}
        <rect width={VISTA.ancho} height={VISTA.alto} fill="var(--mar)" />
        {ONDAS.map((r, i) => (
          <g key={r} fill="none" strokeLinejoin="round" aria-hidden="true">
            <g stroke="var(--mar-onda)" strokeWidth={r * 2} strokeOpacity={0.35 + i * 0.12}>
              {tierra}
            </g>
            <g stroke={i === ONDAS.length - 1 ? 'var(--mar-orilla)' : 'var(--mar)'} strokeWidth={r * 2 - 3}>
              {tierra}
            </g>
          </g>
        ))}

        <path className="vecinos" d={VECINOS} aria-hidden="true" />
        <g className="comarca-filo" aria-hidden="true">
          {MUNICIPIOS_LEVANTE.map((m) => (
            <path key={m.codigo} d={m.d} />
          ))}
        </g>

        {/* Los términos: lo que se pulsa. */}
        <g role="group" aria-label="Municipios">
          {MUNICIPIOS_LEVANTE.map((m) => {
            const v = vistas.get(m.codigo);
            return (
              <g
                key={m.codigo}
                className="termino-t"
                role="button"
                tabIndex={0}
                aria-pressed={elegido === m.codigo}
                aria-label={`${m.nombre}${v?.principal != null ? `: ${v.principal} grados` : ''}${v?.cielo ? `, ${v.cielo.toLowerCase()}` : ''}`}
                onClick={() => onElegir(m.codigo)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onElegir(m.codigo);
                  }
                }}
              >
                <path d={m.d} />
              </g>
            );
          })}
        </g>

        <image className="relieve" href={RELIEVE} x={0} y={0} width={VISTA.ancho} height={VISTA.alto} clipPath={`url(#${id}-tierra)`} preserveAspectRatio="none" aria-hidden="true" />
        <g className="curvas" aria-hidden="true">
          {CURVAS.map((c) => (
            <path key={c.nivel} d={c.d} />
          ))}
        </g>
        <path className="vecinos-velo" d={VECINOS} aria-hidden="true" />

        <g className="rios" aria-hidden="true">
          {RIOS.map((r) => (
            <path key={r.nombre} d={r.d} />
          ))}
        </g>
        {/* Derecho y no a lo largo del cauce: el Almanzora serpentea tanto que las letras salían torcidas. */}
        <text className="rotulo-rio" x={92} y={338} transform="rotate(4 92 338)" textAnchor="middle" aria-hidden="true">
          Río Almanzora
        </text>

        <g className="lindes" aria-hidden="true">
          {MUNICIPIOS_LEVANTE.map((m) => (
            <path key={m.codigo} d={m.d} />
          ))}
        </g>
        {elegidoM && <path key={elegidoM.codigo} className="elegido-filo" d={elegidoM.d} pathLength={1} />}

        {LUGARES.map((l) => (
          <text key={l.texto} className={`lugar lugar-${l.tipo}`} x={l.x} y={l.y} textAnchor="middle" aria-hidden="true">
            {l.texto}
          </text>
        ))}

        {/* El viento: trazos que avanzan en su dirección y a su velocidad. */}
        {sopla && (
          <g transform={`translate(${VISTA.ancho / 2} ${VISTA.alto / 2}) rotate(${(viento.grados + 90) % 360})`} aria-hidden="true">
            {SOPLOS.map((s) => (
              <path
                key={s.d}
                className="soplo"
                d={s.d}
                style={{ animationDuration: `${duracion}s`, animationDelay: `${-s.fase * duracion}s` }}
              />
            ))}
          </g>
        )}

        {!compacto && <RosaVientos x={872} y={600} kmh={viento?.kmh ?? null} grados={viento?.grados ?? null} />}

        {MUNICIPIOS_LEVANTE.map((m) => (
          <circle key={m.codigo} className="nucleo" cx={m.nucleo.x} cy={m.nucleo.y} r={4.5} aria-hidden="true" />
        ))}

        {/* Los rótulos. Se vuelven a montar al cambiar de día, y entran escalonados. */}
        {MUNICIPIOS_LEVANTE.map((m, i) => {
          const v = vistas.get(m.codigo);
          const { x, y } = posicionRotulo(m);
          const tam = 64 * escala;
          return (
            <g key={`${m.codigo}-${modo}-${v ? 1 : 0}`} className={`chip-t${elegido === m.codigo ? ' elegido' : ''}`} aria-hidden="true">
              {m.etiqueta && <line className="guia" x1={m.nucleo.x + 6} y1={m.nucleo.y} x2={x - tam * 0.55 - 4} y2={y} />}
              <g className="entra" style={{ animationDelay: `${i * 45}ms` }}>
                {v ? (
                  <>
                    <GlifoG tipo={v.glifo} noche={v.noche} x={x - tam * 0.42} y={y - 2} tam={tam} />
                    <text className="grados" x={x + 2 * escala} y={y + 12 * escala}>
                      {v.principal != null ? `${v.principal}°` : '—'}
                      {v.secundaria != null && <tspan className="minima" dx={4}>{`${v.secundaria}°`}</tspan>}
                    </text>
                  </>
                ) : (
                  <text className="grados" x={x} y={y + 12} textAnchor="middle">
                    {cargando ? '·' : '—'}
                  </text>
                )}
                <text className="pueblo" x={x} y={y + 46 * escala} textAnchor="middle">
                  {m.nombre}
                </text>
              </g>
            </g>
          );
        })}
      </svg>

      <figcaption className="creditos-t">
        Pulsa un municipio para ver su predicción. Predicción de{' '}
        <a href="https://api.met.no/" rel="noopener">MET Norway</a> (CC BY 4.0). Lindes y ríos: © colaboradores de{' '}
        <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> (ODbL). Relieve: Copernicus DEM GLO-90,
        © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, proporcionado bajo COPERNICUS por la Unión Europea y la ESA.
      </figcaption>
    </figure>
  );
};

/* ------------------------------------------------------------------ */
/* La ficha                                                             */
/* ------------------------------------------------------------------ */

const Ficha = React.forwardRef<
  HTMLElement,
  {
    municipio: MunicipioMapa;
    fila: Fila | null;
    cargando: boolean;
    modo: Modo;
    reloj: number | null;
    onModo: (m: Modo) => void;
  }
>(function Ficha({ municipio, fila, cargando, modo, reloj, onModo }, ref) {
  const t = fila?.tiempo ?? null;
  const v = vistaDe(t, modo);
  const cuando = modo === 'ahora' ? 'Ahora en' : modo === 'hoy' ? 'Hoy en' : `${mayuscula(DIA_CORTO.format(delDia(modo)))} en`;
  const local = vientoLocal(v?.vientoGrados);

  const datos: Array<{ clave: string; rotulo: string; contenido: React.ReactNode }> = [];
  if (v) {
    datos.push({
      clave: 'viento',
      rotulo: 'Viento',
      contenido: (
        <span className="viento-dato">
          <BrujulaMini grados={v.vientoGrados} />
          <span>
            {v.vientoKmh == null ? '—' : v.vientoKmh < 5 ? 'En calma' : local ? mayuscula(local.nombre) : '—'}
            {v.vientoKmh != null && v.vientoKmh >= 5 && (
              <small>
                {v.vientoKmh} km/h · {fuerzaViento(v.vientoKmh)}
                {modo === 'ahora' ? '' : ', en su momento más fuerte'}
              </small>
            )}
          </span>
        </span>
      ),
    });
    datos.push({
      clave: 'lluvia',
      rotulo: 'Lluvia',
      contenido: (
        <>
          {textoLluvia(v.lluviaMm)}
          <small>{modo === 'ahora' ? 'en la próxima hora' : 'en todo el día'}</small>
        </>
      ),
    });
  }
  if (t && modo === 'ahora' && t.ahora?.humedad != null) {
    datos.push({ clave: 'humedad', rotulo: 'Humedad', contenido: <>{t.ahora.humedad}%</> });
  } else if (t && modo === 'hoy' && t.humedadMin != null && t.humedadMax != null) {
    datos.push({ clave: 'humedad', rotulo: 'Humedad', contenido: <>{t.humedadMin}–{t.humedadMax}%</> });
  }
  if (t && (modo === 'ahora' || modo === 'hoy') && t.uvMax != null) {
    datos.push({
      clave: 'uv',
      rotulo: 'Índice UV del día',
      contenido: (
        <>
          {t.uvMax} · {nivelUv(t.uvMax)}
          <span className="uv-barra" aria-hidden="true">
            <i style={{ left: `${Math.min(100, (t.uvMax / 11) * 100)}%` }} />
          </span>
        </>
      ),
    });
  }

  const matiz =
    t && modo === 'ahora' && t.ahora?.sensacion != null
      ? `Sensación de ${t.ahora.sensacion}°`
      : t && modo === 'hoy' && t.sensacionMin != null && t.sensacionMax != null
        ? `Sensación entre ${t.sensacionMin}° y ${t.sensacionMax}°`
        : null;

  return (
    <aside ref={ref} className="ficha-t" aria-live="polite" aria-labelledby="ficha-tiempo-titulo">
      <div className="cabeza">
        <p className="rotulo">{cuando}</p>
        <h2 id="ficha-tiempo-titulo">{municipio.nombre}</h2>
      </div>

      {!v ? (
        <p className="px-5 py-10 text-center text-sm" style={{ color: 'var(--levante)' }}>
          {cargando ? 'Consultando la predicción…' : 'No hay predicción para este municipio ahora mismo.'}
        </p>
      ) : (
        <div key={`${municipio.codigo}-${modo}`} className="entra">
          <div className="heroe">
            <Glifo tipo={v.glifo} noche={v.noche} titulo={v.cielo ?? undefined} />
            <div>
              <p className="grande">
                {v.principal ?? '—'}°{v.secundaria != null && <small>{v.secundaria}°</small>}
              </p>
              {v.cielo && <p className="cielo-texto">{v.cielo}</p>}
              {matiz && <p className="matiz">{matiz}</p>}
            </div>
          </div>

          {(modo === 'ahora' || modo === 'hoy') && t?.horas && reloj !== null && t.horas.length > 3 && (
            <div className="seccion">
              <p className="rotulo mb-2">Las próximas horas</p>
              <Curva24 horas={t.horas} ahora={reloj} lat={municipio.lat} lon={municipio.lon} />
            </div>
          )}

          {datos.length > 0 && (
            <dl className="datos">
              {datos.map((d, i) => (
                <div key={d.clave} className="dato" style={i === datos.length - 1 && datos.length % 2 === 1 ? { gridColumn: 'span 2' } : undefined}>
                  <dt className="rotulo">{d.rotulo}</dt>
                  <dd>{d.contenido}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {t?.proximos && t.proximos.length > 0 && (
        <div className="seccion">
          <p className="rotulo">Los próximos días</p>
          <div className="proximos">
            {t.proximos.map((d) => {
              const vd = vistaDe(t, d.fecha);
              return (
                <button
                  key={d.fecha}
                  type="button"
                  className="proximo"
                  aria-pressed={modo === d.fecha}
                  onClick={() => onModo(modo === d.fecha ? 'hoy' : d.fecha)}
                >
                  <span className="rotulo">{DIA_CORTO.format(delDia(d.fecha))}</span>
                  {vd && <Glifo tipo={vd.glifo} quieto />}
                  <span className="font-bold tabular-nums">{d.maxima ?? '—'}°</span>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--levante)' }}>
                    {d.minima ?? '—'}°
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="pie">
        <a className="enlace-pueblo" href={rutaDelTiempo(municipio.nombre)}>
          El tiempo en {municipio.nombre}, hora a hora <span aria-hidden="true">→</span>
        </a>
      </p>

      {t && (
        <p className="pie">
          Predicción de MET Norway · actualizada a las {RELOJ.format(new Date(t.actualizado))}
        </p>
      )}
    </aside>
  );
});
