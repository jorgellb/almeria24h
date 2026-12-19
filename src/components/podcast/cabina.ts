import {
  cartuchosDelDia,
  fechaDeEmisionLarga,
  leerAncla,
  nombreDelCartucho,
  rotuloDelReloj,
  type Dia,
  type ProgramaDelDia,
  type TipoPrograma,
} from '../../lib/podcast/calendario';
import { CLAVE_RELEVO, crearRelevo } from '../../lib/podcast/relevo';
import { crearMedidor } from '../../lib/radio/medidor';
import { reloj } from '../../lib/radio/reloj';
import { caerNivel, fraccionDeNivel, ledsDeNivel } from '../../lib/radio/vumetro';
import { alCambiarLaRadio, radioSuena, setRadioState } from '../../lib/radioStore';

/**
 * La cabina del archivo sonoro (Cabina.astro y Botonera.astro).
 *
 * - El dial enseña un mes; las teclas ponen un día en la cabina. Ninguna de
 *   las dos cosas hace sonar nada ni cambia lo que suena.
 * - Pulsar un día no suena: cada día tiene dos programas y no hay forma de
 *   saber cuál quiere el oyente; además, cada audio pedido cuenta como
 *   escucha, y quien solo curiosea por el calendario las inflaría. Suena el
 *   cartucho que se pulse.
 * - El audio se pide siempre por `/podcast-download/…`, que es lo que cuenta la
 *   escucha; la dirección la pinta el servidor en cada enlace.
 * - Un `<audio>` nuevo por programa: así cada uno se puede pedir con permiso
 *   (vúmetros) o, si el permiso falla, sin él, sin quedar mudo.
 * - El directo de la barra y la cabina nunca suenan a la vez.
 * - Los títulos vienen del gestor: siempre como texto, nunca como HTML.
 */

interface Cargado {
  id: number;
  titulo: string;
  href: string;
  tipo: TipoPrograma;
  duracionS: number | null;
}

const NOMBRE_PROGRAMA: Record<TipoPrograma, string> = {
  informativo: 'Informativo',
  agenda: 'Agenda cultural',
  otro: 'Radio Actualidad',
};

/** Un clic que el navegador debe atender solo (nueva pestaña, ventana…). */
const conModificador = (ev: MouseEvent) => ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey;

