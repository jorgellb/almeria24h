import { preguntarAlModelo } from '../asistente/openrouter';
import { describirImagen, limpiarAlt } from './altAsistido';

/**
 * El texto alternativo sugerido de una foto, para el panel propio y para el
 * gestor de WordPress. NO GUARDA NADA: devuelve la frase y la decide quien está
 * delante.
 */

/* Una foto a 768 px en JPEG ronda los 100 KB; con 400 KB cabe de sobra y no se
   puede colar un vídeo por aquí. */
export const MAXIMO_IMAGEN = 400_000;

/**
 * La imagen solo se acepta ya reducida y en `data:`. Una URL cualquiera haría
 * del servidor un recadero que se trae lo que le pidan.
 */
export function imagenValida(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length > MAXIMO_IMAGEN) return null;
  return /^data:image\/(jpeg|png|webp);base64,/.test(valor) ? valor : null;
}

export class SinDescripcionError extends Error {
  constructor() {
    super('El modelo no devolvió una descripción.');
  }
}

/** Lanza `SinClaveError` sin OpenRouter, y `SinDescripcionError` si el modelo no devuelve una frase. */
export async function describirFoto(imagen: string, contexto?: string): Promise<string> {
  const { sistema, usuario } = describirImagen(contexto?.trim().slice(0, 200) || undefined);
  const bruto = await preguntarAlModelo({
    sistema,
    usuario,
    imagen,
    /* Una frase no necesita más, y el tope es también un freno de gasto. */
    maximoTokens: 120,
    /* Describir lo que se ve no admite creatividad. */
    temperatura: 0,
  });
  const alt = limpiarAlt(bruto);
  if (!alt) throw new SinDescripcionError();
  return alt;
}
