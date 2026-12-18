import { createHash } from 'node:crypto';
import { geoDe, leerAgente, leerProcedencia } from './agente';
import { isKnownSlotId } from '../../data/ads';
import { esHuecoEscaparate } from '../../data/escaparates';
import { origenDe } from '../limitador';
import type { SucesoWP } from '../wordpress/estadisticas';

/*
  Convierte lo que manda el navegador en un suceso para el gestor.

  Aquí se queda lo que identifica al lector: la IP y el User-Agent solo sirven
  para la huella sha256(ip|ua), que el gestor vuelve a cifrar con la sal del
  día. Al gestor llegan la huella, la procedencia ya resuelta y el navegador,
  el sistema y el tipo de dispositivo, nunca la cadena del navegador.
*/

const texto = (valor: unknown, largo: number): string | undefined => {
  if (typeof valor !== 'string') return undefined;
  const limpio = valor.trim();
  return limpio ? limpio.slice(0, largo) : undefined;
};

const numero = (valor: unknown): number => {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
};

/** El id de una imagen de la publicidad, como lo genera el gestor. */
const PIEZA = /^[a-z0-9]{6,20}$/;

/*
  Solo huecos que existen (los 22 de la pantalla de Publicidad y el escaparate
  de la portada, que es publicidad a medida) y cada hueco|imagen una vez. El anunciante no se
  manda: lo escribiría el navegador del lector, y el gestor lo toma de la
  campaña o de la ficha de la imagen. Una entrada con un id de imagen que no
  vale se descarta entera; `vistasEmpresa` solo tiene sentido con imagen.
*/
function anuncios(valor: unknown): Extract<SucesoWP, { t: 'anuncios' }>['a'] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  return valor.slice(0, 40).flatMap((e) => {
    if (!e || typeof e !== 'object' || typeof e.slot !== 'string') return [];
    if (!isKnownSlotId(e.slot) && !esHuecoEscaparate(e.slot)) return [];
    const pieza = e.pieza === undefined ? undefined : typeof e.pieza === 'string' && PIEZA.test(e.pieza) ? e.pieza : null;
    if (pieza === null) return [];
    const clave = `${e.slot}|${pieza ?? ''}`;
    if (vistos.has(clave)) return [];
    vistos.add(clave);
    /*
      El navegador cuenta una vista por imagen y página vista (lib/anunciosVistos.ts):
      más de una vista o de tres clics de la misma imagen en un suceso no es un lector.
      El gestor pone además el tope del día por lector (auditoría del 18-dic, hallazgo 8).
    */
    const base = {
      slot: e.slot,
      impresiones: Math.min(1, Math.max(0, numero(e.impresiones))),
      clics: Math.min(3, Math.max(0, numero(e.clics))),
    };
    return [pieza ? { ...base, pieza, vistasEmpresa: numero(e.vistasEmpresa) > 0 ? 1 : 0 } : base];
  });
}

export function prepararSuceso(datos: Record<string, unknown>, cabeceras: Headers, propioHost: string): SucesoWP | null {
  const sesion = texto(datos.s, 40);
  const ruta = texto(datos.r, 300);
  if (!sesion || !ruta) return null;

  const ua = cabeceras.get('user-agent') ?? '';
  // La huella la pone siempre el servidor con la IP y el navegador: el lector no la elige.
  const huella = createHash('sha256').update(`${origenDe(cabeceras)}|${ua}`).digest('hex');

  if (datos.t === 'salida') return { t: 'salida', sesion, ruta, segundos: numero(datos.sec), profundidad: numero(datos.p) };
  if (datos.t === 'anuncios') return { t: 'anuncios', sesion, ruta, huella, a: anuncios(datos.a) };

  const agente = leerAgente(ua);
  const utmSource = texto(datos.us, 80);
  const procedencia = leerProcedencia(typeof datos.rf === 'string' ? datos.rf : null, utmSource, propioHost);
  const geo = geoDe(cabeceras);
  const ancho = Number(datos.an);
  return {
    t: 'vista',
    sesion,
    ruta,
    huella,
    titulo: texto(datos.ti, 300),
    seccion: texto(datos.se, 60),
    referente: procedencia.referente?.slice(0, 255) ?? undefined,
    referenteTipo: procedencia.tipo,
    utmSource,
    utmMedium: texto(datos.um, 80),
    utmCampaign: texto(datos.uc, 80),
    pais: texto(geo.pais, 8),
    region: texto(geo.region, 80),
    ciudad: texto(geo.ciudad, 80),
    navegador: agente.navegador,
    sistema: agente.sistema,
    dispositivo: agente.dispositivo,
    idioma: texto(datos.la, 12),
    ancho: datos.an !== undefined && Number.isFinite(ancho) ? Math.min(9999, Math.max(0, Math.round(ancho))) : undefined,
  };
}
