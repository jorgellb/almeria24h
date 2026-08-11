import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, Minus, Pause, Play, Plus, Square, Type } from 'lucide-react';

/**
 * Barra de lectura de la noticia: tamaño de letra y escucha en voz alta.
 *
 * Estaba dentro de la ventana emergente de previsualización, que se ha
 * retirado. Aquí sirve de verdad: es en la noticia entera donde alguien se
 * sienta a leer, o donde le viene bien que se la lean.
 *
 * No recibe el texto por props. Lo saca del propio HTML ya pintado, así que
 * vale igual para una noticia ingerida (párrafos sueltos) y para una entrada
 * escrita en el panel (HTML con títulos, listas y citas), sin duplicar el
 * contenido en el JavaScript que se descarga.
 */

const TAMANOS = ['normal', 'grande', 'enorme'] as const;
type Tamano = (typeof TAMANOS)[number];

const CLAVE_TAMANO = 'a24h:tamano-lectura';

/** Elementos que se leen. El resto —pies de foto, anuncios— se salta. */
const LEIBLES = 'p, h2, h3, h4, li, blockquote';

interface Props {
  /** Titular, que se lee antes del cuerpo. */
  titulo: string;
  /** Id del contenedor del texto. */
  objetivo?: string;
}

interface Trozo {
  texto: string;
  elemento: HTMLElement | null;
  /** Silencio después, en milisegundos. Marca el final de un párrafo. */
  pausa: number;
}

