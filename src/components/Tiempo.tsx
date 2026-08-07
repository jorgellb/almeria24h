import React, { useEffect, useState } from 'react';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudSnow, Sun } from 'lucide-react';

/**
 * Predicción de AEMET en la cabecera.
 *
 * Se pide desde el navegador y no en el servidor porque la portada es estática:
 * incrustarla en el HTML la congelaría en el momento del build y acabaría
 * enseñando la temperatura de ayer. El endpoint ya cachea media hora, así que
 * la mayoría de visitas la sirve el CDN sin tocar AEMET.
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
      className={`inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 ${className}`}
      title={tiempo.cielo ? `${tiempo.cielo} en ${tiempo.municipio}` : tiempo.municipio}
    >
      <Icono className="w-3.5 h-3.5 shrink-0 text-brand-600 dark:text-brand-500" aria-hidden="true" />
      <span className="font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
        {tiempo.maxima !== null && `${tiempo.maxima}°`}
        {tiempo.minima !== null && (
          <span className="font-normal text-zinc-400 dark:text-zinc-500"> / {tiempo.minima}°</span>
        )}
      </span>
      <span className="truncate max-w-[11rem]">{tiempo.municipio}</span>
      <span className="sr-only">
        {tiempo.cielo ? `. Cielo: ${tiempo.cielo}.` : ''} Datos de AEMET.
      </span>
    </span>
  );
};
