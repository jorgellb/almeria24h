/**
 * La comprobación anti-robots en el navegador (Cloudflare Turnstile).
 *
 * Cada envío de un formulario público lleva una ficha de un solo uso que el
 * servidor comprueba con Cloudflare (ver turnstile.ts). Aquí se saca.
 *
 * Tres decisiones:
 *   · El guion de Cloudflare se carga cuando hace falta —al abrir el asistente,
 *     al empezar a escribir en el formulario—, no en cada visita: la inmensa
 *     mayoría de los lectores no escribe nunca, y no tiene por qué cargar nada
 *     de fuera para leer una noticia.
 *   · Una ficha nueva en cada envío. Valen una sola vez, y el asistente manda
 *     varias peticiones desde la misma página.
 *   · Invisible salvo que Cloudflare dude («interaction-only»): entonces enseña
 *     su casilla en el hueco que deja cada formulario, junto a donde se escribe.
 *     Mientras espera a que se marque, `casilla` es verdadero: cada formulario lo
 *     dice con AVISO_CASILLA, o el lector se queda esperando a que acabe solo.
 *
 * La clave de aquí es pública (va en el HTML de cualquier web que use
 * Turnstile). La secreta vive en Coolify.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AccionTurnstile } from './turnstile.ts';

export const CLAVE_PUBLICA_TURNSTILE = '0x4AAAAAAG0_eVK05qoUgfAF';

const GUION = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SIN_CARGAR = 'No se ha podido cargar la comprobación de seguridad. Recarga la página e inténtalo otra vez.';
const SIN_TERMINAR = 'No se ha podido completar la comprobación de seguridad. Inténtalo otra vez.';

/** Lo que se le dice al lector mientras Cloudflare espera a que marque la casilla. */
export const AVISO_CASILLA = 'Marca la casilla para continuar';

/* Si Cloudflare pide marcar la casilla y nadie la marca, no se espera para siempre. */
const ESPERA_MAXIMA_MS = 120_000;

interface Turnstile {
  render(contenedor: HTMLElement, opciones: Record<string, unknown>): string | null | undefined;
  execute(widget: string): void;
  reset(widget: string): void;
  remove(widget: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let carga: Promise<Turnstile> | null = null;

/** Trae el guion de Cloudflare una sola vez por página. */
export function precargarTurnstile(): Promise<Turnstile> {
  if (typeof window === 'undefined') return Promise.reject(new Error(SIN_CARGAR));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  carga ??= new Promise<Turnstile>((resolver, rechazar) => {
    const guion = document.createElement('script');
    guion.src = GUION;
    guion.async = true;
    guion.addEventListener('load', () =>
      window.turnstile ? resolver(window.turnstile) : rechazar(new Error(SIN_CARGAR))
    );
    guion.addEventListener('error', () => {
      // Que el siguiente intento lo vuelva a pedir, en vez de heredar el fallo.
      carga = null;
      guion.remove();
      rechazar(new Error(SIN_CARGAR));
    });
    document.head.append(guion);
  });
  return carga;
}

/** Un widget en un hueco de la página, para un formulario. */
class Torniquete {
  private widget: string | null = null;
  private espera: { resolver: (ficha: string) => void; rechazar: (error: Error) => void; reloj: number } | null =
    null;
  /** Sube con cada petición y al cancelar: si el guion de Cloudflare llega tarde, se sabe que ya no hace falta. */
  private turno = 0;

  constructor(
    readonly hueco: HTMLElement,
    private readonly accion: AccionTurnstile,
    private readonly alPedirCasilla: (pedida: boolean) => void
  ) {}

  async ficha(): Promise<string> {
    this.turno += 1;
    const mio = this.turno;
    const api = await precargarTurnstile();
    if (mio !== this.turno) throw new Error(SIN_TERMINAR);
    return new Promise<string>((resolver, rechazar) => {
      this.fallar();
      this.espera = { resolver, rechazar, reloj: window.setTimeout(() => this.fallar(), ESPERA_MAXIMA_MS) };
      try {
        if (this.widget === null) {
          this.widget =
            api.render(this.hueco, {
              sitekey: CLAVE_PUBLICA_TURNSTILE,
              action: this.accion,
              execution: 'execute',
              appearance: 'interaction-only',
              language: 'es',
              size: 'flexible',
              callback: (ficha: string) => this.acabar(ficha),
              // Sin nadie esperando la ficha (ya se dio por perdida), no hay nada que pedir.
              'before-interactive-callback': () => this.espera && this.alPedirCasilla(true),
              'after-interactive-callback': () => this.alPedirCasilla(false),
              'error-callback': () => {
                this.fallar();
                return true; // dado por atendido: el aviso lo da el formulario
              },
              'timeout-callback': () => this.fallar(),
            }) ?? null;
          if (this.widget === null) throw new Error(SIN_CARGAR);
        } else {
          // La ficha anterior ya se gastó: se vacía el widget antes de pedir otra.
          api.reset(this.widget);
        }
        api.execute(this.widget);
      } catch {
        this.fallar(SIN_CARGAR);
      }
    });
  }

  quitar(): void {
    this.cancelar();
    if (this.widget !== null) window.turnstile?.remove(this.widget);
    this.widget = null;
  }

  private acabar(ficha: string): void {
    const espera = this.espera;
    this.espera = null;
    if (!espera) return;
    this.alPedirCasilla(false);
    window.clearTimeout(espera.reloj);
    espera.resolver(ficha);
  }

  private fallar(mensaje = SIN_TERMINAR): void {
    const espera = this.espera;
    this.espera = null;
    if (!espera) return;
    this.alPedirCasilla(false);
    window.clearTimeout(espera.reloj);
    espera.rechazar(new Error(mensaje));
  }

  /** Deja de esperar: quien pedía la ficha se ha ido. */
  cancelar(): void {
    this.turno += 1;
    if (!this.espera) return;
    this.fallar();
    // Y se quita la casilla, que ya no sirve para nada.
    if (this.widget !== null) window.turnstile?.reset(this.widget);
  }
}

/**
 * Para un componente de React: el hueco donde puede aparecer la casilla, la
 * función que devuelve una ficha nueva para el próximo envío, la que deja de
 * esperarla (el lector ha cerrado o ha vuelto atrás) y si ahora mismo se está
 * esperando a que marque la casilla.
 */
export function useTurnstile(accion: AccionTurnstile) {
  const hueco = useRef<HTMLDivElement | null>(null);
  const torniquete = useRef<Torniquete | null>(null);
  const [casilla, setCasilla] = useState(false);

  useEffect(
    () => () => {
      torniquete.current?.quitar();
      torniquete.current = null;
    },
    []
  );

  const ficha = useCallback(async (): Promise<string> => {
    const actual = hueco.current;
    if (!actual) throw new Error(SIN_CARGAR);
    // El hueco cambia si el panel se cerró y se volvió a abrir: el widget viejo se va con él.
    if (torniquete.current?.hueco !== actual) {
      torniquete.current?.quitar();
      torniquete.current = new Torniquete(actual, accion, setCasilla);
    }
    return torniquete.current.ficha();
  }, [accion]);

  const cancelar = useCallback(() => torniquete.current?.cancelar(), []);

  return { hueco, ficha, cancelar, casilla };
}
