import React from 'react';
import { X, Radio, Phone, Volume2, ExternalLink, Antenna } from 'lucide-react';
import { RADIO_STATION_INFO } from '../data/newsData';
import { DIRECT_STREAM_URL } from '../lib/radioStream';

interface RadioStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

const WHATSAPP_LINK =
  'https://wa.me/34600242424?text=Hola%20Radio%20Almer%C3%ADa%2024h%2C%20quiero%20enviar%20un%20mensaje%20en%20directo';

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
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Información de la emisora"
    >
      <div
        className="bg-zinc-900 text-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-zinc-800"
        onClick={(event) => event.stopPropagation()}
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
              <h2 className="text-2xl font-black tracking-tight">Radio Almería 24h</h2>
            </div>
          </div>
          <button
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

          <a
            href={WHATSAPP_LINK}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 bg-emerald-950/60 border border-emerald-800/70 hover:bg-emerald-900/70 p-4 rounded-xl transition-colors"
          >
            <div className="p-2.5 bg-emerald-600 rounded-lg shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                WhatsApp de oyentes
              </span>
              <p className="font-extrabold text-base">{RADIO_STATION_INFO.whatsappNumber}</p>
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
