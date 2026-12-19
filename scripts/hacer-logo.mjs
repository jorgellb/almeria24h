// Saca las versiones WebP del logotipo a partir del JPG original.
// Uso: node scripts/hacer-logo.mjs   (vuelve a escribir public/img/logo/*.webp)
//
// El JPG lleva fondo blanco a propósito: los modos de fusión de global.css
// (multiply en claro, screen en oscuro) lo hacen desaparecer. Por eso no se
// pasa a transparente: el WebP conserva el mismo blanco.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const ORIGEN = new URL('../public/img/Actualidad-Almanzora_Logo2.jpg', import.meta.url).pathname;
const CARPETA = new URL('../public/img/logo/', import.meta.url).pathname;
mkdirSync(CARPETA, { recursive: true });
for (const ancho of [480, 960, 1440]) {
  const destino = `${CARPETA}actualidad-almanzora-${ancho}.webp`;
  const { size } = await sharp(ORIGEN).resize({ width: ancho }).webp({ quality: 86, effort: 6 }).toFile(destino);
  console.log(`${ancho} px → ${Math.round(size / 1024)} KB`);
}
