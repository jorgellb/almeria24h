import React from 'react';
import { X, Radio, Clock, Phone, Sparkles, Volume2, Users, Award, ShieldCheck, Heart } from 'lucide-react';
import { RADIO_STATION_INFO } from '../data/newsData';

interface RadioStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

export const RadioStudioModal: React.FC<RadioStudioModalProps> = ({
  isOpen,
  onClose,
  isPlaying,
  onTogglePlay
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-zinc-900 border-2 border-red-700 text-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-red-950 via-zinc-900 to-zinc-950 p-6 border-b border-zinc-800 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-600 rounded-xl text-white shadow-lg">
              <Radio className="w-7 h-7 animate-pulse" />
            </div>
            <div>
              <span className="text-xs font-mono font-bold text-red-400 tracking-wider uppercase">
                ESTUDIO DE EMISIÓN EN DIRECTO
              </span>
              <h3 className="text-2xl font-black text-white tracking-tight">
                Radio Almería 24h Noticias
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-6">
          
          {/* Live Show Hero Card */}
          <div className="bg-gradient-to-br from-red-900/60 to-zinc-900 border border-red-800/80 rounded-xl p-5 relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-600 text-white text-xs font-black rounded-full uppercase tracking-wider mb-2">
                  <span className="w-2 h-2 rounded-full bg-white animate-ping"></span> EN EL AIRE AHORA
                </span>
                <h4 className="text-xl font-bold text-white">
                  {RADIO_STATION_INFO.currentShow}
                </h4>
                <p className="text-sm text-zinc-300 mt-1">
                  Con <strong>{RADIO_STATION_INFO.presenter}</strong>
                </p>
                <div className="flex items-center gap-4 mt-3 text-xs font-mono text-zinc-400">
                  <span className="flex items-center gap-1">
                    <Volume2 className="w-4 h-4 text-red-400" /> {RADIO_STATION_INFO.bitrate}
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="w-4 h-4 text-yellow-400" /> {RADIO_STATION_INFO.frequency}
                  </span>
                </div>
              </div>

              {/* Big Play Button in Studio */}
              <button
                onClick={onTogglePlay}
                className={`px-6 py-3.5 rounded-xl font-extrabold text-sm flex items-center gap-2 shadow-xl transition-all ${
                  isPlaying
                    ? 'bg-amber-500 hover:bg-amber-600 text-zinc-950'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
              >
                <Radio className="w-5 h-5" />
                <span>{isPlaying ? 'PAUSAR EMISIÓN' : 'SINTONIZAR AHORA'}</span>
              </button>
            </div>
          </div>

          {/* Interactive Line: WhatsApp Directo & Phone */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <a
              href={`https://wa.me/34600242424?text=Hola%20Radio%20Almer%C3%ADa%2024h,%20quiero%20enviar%20un%20mensaje%20en%20directo`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 bg-emerald-950/60 border border-emerald-800/70 hover:bg-emerald-900/80 p-4 rounded-xl transition-colors group"
            >
              <div className="p-2.5 bg-emerald-600 text-white rounded-lg group-hover:scale-105 transition-transform">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">LÍNEA DE OYENTES WHATSAPP</span>
                <p className="font-extrabold text-white text-base">{RADIO_STATION_INFO.whatsappNumber}</p>
                <p className="text-[11px] text-emerald-300">Envía tus notas de voz o comentarios al programa</p>
              </div>
            </a>

            <div className="flex items-center gap-3 bg-zinc-800/80 border border-zinc-700 p-4 rounded-xl">
              <div className="p-2.5 bg-zinc-700 text-yellow-400 rounded-lg">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">FRECUENCIA DE EMISIÓN</span>
                <p className="font-extrabold text-white text-base">94.177 FM Almería</p>
                <p className="text-[11px] text-zinc-400">Cobertura total: Capital, Costa y Almanzora</p>
              </div>
            </div>
          </div>

          {/* Daily Schedule List */}
          <div>
            <h4 className="text-base font-extrabold text-white flex items-center gap-2 mb-3 border-b border-zinc-800 pb-2">
              <Clock className="w-4 h-4 text-red-500" />
              PARRILLA DE PROGRAMACIÓN DIARIA
            </h4>
            <div className="space-y-2">
              {RADIO_STATION_INFO.schedule.map((item, index) => (
                <div
                  key={index}
                  className={`flex flex-wrap items-center justify-between p-3 rounded-lg text-xs md:text-sm border transition-colors ${
                    item.title.includes('La Mañana')
                      ? 'bg-red-950/40 border-red-800/60 text-white'
                      : 'bg-zinc-800/40 border-zinc-800 text-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-red-400 bg-zinc-900 px-2 py-1 rounded border border-zinc-800">
                      {item.time}
                    </span>
                    <div>
                      <h5 className="font-bold text-white">{item.title}</h5>
                      <span className="text-xs text-zinc-400">Presenta: {item.host}</span>
                    </div>
                  </div>
                  {item.title.includes('La Mañana') && (
                    <span className="text-[10px] font-black uppercase text-amber-400 bg-amber-950 px-2 py-0.5 rounded border border-amber-800">
                      EN EMISIÓN
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Station Imprint note */}
          <div className="text-center text-xs text-zinc-500 pt-2 border-t border-zinc-800 flex items-center justify-center gap-1">
            <ShieldCheck className="w-4 h-4 text-emerald-500 inline" />
            <span>Radio Almería 24h Noticias • Emisión Oficial autorizada desde Almería, España.</span>
          </div>

        </div>

      </div>
    </div>
  );
};
