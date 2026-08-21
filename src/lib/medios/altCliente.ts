/**
 * Pide un borrador de texto alternativo para una foto.
 *
 * La foto se reduce AQUÍ antes de mandarla. Con 768 px de lado mayor se describe
 * exactamente igual de bien que con doce megapíxeles, y la diferencia es lo que
 * se paga por mirarla: mandar el original sería tirar dinero en cada una de las
 * mil que hay por describir.
 */

/** Lado mayor con el que viaja la foto. Suficiente para describir una escena. */
const LADO = 768;

export async function describirFoto(url: string, contexto?: string): Promise<string> {
  const original = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(original, { imageOrientation: 'from-image' });

  const k = Math.min(1, LADO / Math.max(bitmap.width, bitmap.height));

  /*
    Si la foto ya cabe en el tope, se manda tal cual, sin pasarla por el canvas.

    Ojo con el porqué, que es fácil de razonar al revés: lo que cobra un modelo
    de visión NO son los bytes, son las DIMENSIONES —parte la imagen en cuadros y
    cobra por cuadro—. Por eso reducir a 768 px sigue siendo lo correcto aunque
    el fichero engorde: medido, una foto de 1060 px y 76 KB sale a 768 px y 86 KB,
    y aun así cuesta menos de mirar.

    Lo que no tiene sentido es recomprimir algo que ya está por debajo del tope:
    ahí no se ahorra ningún cuadro y sólo se pierde algo de calidad, que es
    justamente lo que el modelo tiene que ver.
  */
  if (k === 1 && original.size <= 350_000 && /jpeg|png|webp/.test(original.type)) {
    bitmap.close();
    return pedirDescripcion(await aDataUrl(original), contexto);
  }
  const ancho = Math.max(1, Math.round(bitmap.width * k));
  const alto = Math.max(1, Math.round(bitmap.height * k));

  const lienzo = new OffscreenCanvas(ancho, alto);
  const ctx = lienzo.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, ancho, alto);
  bitmap.close();

  const blob = await lienzo.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
  return pedirDescripcion(await aDataUrl(blob), contexto);
}

function aDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result));
    lector.onerror = () => rechazar(new Error('No se pudo leer la foto'));
    lector.readAsDataURL(blob);
  });
}

async function pedirDescripcion(imagen: string, contexto?: string): Promise<string> {
  const r = await fetch('/api/admin/alt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imagen, contexto }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error ?? 'No se pudo describir la foto');
  return d.alt as string;
}
