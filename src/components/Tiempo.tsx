import React, { useEffect, useState } from 'react';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudSnow, Sun } from 'lucide-react';

/**
 * Predicción en la cabecera.
 *
 * Se pide desde el navegador y no en el servidor porque la portada es estática:
 * incrustarla en el HTML la congelaría en el momento del build y acabaría
 * enseñando la temperatura de ayer. El endpoint ya cachea media hora, así que
 * la mayoría de visitas la sirve el CDN sin salir a buscarla.
 *
 * Mientras carga no se reserva hueco ni se pinta un esqueleto: es un dato
 * accesorio y un placeholder daría un salto de maqueta en la cabecera.
 */

interface Tiempo {
  municipio: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: 'sol' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla';
}

const ICONOS = {
  sol: Sun,
  nubes: Cloud,
  lluvia: CloudDrizzle,
  tormenta: CloudLightning,
  nieve: CloudSnow,
  niebla: CloudFog,
} as const;

export const Tiempo: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [tiempo, setTiempo] = useState<Tiempo | null>(null);

  useEffect(() => {
    let vigente = true;

    fetch('/api/tiempo.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (vigente && d?.tiempo) setTiempo(d.tiempo);
      })
      .catch(() => {
        /* Sin tiempo la cabecera se queda con la fecha, que es lo importante. */
      });

    return () => {
      vigente = false;
    };
  }, []);

  if (!tiempo) return null;

  const Icono = ICONOS[tiempo.icono] ?? Sun;

  return (
    <span
      className={`flex items-center gap-1.5 leading-none whitespace-nowrap ${className}`}
      title={tiempo.cielo ? `${tiempo.cielo} en ${tiempo.municipio}` : tiempo.municipio}
    >
      <Icono
        className="w-4 h-4 shrink-0 text-brand-600 dark:text-brand-500"
        strokeWidth={2}
        aria-hidden="true"
      />

      {/*
        Sin las etiquetas ocultas un lector de pantalla diría «34 grados 21
        grados», sin saber cuál es cuál: en pantalla eso lo distinguen el
        tamaño y el color, que no se leen en voz alta.
      */}
      {tiempo.maxima !== null && (
        <span className="text-sm font-bold text-zinc-800 dark:text-zinc-100 tabular-nums">
          <span className="sr-only">Máxima </span>
          {tiempo.maxima}°
        </span>
      )}
      {tiempo.minima !== null && (
        <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
          <span className="sr-only">, mínima </span>
          {tiempo.minima}°
        </span>
      )}

      {/*
        El municipio en versalitas, igual que el indicativo de la radio al otro
        lado de la cabecera: las dos esquinas quedan simétricas.
      */}
      <span className="sr-only"> en </span>
      <span className="ml-0.5 text-[10px] uppercase tracking-[0.14em] font-semibold text-zinc-400 dark:text-zinc-500 truncate max-w-[10rem]">
        {tiempo.municipio}
      </span>

      <span className="sr-only">
        {tiempo.cielo ? `. Cielo: ${tiempo.cielo}.` : ''} Datos de Open-Meteo.
      </span>
    </span>
  );
};