function iniciar(cabina: HTMLElement): (() => void) | undefined {
  if (cabina.dataset.listo === '1') return;
  cabina.dataset.listo = '1';

  const uno = <T extends Element>(selector: string) => cabina.querySelector<T>(selector);
  const todos = <T extends Element>(selector: string) => [...cabina.querySelectorAll<T>(selector)];

  const pantalla = uno<HTMLElement>('[data-reloj-fecha]');
  const aviso = uno<HTMLElement>('[data-aviso]');
  const caja = uno<HTMLElement>('[data-cartuchos]');
  const huecos = todos<HTMLAnchorElement>('[data-cartucho]');
  const avance = uno<HTMLInputElement>('[data-avance]');
  const teclaCinta = uno<HTMLButtonElement>('[data-cinta-boton]');
  const ahora = uno<HTMLElement>('[data-ahora]');
  const total = uno<HTMLElement>('[data-total]');
  const suena = uno<HTMLElement>('[data-suena]');
  const abrir = uno<HTMLAnchorElement>('[data-abrir-ficha]');
  const dial = uno<HTMLElement>('[data-dial]');
  const rollo = uno<HTMLElement>('[data-dial-rollo]');
  const aguja = uno<HTMLElement>('[data-aguja]');
  const plantilla = uno<HTMLAudioElement>('audio[data-audio-cabina]');
  const botoneras = todos<HTMLElement>('[data-botonera]');
  /* Los meses del dial: todos se marcan y llevan la aguja; solo los que tuvieron emisión son enlaces. */
  const marcas = todos<HTMLElement>('[data-mes-dial]');
  const meses = todos<HTMLAnchorElement>('a[data-mes-dial]');
  /** El mes con emisión más cercano antes (-1) o después (1) de uno: las flechas saltan los vacíos. */
  const vecino = (clave: string, sentido: -1 | 1) =>
    sentido < 0 ? meses.findLast((m) => m.dataset.mesDial! < clave) : meses.find((m) => m.dataset.mesDial! > clave);
  const leds = [0, 1].map((canal) => todos<HTMLElement>(`[data-vu="${canal}"] [data-led]`));
  if (!caja || !plantilla || !pantalla) return;
  const molde: HTMLAudioElement = plantilla;

  const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
  const comportamiento = (): ScrollBehavior => (sinMovimiento.matches ? 'auto' : 'smooth');
  cabina.setAttribute('data-viva', '');

  /*
    Sin JavaScript, teclas y cartuchos son enlaces a la ficha del programa. Con
    la cabina viva, pulsar una tecla pone el día y pulsar un cartucho suena:
    se anuncian como botones (el día puesto, como tecla pulsada). Con Ctrl o
    la rueda siguen abriendo la ficha, porque el enlace sigue ahí.
  */
  for (const tecla of todos<HTMLElement>('a[data-tecla]')) {
    tecla.setAttribute('role', 'button');
    tecla.setAttribute('aria-pressed', String(tecla.hasAttribute('data-puesta')));
    tecla.removeAttribute('aria-current');
  }
  for (const hueco of huecos) hueco.setAttribute('role', 'button');
  // El dial se mueve con las flechas: se dice a quien llega con el teclado.
  uno<HTMLElement>('#dial-flechas')?.removeAttribute('hidden');
  for (const mes of meses) mes.setAttribute('aria-describedby', 'dial-flechas');

  /* ---------- los programas de cada día, leídos de la lista del mes ---------- */

  const enlaces = new Map<number, HTMLAnchorElement>();
  function programasDe(dia: Dia): ProgramaDelDia[] {
    return todos<HTMLAnchorElement>(`a[data-programa][data-dia="${dia}"]`).map((a) => {
      const id = Number(a.dataset.id);
      enlaces.set(id, a);
      return {
        id,
        slug: a.pathname.split('/').findLast(Boolean) ?? '',
        titulo: a.dataset.titulo ?? '',
        tipo: (a.dataset.tipo as TipoPrograma) ?? 'otro',
        duracionS: Number(a.dataset.duracion) || null,
        publicadoEn: null, // ya vienen en el orden de la cabina
        dia,
      };
    });
  }

  /* ---------- el dial ---------- */

  let mesPuesto = cabina.dataset.mesInicial ?? '';

  function moverAguja(animar: boolean) {
    const mes = marcas.find((m) => m.dataset.mesDial === mesPuesto);
    const frecuencia = mes?.parentElement;
    if (!aguja || !frecuencia || !dial) return;
    const x = frecuencia.offsetLeft + frecuencia.offsetWidth / 2 - aguja.offsetWidth / 2;
    if (!animar || sinMovimiento.matches) {
      aguja.style.transition = 'none';
      aguja.style.transform = `translateX(${x}px)`;
      void aguja.offsetWidth;
      aguja.style.transition = '';
    } else {
      aguja.style.transform = `translateX(${x}px)`;
    }
    dial.scrollTo({ left: x - dial.clientWidth / 2, behavior: animar ? comportamiento() : 'auto' });
  }

  function ponerMes(clave: string, animar = true): boolean {
    const botonera = botoneras.find((b) => b.dataset.botonera === clave);
    if (!botonera) return false;
    for (const b of botoneras) b.toggleAttribute('data-puesta', b === botonera);
    for (const m of marcas) {
      if (m.dataset.mesDial === clave) m.setAttribute('aria-current', 'true');
      else m.removeAttribute('aria-current');
    }
    // Al dial se entra por el mes puesto o, si ese mes no tuvo emisión, por el de al lado.
    const enfoque = meses.find((m) => m.dataset.mesDial === clave) ?? vecino(clave, -1) ?? vecino(clave, 1);
    for (const m of meses) m.tabIndex = m === enfoque ? 0 : -1;
    mesPuesto = clave;
    moverAguja(animar);
    return true;
  }

  /* ---------- el día puesto: reloj, teclas y cartuchos ---------- */

  function etiquetar(hueco: HTMLAnchorElement) {
    const nombre = hueco.querySelector('[data-cart-nombre]')?.textContent ?? '';
    const tiempo = hueco.querySelector('[data-cart-tiempo]')?.textContent ?? '';
    if (hueco.hasAttribute('aria-disabled')) {
      hueco.setAttribute('aria-label', `${nombre}: ese día no hubo`);
      return;
    }
    const sonando = hueco.hasAttribute('data-sonando');
    hueco.setAttribute('aria-label', `${sonando ? 'Pausar' : 'Escuchar'} ${nombre}${tiempo ? `, ${tiempo}` : ''}`);
  }

  function pintarCartuchos(dia: Dia): number {
    const programas = programasDe(dia);
    const cartuchos = cartuchosDelDia(programas);
    huecos.forEach((hueco, i) => {
      const c = cartuchos[i];
      hueco.hidden = !c;
      if (!c) return;
      const nombre = hueco.querySelector<HTMLElement>('[data-cart-nombre]');
      const tiempo = hueco.querySelector<HTMLElement>('[data-cart-tiempo]');
      if (nombre) nombre.textContent = nombreDelCartucho(c, cartuchos);
      hueco.dataset.tipo = c.tipo;
      if ('vacio' in c) {
        hueco.removeAttribute('href');
        hueco.setAttribute('aria-disabled', 'true');
        for (const clave of ['id', 'audio', 'titulo', 'duracion']) delete hueco.dataset[clave];
        if (tiempo) tiempo.textContent = 'ese día no hubo';
      } else {
        const enlace = enlaces.get(c.id);
        hueco.href = enlace?.href ?? `/podcast/${c.slug}`;
        hueco.removeAttribute('aria-disabled');
        hueco.dataset.id = String(c.id);
        hueco.dataset.audio = enlace?.dataset.audio ?? '';
        hueco.dataset.titulo = c.titulo;
        hueco.dataset.duracion = c.duracionS ? String(c.duracionS) : '';
        if (tiempo) tiempo.textContent = c.duracionS ? reloj(c.duracionS) : '';
      }
    });
    marcarSonando();
    return programas.length;
  }

  function invitar() {
    if (!caja) return;
    caja.removeAttribute('data-invita');
    void caja.offsetWidth;
    caja.setAttribute('data-invita', '');
    window.setTimeout(() => caja.removeAttribute('data-invita'), 1000);
  }

  function ponerDia(dia: Dia, { animar = true, desplazar = true } = {}): boolean {
    const tecla = uno<HTMLAnchorElement>(`a[data-tecla="${dia}"]`);
    if (!tecla) return false;
    ponerMes(dia.slice(0, 7), animar);
    for (const t of todos<HTMLElement>('[data-tecla][data-puesta]')) {
      t.removeAttribute('data-puesta');
      t.setAttribute('aria-pressed', 'false');
    }
    tecla.setAttribute('data-puesta', '');
    tecla.setAttribute('aria-pressed', 'true');
    pantalla!.textContent = rotuloDelReloj(dia);
    const n = pintarCartuchos(dia);
    if (!cargado && abrir) {
      const primero = huecos.find((h) => !h.hidden && h.dataset.id);
      if (primero) abrir.href = primero.href;
    }
    if (animar) {
      if (aviso) aviso.textContent = `${fechaDeEmisionLarga(dia)}: ${n === 1 ? 'un programa' : `${n} programas`}`;
      invitar();
    }
    // En el móvil la botonera queda debajo: se sube a los cartuchos para que se vean.
    if (desplazar && caja!.getBoundingClientRect().top < 0) {
      caja!.scrollIntoView({ block: 'start', behavior: comportamiento() });
    }
    return true;
  }

  /* ---------- la dirección: #2026-12-16, #2026-12 y las antiguas ---------- */

  /*
    El ancla que la cabina ya enseña. El ClientRouter, al llegar a /podcast#día (las
    migas de la ficha), repite la navegación al ancla: un navegador que dispare ahí
    `hashchange` haría poner el día otra vez, con aviso y destello. Esa se ignora.
  */
  let anclaPuesta = '';
  const anotar = (ancla: string) => {
    history.replaceState(history.state, '', `#${ancla}`);
    anclaPuesta = location.hash;
  };

  /** Un mes que llega por la dirección se pone con su último día de emisión: un enlace a
      «noviembre» enseña noviembre en el reloj y en los cartuchos, no el día de antes. */
  function ponerMesConSuDia(clave: string, animar: boolean): boolean {
    const ultimo = todos<HTMLAnchorElement>(`.botonera[data-botonera="${clave}"] a[data-tecla]`).at(-1);
    if (ultimo && ponerDia(ultimo.dataset.tecla!, { animar, desplazar: false })) return true;
    return ponerMes(clave, animar);
  }

  function irAlAncla(hash: string, animar: boolean): boolean {
    const ancla = leerAncla(hash);
    if (!ancla) return false;
    if ('anio' in ancla) {
      const primero = meses.find((m) => m.dataset.mesDial?.startsWith(`${ancla.anio}-`));
      return primero ? ponerMesConSuDia(primero.dataset.mesDial!, animar) : false;
    }
    if (ancla.dia && ponerDia(ancla.dia, { animar, desplazar: false })) return true;
    return ponerMesConSuDia(ancla.mes, animar);
  }

  /* ---------- lo que suena ---------- */

  const medidor = crearMedidor(() => arrancarLeds());
  let audio: HTMLAudioElement | null = null;
  let cargado: Cargado | null = null;
  let oyentes: AbortController | null = null;
  let quiereSonar = false;
  let arrastrando = false;

  function marcarSonando() {
    const suenaAlgo = !!cargado && !!audio && !audio.paused;
    for (const hueco of huecos) {
      hueco.toggleAttribute('data-sonando', suenaAlgo && Number(hueco.dataset.id) === cargado!.id);
      etiquetar(hueco);
    }
    if (teclaCinta) {
      teclaCinta.disabled = !cargado || !audio || !!audio.error;
      teclaCinta.setAttribute('aria-label', cargado ? `${suenaAlgo ? 'Pausar' : 'Escuchar'} ${cargado.titulo}` : 'Escuchar');
    }
  }

  const duracion = () =>
    audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (cargado?.duracionS ?? NaN);

  function pintarAvance(t: number) {
    const d = duracion();
    const parte = Number.isFinite(d) && d > 0 ? Math.min(1, Math.max(0, t / d)) : 0;
    if (avance && !arrastrando) {
      avance.value = String(Math.round(parte * 1000));
      avance.style.setProperty('--avance', `${parte * 100}%`);
      avance.setAttribute('aria-valuetext', `${reloj(t)} de ${Number.isFinite(d) ? reloj(d) : '—'}`);
    }
    if (ahora) ahora.textContent = reloj(t);
    if (total) total.textContent = Number.isFinite(d) ? reloj(d) : '--:--';
  }

  function pintar() {
    if (!audio) return;
    pintarAvance(audio.currentTime);
    if ('mediaSession' in navigator && Number.isFinite(audio.duration)) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          position: Math.min(audio.currentTime, audio.duration),
          playbackRate: audio.playbackRate,
        });
      } catch {
        /* algún navegador no lo admite a medias */
      }
    }
  }

  function parar() {
    cabina.dataset.estado = 'parado';
    marcarSonando();
  }

  function escuchar(a: HTMLAudioElement, signal: AbortSignal) {
    const en = (tipo: string, fn: () => void) => a.addEventListener(tipo, fn, { signal });
    en('play', () => {
      cabina.dataset.estado = 'sonando';
      // La radio en directo se calla: no suenan dos cosas a la vez.
      if (radioSuena()) setRadioState({ isPlaying: false });
      tomarMandos();
      marcarSonando();
      arrancarLeds();
    });
    en('pause', parar);
    en('ended', parar);
    // Ya suena: el permiso estaba y se puede medir el nivel.
    en('playing', () => medidor.enganchar(a));
    for (const tipo of ['timeupdate', 'seeked', 'durationchange', 'loadedmetadata']) en(tipo, pintar);
    en('error', () => {
      // Sin permiso CORS se pide una vez sin él: suena igual, sin medir.
      if (a.crossOrigin && a.dataset.sinPermiso !== '1' && !medidor.enganchado(a)) {
        a.dataset.sinPermiso = '1';
        const t = a.currentTime;
        a.removeAttribute('crossorigin');
        a.load();
        a.currentTime = t;
        if (quiereSonar) a.play().catch(() => undefined);
        return;
      }
      // Tampoco así: se dice, en vez de dejar el piloto encendido y en silencio.
      quiereSonar = false;
      parar();
      if (suena) suena.textContent = 'No se ha podido cargar el programa';
      if (aviso) aviso.textContent = `No se ha podido cargar «${cargado?.titulo ?? 'el programa'}». Prueba otra vez dentro de un rato.`;
      if (avance) avance.disabled = true;
    });
  }

  /** Pausa y suelta un audio que se deja: si no, puede seguir bajando un MP3 de cien megas. */
  function soltarAudio(a: HTMLAudioElement) {
    a.pause();
    a.removeAttribute('src');
    a.load();
  }

  function cargar(hueco: HTMLAnchorElement) {
    oyentes?.abort();
    const nuevo = molde.cloneNode(false) as HTMLAudioElement;
    nuevo.crossOrigin = 'anonymous';
    nuevo.preload = 'auto';
    (audio ?? molde).replaceWith(nuevo);
    if (audio) soltarAudio(audio);
    medidor.soltar();
    oyentes = new AbortController();
    escuchar(nuevo, oyentes.signal);
    nuevo.src = hueco.dataset.audio ?? '';
    audio = nuevo;
    cargado = {
      id: Number(hueco.dataset.id),
      titulo: hueco.dataset.titulo ?? '',
      href: hueco.href,
      tipo: (hueco.dataset.tipo as TipoPrograma) ?? 'otro',
      duracionS: Number(hueco.dataset.duracion) || null,
    };
    cabina.dataset.tipo = cargado.tipo;
    if (suena) suena.textContent = cargado.titulo;
    if (abrir) abrir.href = cargado.href;
    if (avance) avance.disabled = false;
    pintarAvance(0);
    marcarSonando();
  }

  function alternar() {
    if (!audio) return;
    if (audio.paused) sonar();
    else {
      quiereSonar = false;
      audio.pause();
    }
  }

  function sonar() {
    if (!audio) return;
    quiereSonar = true;
    medidor.preparar(audio);
    audio.play().catch(() => undefined);
  }

  /* ---------- los vúmetros de luces ---------- */

  let nivel = [0, 0];
  let bucle = 0;
  let antes = 0;

  function pasoLeds(instante: number) {
    const dt = antes ? (instante - antes) / 1000 : 1 / 60;
    antes = instante;
    const rms = audio && !audio.paused ? medidor.niveles() : [0, 0];
    nivel = nivel.map((n, i) => caerNivel(n, fraccionDeNivel(rms[i] ?? 0), dt));
    leds.forEach((fila, i) => {
      const encendidos = ledsDeNivel(nivel[i] ?? 0);
      fila.forEach((led, j) => led.classList.toggle('on', j < encendidos));
    });
    // Se para cuando no queda nada que pintar: en pausa, o sonando sin poder medirse.
    if ((!audio || audio.paused || !medidor.midiendo()) && nivel.every((n) => n === 0)) {
      bucle = 0;
      antes = 0;
      return;
    }
    bucle = requestAnimationFrame(pasoLeds);
  }

  function arrancarLeds() {
    if (sinMovimiento.matches || bucle || !medidor.midiendo()) return;
    antes = 0;
    bucle = requestAnimationFrame(pasoLeds);
  }

  /* ---------- mandos ---------- */

  const fuera = new AbortController();
  const { signal } = fuera;

  cabina.addEventListener(
    'click',
    (ev) => {
      if (conModificador(ev)) return;
      const objetivo = ev.target as Element;

      const tecla = objetivo.closest<HTMLAnchorElement>('a[data-tecla]');
      if (tecla) {
        ev.preventDefault();
        if (ponerDia(tecla.dataset.tecla!)) anotar(tecla.dataset.tecla!);
        return;
      }

      const mes = objetivo.closest<HTMLAnchorElement>('a[data-mes-dial]');
      if (mes) {
        ev.preventDefault();
        if (ponerMes(mes.dataset.mesDial!)) anotar(mes.dataset.mesDial!);
        return;
      }

      const hueco = objetivo.closest<HTMLAnchorElement>('[data-cartucho]');
      if (hueco) {
        ev.preventDefault();
        if (hueco.hasAttribute('aria-disabled') || !hueco.dataset.audio) return;
        if (cargado && audio && !audio.error && Number(hueco.dataset.id) === cargado.id) {
          alternar();
          return;
        }
        cargar(hueco);
        sonar();
        return;
      }

      if (objetivo.closest('[data-cinta-boton]')) {
        if (cargado && audio && !audio.error) alternar();
        return;
      }

      // «Abrir la ficha»: la ficha sigue por el mismo segundo (relevo.ts).
      if (objetivo.closest('[data-abrir-ficha]') && cargado && audio) {
        try {
          sessionStorage.setItem(CLAVE_RELEVO, crearRelevo(cargado.id, audio.currentTime, !audio.paused, Date.now()));
        } catch {
          /* sin sessionStorage: la ficha empieza desde el principio */
        }
      }
    },
    { signal }
  );

  // Un enlace con papel de botón responde también a la barra espaciadora, como un botón.
  cabina.addEventListener(
    'keydown',
    (ev) => {
      const boton = (ev.target as Element).closest<HTMLAnchorElement>('a[role="button"]');
      if (ev.key === ' ' && boton && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
        ev.preventDefault();
        boton.click();
      }
    },
    { signal }
  );

  // El dial con el teclado: las flechas cambian de mes, saltando los vacíos.
  dial?.addEventListener(
    'keydown',
    (ev) => {
      const destinos: Record<string, HTMLAnchorElement | undefined> = {
        ArrowLeft: vecino(mesPuesto, -1),
        ArrowRight: vecino(mesPuesto, 1),
        Home: meses[0],
        End: meses.at(-1),
      };
      if (!(ev.key in destinos)) return;
      ev.preventDefault();
      const mes = destinos[ev.key];
      if (mes && ponerMes(mes.dataset.mesDial!)) {
        anotar(mes.dataset.mesDial!);
        mes.focus();
      }
    },
    { signal }
  );

  avance?.addEventListener(
    'input',
    () => {
      arrastrando = true;
      const parte = Number(avance.value) / 1000;
      avance.style.setProperty('--avance', `${parte * 100}%`);
      const d = duracion();
      if (ahora && Number.isFinite(d)) ahora.textContent = reloj(parte * d);
    },
    { signal }
  );
  /* Se salta al soltar: saltar en cada movimiento obliga a pedir el trozo una y otra vez. */
  const soltar = () => {
    if (!arrastrando || !avance) return;
    arrastrando = false;
    const d = duracion();
    if (audio && Number.isFinite(d)) audio.currentTime = (Number(avance.value) / 1000) * d;
    pintar();
  };
  avance?.addEventListener('change', soltar, { signal });
  avance?.addEventListener('pointerup', soltar, { signal });

  window.addEventListener(
    'hashchange',
    () => {
      if (location.hash === anclaPuesta) return;
      anclaPuesta = location.hash;
      irAlAncla(location.hash, true);
    },
    { signal }
  );

  /*
    Los mandos de los auriculares, el teclado y la pantalla de bloqueo: se piden
    al sonar y se sueltan al irse o al poner el directo, que no registra los suyos
    y depende de lo que haga el navegador por defecto.
  */
  const ACCIONES: MediaSessionAction[] = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto'];
  function tomarMandos() {
    if (!('mediaSession' in navigator) || !cargado) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: cargado.titulo,
      artist: 'Radio Actualidad · 105.6 FM',
      album: NOMBRE_PROGRAMA[cargado.tipo],
    });
    const manejadores: Record<string, MediaSessionActionHandler> = {
      play: () => sonar(),
      pause: () => audio?.pause(),
      seekbackward: () => audio && (audio.currentTime = Math.max(0, audio.currentTime - 15)),
      seekforward: () => audio && (audio.currentTime = audio.currentTime + 15),
      seekto: (d) => {
        if (audio && typeof d.seekTime === 'number') audio.currentTime = d.seekTime;
      },
    };
    for (const accion of ACCIONES) {
      try {
        navigator.mediaSession.setActionHandler(accion, manejadores[accion]);
      } catch {
        /* acción no admitida en este navegador */
      }
    }
  }
  function soltarMandos() {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = null;
    for (const accion of ACCIONES) {
      try {
        navigator.mediaSession.setActionHandler(accion, null);
      } catch {
        /* acción no admitida en este navegador */
      }
    }
  }

  // Si el oyente pone la radio en directo, el programa se pausa y los mandos vuelven al directo.
  const soltarRadio = alCambiarLaRadio(() => {
    if (!radioSuena()) return;
    soltarMandos();
    if (audio && !audio.paused) {
      quiereSonar = false;
      audio.pause();
    }
  });

  // Si cambia el ancho (giro del móvil, letras que llegan tarde), la aguja se recoloca.
  const vigia = new ResizeObserver(() => moverAguja(false));
  if (rollo) vigia.observe(rollo);

  /* ---------- al llegar ---------- */

  const diaInicial = cabina.dataset.diaInicial;
  if (diaInicial) ponerDia(diaInicial, { animar: false, desplazar: false });
  irAlAncla(location.hash, false);
  anclaPuesta = location.hash;
  if (!marcas.some((m) => m.getAttribute('aria-current'))) ponerMes(mesPuesto, false);

  return () => {
    fuera.abort();
    oyentes?.abort();
    if (audio) soltarAudio(audio);
    soltarRadio();
    soltarMandos();
    vigia.disconnect();
    if (bucle) cancelAnimationFrame(bucle);
    medidor.cerrar();
  };
}

let limpiar: Array<() => void> = [];

function repasar() {
  for (const cabina of document.querySelectorAll<HTMLElement>('[data-cabina]')) {
    const fin = iniciar(cabina);
    if (fin) limpiar.push(fin);
  }
}

/* `astro:page-load` salta en la primera carga y tras cada navegación sin recarga. */
document.addEventListener('astro:page-load', repasar);
document.addEventListener('astro:before-swap', () => {
  for (const fin of limpiar) fin();
  limpiar = [];
});
if (document.readyState !== 'loading') repasar();
