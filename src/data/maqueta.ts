/**
 * La maqueta de la radio de la portada. Lo escribe scripts/dibujar-maqueta.mjs: no se
 * toca a mano. La versión de cada imagen cambia con la imagen, para que nadie se quede
 * con la de antes en la caché.
 */
export const MAQUETA = {
  imagen: '/mapas/levante-maqueta.webp?v=eda12165',
  /** Dónde hay tierra (para teñirla al pasar la onda): sólo transparencia, a media escena. */
  mascara: '/mapas/levante-maqueta-tierra.webp?v=b99a06b2',
  /** La altura del suelo en el emisor, en unidades del mapa (ya exagerada). */
  zEmisor: 1.660,
};
