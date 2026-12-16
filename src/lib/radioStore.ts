import { useSyncExternalStore } from 'react';

/**
 * Estado compartido de la radio.
 *
 * El reproductor vive en una isla propia que sobrevive a los cambios de página
 * (transition:persist), mientras que la cabecera y la portada son islas
 * distintas que también necesitan saber si está sonando. Como no comparten
 * árbol de React, el estado se guarda en este módulo: con el enrutado por
 * cliente el contexto JS no se recarga, así que persiste igual que el audio.
 */
export interface RadioState {
  isPlaying: boolean;
  isStudioOpen: boolean;
}

let state: RadioState = { isPlaying: false, isStudioOpen: false };

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setRadioState(patch: Partial<RadioState>) {
  state = { ...state, ...patch };
  emit();
}

export function toggleRadio() {
  setRadioState({ isPlaying: !state.isPlaying });
}

export function openStudio() {
  setRadioState({ isStudioOpen: true });
}

export function closeStudio() {
  setRadioState({ isStudioOpen: false });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Para lo que no es React: la ficha de un informativo calla el directo al
 * sonar y se calla cuando el oyente vuelve al directo. Nunca dos a la vez.
 */
export function radioSuena(): boolean {
  return state.isPlaying;
}

export function alCambiarLaRadio(listener: () => void): () => void {
  return subscribe(listener);
}

function getSnapshot(): RadioState {
  return state;
}

/** En el render de servidor nadie está escuchando todavía. */
const SERVER_SNAPSHOT: RadioState = { isPlaying: false, isStudioOpen: false };

export function useRadio(): RadioState {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}
