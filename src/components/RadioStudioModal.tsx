import React, { useEffect, useRef } from 'react';
import { X, Radio, Mail, Volume2, ExternalLink, Antenna } from 'lucide-react';
import { CONTACT_PATH, RADIO_STATION_INFO } from '../data/newsData';
import { useFocoAtrapado, useFocoDeVentana } from '../lib/focoModal';
import { DIRECT_STREAM_URL } from '../lib/radioStream';

interface RadioStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

/**
 * Ficha de la emisora. Se retiró la parrilla de programación diaria: los
 * horarios y presentadores eran de relleno y no se corresponden con ninguna
 * programación real, así que publicarlos engañaba al oyente.
 */
export const RadioStudioModal: React.FC<RadioStudioModalProps> = ({
  isOpen,
  onClose,
  isPlaying,
  onTogglePlay
}) => {
  const ventana = useRef<HTMLDivElement | null>(null);
  const botonCerrar = useRef<HTMLButtonElement | null>(null);

  /* Esc cierra, como en el buscador. Va antes del return de ventana cerrada:
     un enganche de React no puede quedar detrás de un `return`. */
  useEffect(() => {
    if (!isOpen) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [isOpen, onClose]);

  /*
    Al cambiar de página, la ficha se cierra. Vive en la isla de la radio, que
    no se desmonta al navegar (transition:persist), y su estado está en el
    almacén de la radio: abierta, se quedaba encima de la página nueva.
  */
  useEffect(() => {
    if (!isOpen) return;
    document.addEventListener('astro:before-preparation', onClose);
    return () => document.removeEventListener('astro:before-preparation', onClose);
  }, [isOpen, onClose]);

  // Al abrir, el foco entra por la X; dentro da la vuelta; al cerrar, vuelve al botón que la abrió.
  useFocoDeVentana(isOpen, botonCerrar);
  useFocoAtrapado(ventana, isOpen);

  if (!isOpen) return null;

  return (
    <div
      ref={ventana}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Información de la emisora"
    >
      {/* El velo: pulsar fuera cierra. Es un botón para que lo sea también
          para quien no usa ratón, pero fuera del orden de tabulación: para eso
          está la X de la ficha y la tecla Esc. */}
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-black/80 backdrop-blur-sm"
        onClick={onClose}
        aria-label="Cerrar la ficha de la emisora"
        tabIndex={-1}
      />
      <div
        className="relative bg-zinc-900 text-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-zinc-800"
      >
        <div className="p-6 border-b border-zinc-800 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-brand-600 rounded-xl">
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-bold text-brand-500 tracking-widest uppercase">
                En directo
              </span>
              <h2 className="text-2xl font-black tracking-tight">Radio Actualidad</h2>
            </div>
          </div>
          <button
            ref={botonCerrar}
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-full transition-colors shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="bg-zinc-800/60 rounded-xl p-5">
            <p className="text-base font-bold">{RADIO_STATION_INFO.currentShow}</p>
            <p className="text-sm text-zinc-400 mt-1">{RADIO_STATION_INFO.presenter}</p>

            <div className="flex items-center gap-4 mt-3 text-sm text-zinc-400">
              <span className="flex items-center gap-1.5">
                <Antenna className="w-4 h-4 text-brand-500" />
                {RADIO_STATION_INFO.frequency}
              </span>
              <span className="flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-brand-500" />
                {RADIO_STATION_INFO.bitrate}
              </span>
            </div>

            <button
              onClick={onTogglePlay}
              className={`mt-4 w-full px-5 py-3 rounded-xl font-extrabold text-sm uppercase tracking-wide transition-colors ${
                isPlaying
                  ? 'bg-white text-zinc-900 hover:bg-zinc-200'
                  : 'bg-brand-600 text-white hover:bg-brand-700'
              }`}
            >
              {isPlaying ? 'Pausar emisión' : 'Escuchar ahora'}
            </button>
          </div>

          {/* Lleva a otra página: la ficha se cierra ya, sin esperar a que llegue. */}
          <a
            href={CONTACT_PATH}
            onClick={onClose}
            className="flex items-center gap-3 bg-zinc-800/60 border border-zinc-700 hover:bg-zinc-800 p-4 rounded-xl transition-colors"
          >
            <div className="p-2.5 bg-brand-600 rounded-lg shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                ¿Tienes una noticia?
              </span>
              <p className="font-extrabold text-base">Contactar con la redacción</p>
            </div>
          </a>

          {/* Salida de rescate si el navegador bloquea el audio incrustado. */}
          <a
            href={DIRECT_STREAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 text-sm text-zinc-400 hover:text-white transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            ¿No suena? Abrir la emisión en una pestaña nueva
          </a>
        </div>
      </div>
    </div>
  );
};
