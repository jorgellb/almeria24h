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

/*
  La tarjeta para compartir (public/img/compartir.jpg): 1.200×630, la
  proporción de las vistas previas de WhatsApp, Facebook y X. El logo, que es
  muy apaisado, entero y centrado sobre el mismo blanco de su fondo, y una
  franja con el azul de la casa abajo.
*/
const ANCHO = 1200;
const ALTO = 630;
const FRANJA = 18;
const logo = await sharp(ORIGEN).resize({ width: 1040 }).toBuffer({ resolveWithObject: true });
const franja = await sharp({ create: { width: ANCHO, height: FRANJA, channels: 3, background: '#005ac0' } }).png().toBuffer();
const tarjeta = new URL('../public/img/compartir.jpg', import.meta.url).pathname;
const { size } = await sharp({ create: { width: ANCHO, height: ALTO, channels: 3, background: '#ffffff' } })
  .composite([
    { input: logo.data, left: Math.round((ANCHO - logo.info.width) / 2), top: Math.round((ALTO - FRANJA - logo.info.height) / 2) },
    { input: franja, left: 0, top: ALTO - FRANJA },
  ])
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile(tarjeta);
console.log(`compartir.jpg ${ANCHO}×${ALTO} → ${Math.round(size / 1024)} KB`);