export const HerramientasLectura: React.FC<Props> = ({
  titulo,
  objetivo = 'cuerpo-lectura',
}) => {
  const [tamano, setTamano] = useState<Tamano>('normal');
  const [estado, setEstado] = useState<'parado' | 'leyendo' | 'pausado'>('parado');
  const [voz, setVoz] = useState<SpeechSynthesisVoice | null>(null);
  const [soportado, setSoportado] = useState(true);
  const [progreso, setProgreso] = useState({ actual: 0, total: 0 });

  const trozos = useRef<Trozo[]>([]);
  const indice = useRef(0);
  const resaltado = useRef<HTMLElement | null>(null);
  // Distingue el parón que pide el lector del que provoca el propio navegador.
  const detenido = useRef(false);

  /* ---------------- tamaño de letra ---------------- */

  const aplicarTamano = useCallback(
    (nuevo: Tamano) => {
      const caja = document.getElementById(objetivo);
      if (caja) caja.dataset.tamano = nuevo;
      setTamano(nuevo);
      try {
        localStorage.setItem(CLAVE_TAMANO, nuevo);
      } catch {
        // Navegación privada con almacenamiento bloqueado: no es motivo para
        // que el botón deje de funcionar en esta página.
      }
    },
    [objetivo]
  );

  useEffect(() => {
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(CLAVE_TAMANO);
    } catch {
      /* ignorado */
    }
    if (guardado && (TAMANOS as readonly string[]).includes(guardado)) {
      aplicarTamano(guardado as Tamano);
    }
  }, [aplicarTamano]);

  /* ---------------- voz ---------------- */

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSoportado(false);
      return;
    }

    // Las voces llegan tarde: en Chrome la primera llamada devuelve una lista
    // vacía y el navegador avisa después con este evento.
    const cargar = () => setVoz(elegirVoz(window.speechSynthesis.getVoices()));
    cargar();
    window.speechSynthesis.addEventListener('voiceschanged', cargar);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', cargar);
  }, []);

  const limpiarResaltado = useCallback(() => {
    resaltado.current?.classList.remove('leyendo-ahora');
    resaltado.current = null;
  }, []);

  const parar = useCallback(() => {
    detenido.current = true;
    window.speechSynthesis.cancel();
    limpiarResaltado();
    setEstado('parado');
    setProgreso({ actual: 0, total: 0 });
  }, [limpiarResaltado]);

  // Al salir de la página la locución seguiría sonando sobre la siguiente.
  useEffect(() => {
    const alSalir = () => window.speechSynthesis?.cancel();
    window.addEventListener('pagehide', alSalir);
    return () => {
      window.removeEventListener('pagehide', alSalir);
      alSalir();
    };
  }, []);

  const decirSiguiente = useCallback(() => {
    if (detenido.current) return;

    const trozo = trozos.current[indice.current];
    if (!trozo) {
      limpiarResaltado();
      setEstado('parado');
      setProgreso({ actual: 0, total: 0 });
      return;
    }

    // Se marca lo que suena para poder seguir la lectura con la vista.
    if (trozo.elemento && trozo.elemento !== resaltado.current) {
      limpiarResaltado();
      trozo.elemento.classList.add('leyendo-ahora');
      resaltado.current = trozo.elemento;
    }
    setProgreso({ actual: indice.current + 1, total: trozos.current.length });

    const locucion = new SpeechSynthesisUtterance(trozo.texto);
    locucion.lang = voz?.lang ?? 'es-ES';
    if (voz) locucion.voice = voz;
    /*
      Un pelo por debajo del ritmo por defecto y con el tono sin tocar. Subir
      el tono es lo que da ese aire de dibujo animado que delata a las voces
      sintéticas; leer un poco más despacio es lo que hace un locutor.
    */
    locucion.rate = 0.97;
    locucion.pitch = 1;

    const seguir = () => {
      indice.current += 1;
      if (trozo.pausa > 0) setTimeout(decirSiguiente, trozo.pausa);
      else decirSiguiente();
    };

    locucion.onend = seguir;
    locucion.onerror = seguir;

    window.speechSynthesis.speak(locucion);
  }, [voz, limpiarResaltado]);

  const empezar = useCallback(() => {
    const lista = recogerTexto(objetivo, titulo);
    if (lista.length === 0) return;

    window.speechSynthesis.cancel();
    trozos.current = lista;
    indice.current = 0;
    detenido.current = false;
    setEstado('leyendo');
    decirSiguiente();

    /*
      Hay aparatos sin ninguna voz instalada. Ahí `speak` no falla ni avisa:
      simplemente no suena nada, y el botón se quedaría en «Pausar» para
      siempre. Si al segundo no ha empezado a hablar, se vuelve al estado
      inicial en vez de dejar al lector esperando algo que no va a llegar.
    */
    setTimeout(() => {
      const sintesis = window.speechSynthesis;
      if (!detenido.current && !sintesis.speaking && !sintesis.pending) parar();
    }, 1200);
  }, [objetivo, titulo, decirSiguiente, parar]);

  /*
    Chrome deja de hablar solo pasados unos segundos si nadie le toca. Este
    pellizco periódico lo mantiene despierto; se salta cuando ha sido el lector
    quien ha pausado, para no reanudar por su cuenta.
  */
  useEffect(() => {
    if (estado !== 'leyendo') return;
    const reloj = setInterval(() => {
      if (!window.speechSynthesis.paused) window.speechSynthesis.resume();
    }, 5000);
    return () => clearInterval(reloj);
  }, [estado]);

  const alternarPausa = () => {
    if (estado === 'leyendo') {
      window.speechSynthesis.pause();
      setEstado('pausado');
    } else if (estado === 'pausado') {
      window.speechSynthesis.resume();
      setEstado('leyendo');
    }
  };

  const paso = TAMANOS.indexOf(tamano);

  return (
    <div className="my-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 px-4 py-3">
      {/* --------- tamaño de letra --------- */}
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          <Type className="w-3.5 h-3.5" />
          Tamaño
        </span>
        <div className="flex items-center rounded-lg border border-zinc-300 dark:border-zinc-700 overflow-hidden">
          <button
            onClick={() => aplicarTamano(TAMANOS[Math.max(0, paso - 1)])}
            disabled={paso === 0}
            aria-label="Reducir el tamaño de letra"
            className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          {/* El escalón actual se ve, no hay que adivinarlo. */}
          <span className="px-2 text-xs font-bold tabular-nums text-zinc-500 border-x border-zinc-300 dark:border-zinc-700">
            {paso + 1}/3
          </span>
          <button
            onClick={() => aplicarTamano(TAMANOS[Math.min(TAMANOS.length - 1, paso + 1)])}
            disabled={paso === TAMANOS.length - 1}
            aria-label="Aumentar el tamaño de letra"
            className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <span className="hidden sm:block w-px h-6 bg-zinc-200 dark:bg-zinc-800" />

      {/* --------- escuchar --------- */}
      {!soportado ? (
        <span className="text-xs text-zinc-500">
          Este navegador no puede leer la noticia en voz alta.
        </span>
      ) : (
        <div className="flex items-center gap-2">
          {estado === 'parado' ? (
            <button
              onClick={empezar}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-700 transition-colors"
            >
              <Headphones className="w-4 h-4" />
              Escuchar noticia
            </button>
          ) : (
            <>
              <button
                onClick={alternarPausa}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-700 transition-colors"
              >
                {estado === 'leyendo' ? (
                  <>
                    <Pause className="w-4 h-4" /> Pausar
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" /> Continuar
                  </>
                )}
              </button>
              <button
                onClick={parar}
                aria-label="Detener la lectura"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] tabular-nums text-zinc-500" aria-live="polite">
                {progreso.actual}/{progreso.total}
              </span>
            </>
          )}

          {voz && estado === 'parado' && (
            <span className="hidden md:inline text-[11px] text-zinc-400" title={voz.name}>
              voz: {voz.name.replace(/^Microsoft |^Google /, '').split(/[-(]/)[0].trim()}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- */

/**
 * La mejor voz española disponible.
 *
 * La lista depende del sistema, y va desde las voces de los años dos mil
 * —metálicas, con entonación plana— hasta las neuronales de ahora, que
 * respiran y acentúan. Sin elegir, el navegador coge la primera, que suele ser
 * la peor. Se puntúa lo que delata a las buenas.
 */
function elegirVoz(voces: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const españolas = voces.filter((v) => v.lang?.toLowerCase().startsWith('es'));
  if (españolas.length === 0) return null;

  const puntuar = (v: SpeechSynthesisVoice) => {
    let puntos = 0;
    // Nombres con los que se anuncian las voces neuronales.
    if (/natural|neural|premium|enhanced|online/i.test(v.name)) puntos += 100;
    // Las que no se sintetizan en el aparato suelen ser las de servidor.
    if (!v.localService) puntos += 50;
    if (/google/i.test(v.name)) puntos += 40;
    // Castellano antes que otras variantes: es el acento del lector de aquí.
    if (v.lang.toLowerCase() === 'es-es') puntos += 25;
    // «Desktop» marca a las viejas voces SAPI de Windows.
    if (/desktop/i.test(v.name)) puntos -= 40;
    return puntos;
  };

  return [...españolas].sort((a, b) => puntuar(b) - puntuar(a))[0];
}

/**
 * Texto de la noticia, troceado en frases.
 *
 * Se trocea por dos motivos. Uno técnico: los navegadores cortan la locución
 * a mitad cuando se les manda un texto largo de una vez. Y otro de oído: entre
 * dos frases hay una pausa natural, y al final de cada párrafo una más larga.
 * Leído de un tirón suena a máquina justamente por no respirar nunca.
 */
function recogerTexto(objetivo: string, titulo: string): Trozo[] {
  const raiz = document.getElementById(objetivo);
  if (!raiz) return [];

  const trozos: Trozo[] = [];
  const añadir = (texto: string, elemento: HTMLElement | null, ultimaDelBloque: boolean) => {
    trozos.push({ texto, elemento, pausa: ultimaDelBloque ? 320 : 0 });
  };

  // El titular primero, con una pausa larga antes del cuerpo.
  if (titulo.trim()) añadir(titulo.trim(), null, true);

  for (const nodo of Array.from(raiz.querySelectorAll<HTMLElement>(LEIBLES))) {
    /*
      Fuera la publicidad y todo lo marcado como decorativo: los anuncios
      llevan la palabra «Publicidad» encima, y leerla en mitad de la noticia
      es lo primero que haría abandonar a quien escucha.
    */
    if (nodo.closest('[aria-hidden="true"], [data-ad-formato], figure')) continue;

    const texto = nodo.textContent?.replace(/\s+/g, ' ').trim();
    if (!texto) continue;

    const frases = frasear(texto);
    frases.forEach((frase, i) => añadir(frase, nodo, i === frases.length - 1));
  }

  return trozos;
}

/** Parte un párrafo en frases, juntando las demasiado cortas. */
function frasear(parrafo: string): string[] {
  const crudas = parrafo.match(/[^.!?…]+[.!?…]*/g) ?? [parrafo];
  const frases: string[] = [];

  for (const cruda of crudas) {
    const frase = cruda.trim();
    if (!frase) continue;

    const anterior = frases[frases.length - 1];
    /*
      Una frase de tres palabras suelta deja un silencio raro, y abreviaturas
      como «Sr.» o «etc.» parten donde no toca. Juntándolas con la anterior
      mientras quepan, la locución fluye.
    */
    if (anterior && (frase.length < 35 || anterior.length < 35) && anterior.length + frase.length < 240) {
      frases[frases.length - 1] = `${anterior} ${frase}`;
    } else {
      frases.push(frase);
    }
  }

  return frases.length > 0 ? frases : [parrafo];
}
