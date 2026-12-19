# La tarjeta de la radio: la maqueta (propuesta U)

19-dic-2026. Jorge eligió la U entre veinticuatro maquetas (A–X) para la tarjeta de la
derecha de la fila de tres de la portada: fondo claro, con antena y ondas, animada.

## Qué es

El Levante como una maqueta blanca en 3D, con el relieve real. Una torre de celosía roja
sobre el emisor con su luz de aviso, y de ella salen cúpulas de onda que crecen sobre el
territorio y tiñen el terreno de rojo al pasar. Arriba «En antena» y cuánto lleva sin
cortar; abajo «105,6 FM», «Radio Actualidad, desde el Levante» y el botón.

## Decisiones

- **Imagen fija + lienzo encima.** La maqueta (relieve sombreado, lindes, torre) se dibuja
  una vez con `scripts/dibujar-maqueta.mjs` y se guarda en `public/mapas/levante-maqueta.webp`.
  Encima, un `<canvas>` con `mix-blend-mode: multiply` pinta solo lo que se mueve: el tinte
  rojo del suelo, las cúpulas, los arcos de emisión y la luz. Dibujar el relieve en cada
  fotograma eran unas 6.500 piezas: caro en un móvil. La imagen además se ve antes de que
  cargue el JavaScript.
- **El tinte, sólo en tierra.** El guion saca también `levante-maqueta-tierra.webp`, una
  máscara de transparencia a media escena (5 KB): el lienzo pinta el anillo aparte y lo
  recorta con ella, para que la onda tiña la tierra y no el mar.
- **Dibujada por columnas.** La primera versión pintaba el relieve en piezas de 350 m y se
  veía a bloques; el guion lo pinta ahora columna a columna, de delante hacia atrás (como
  los simuladores de vuelo antiguos), con el sombreado por punto y al doble de tamaño.
- **Relieve real.** Alturas del Copernicus DEM GLO-90 (la misma carpeta que el mapa del
  tiempo), exageradas para que se lean a este tamaño. La lectura de las teselas pasa a
  `scripts/lib/cotas-copernicus.mjs`, compartida con `dibujar-levante.mjs`, que además
  exporta su proyección (`PROYECCION`) en `src/data/levante.ts`.
- **Misma cámara en los dos lados.** `src/lib/radio/maqueta.ts` tiene la escena (1000×1000),
  la cámara y `proyectar()`: el guion la usa para la imagen y el navegador para las
  cúpulas, así que coinciden. La tarjeta la encuadra como `object-fit: cover`, centrada.
- **Emisor provisional en Vera** (el punto del dato de Vera en el mapa) hasta saber dónde
  está el emisor de verdad: se cambia en un sitio y se vuelve a pasar el guion.
- **Movimiento.** Ciclo de 6 s con dos ondas a medio ciclo. Solo se anima si la tarjeta se
  ve y la pestaña está delante; con «reducir movimiento» queda un fotograma fijo.
- **Claro también en el tema oscuro**, como se pidió: es la maqueta iluminada.
- **Sin oyentes**, como antes («2 escuchando» a las cuatro de la mañana no invita a nadie).
- **Sin línea de créditos** en la tarjeta: se puso y Jorge la quitó (19-dic). Los créditos
  de OpenStreetMap y Copernicus siguen en el mapa de /tiempo, que usa los mismos datos.
- Toda la tarjeta enciende y apaga la radio: un `<button>` de verdad con su etiqueta,
  estirado sobre la tarjeta.

## Descartado

- Pintarlo todo en el lienzo en cada fotograma (lo que hacía la maqueta de muestra): caro.
- WebGL: una dependencia y una complejidad que esta tarjeta no necesita.
- SVG animado: miles de nodos en el DOM de la portada.
