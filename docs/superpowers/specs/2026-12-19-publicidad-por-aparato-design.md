# Publicidad por aparato — diseño

Fecha: 19-dic-2026. Pedido de Jorge (18-dic 16:27): «en el apartado publicidad, necesitamos hacerlo de tal modo que podamos cambiar entre escritorio, tablet y moviles, y definir diferentes tamaños segun dispositivos».

## Para qué

Los huecos centrales se ven mal en el móvil:

- **Centrales anchos** (centro-1, 2, 3, 4 y 8 hoy): el banner de 970×330 se encoge a unos 358×122 en un móvil de 390 px y el texto del anunciante no se lee. Es lo que de verdad le preocupa a Jorge (18-dic 16:39: «el problema esta en las centrales que ocupan todo el ancho, ahora en moviles tenemos que poder poner otro formato»).
- **Centrales pequeños** (centro-5, 6 y 7): cada imagen mide siempre 300×250, sea cual sea la pantalla, así que en cada aparato cabe un número distinto y la última queda cortada.

## Lo que decidió Jorge

1. **Centrales pequeños — opción A** (18-dic 16:39): en cada hueco se elige cuántas imágenes se ven a la vez en escritorio, en tableta y en móvil, y la web calcula el tamaño para que llenen la columna justas. Se usa la misma imagen de 300×250.
2. **Centrales anchos — imagen de móvil de 300×250** (19-dic 10:05, «Si» al rectángulo 300×250): cada pieza de un hueco ancho puede llevar una segunda imagen para el móvil.
3. **La pantalla Almanzora → Publicidad** permite cambiar la vista previa entre escritorio, tableta y móvil.

## Lo que propuse yo y Jorge no corrigió (18-dic 16:40)

- Una pieza sin imagen de móvil sigue saliendo en el móvil con la de escritorio, como hoy. Así nadie pierde vistas mientras se pide la imagen nueva al anunciante.
- La tableta usa el banner de escritorio: a 736 px o más ya se lee.
- Para la web, **móvil** es menos de 768 px de ancho de ventana. **Tableta** va de 768 a 1.279. **Escritorio** empieza en 1.280, el mismo corte en el que salen las bandas laterales.

## Cómo queda

### Centrales pequeños

- Cada hueco pequeño guarda `visibles = { escritorio, tableta, movil }`, todos números enteros:
  - escritorio, de 1 a 5;
  - tableta, de 1 a 4;
  - móvil, de 1 a 3.
- **Valores de fábrica: 3, 3 y 1.** Con ellos cada imagen queda cerca de los 300 px de hoy. Medidas tomadas en producción el 19-dic, iguales en portada, secciones y noticias:
  - escritorio: columna de 863 a 1.192 px, imagen de 272 a 381;
  - tableta: columna de 736 a 992 px, imagen de 229 a 315;
  - móvil: columna de 328 a 358 px, imagen a todo lo ancho.
- **Tamaño de cada imagen:** `(columna − huecos entre imágenes) / n`, con proporción 6:5. `n` es el número del aparato en el que se está. El tamaño siempre se calcula con `n`, también cuando hay menos imágenes que `n`. Si no, con una sola imagen el escritorio la pondría a 863 px de ancho. Cuando hay menos imágenes que `n`, la fila se centra.
- **Movimiento:** la tira solo se mueve si en ese aparato hay más imágenes que `n`. Con `n` o menos se queda quieta y se ven todas.
  - Consecuencia: centro-6 y centro-7, con 3 imágenes cada uno, dejan de moverse en escritorio y tableta.
  - En el móvil siguen pasando.
- **Sin JavaScript para el cambio de aparato:** se resuelve con CSS. `n` llega como variables en línea, una consulta de medios elige la del aparato y el tamaño sale de `cqi` sobre la tira, que es su propio contenedor. Si un navegador no entiende `cqi`, se queda con los 300 px de hoy.

### Centrales anchos

- Cada pieza de **imagen** de un hueco ancho puede llevar `urlMovil`, una imagen (también GIF). Las piezas de vídeo y de YouTube no la llevan.
- **La pieza sigue siendo la misma:** mismo id, empresa, enlace y fechas. Las vistas y los clics del móvil cuentan para esa pieza, como hasta ahora.
- **En el móvil:**
  - Si alguna pieza del hueco que se ve hoy tiene `urlMovil`, todo el hueco pasa a ser una caja 6:5. Ocupa el ancho de la columna con un máximo de 360 px y va centrada.
  - Las piezas con `urlMovil` enseñan esa imagen.
  - Las que no la tienen enseñan la de escritorio, encajada sin recortar, con bandas. La caja no cambia de alto entre una pieza y otra, para que el texto no salte mientras se lee.
  - Si ninguna pieza tiene `urlMovil`, el hueco se ve exactamente como hoy.
- **Elección de la imagen:** la hace el navegador con `<picture>` y `<source media="(max-width: 767px)">`, en WebP y en el original. No hace falta JavaScript, y al girar el móvil se vuelve a elegir sola.
- **Nombre neutro:** la imagen de móvil también se publica con nombre neutro (`url_neutra`), como las demás, para que los bloqueadores no la quiten por su nombre.

### Gestor (plugin `almanzora-astro`)

- **`normalizar_pieza`:**
  - guarda `urlMovil` solo en piezas de tipo imagen, como dirección http(s);
  - si está vacía, no guarda la clave;
  - si está mal escrita, da el error `urlMovil` con el texto «La dirección de la imagen de móvil no es válida.».
- **`validar_hueco`:** guarda `visibles` en los huecos centrales, acotado a los rangos de arriba. Lo que falte o no sea número toma el valor de fábrica.
- **`anuncios_publicos`:**
  - publica `visibles` en los huecos pequeños;
  - publica `urlMovil`, con nombre neutro, en las piezas de los huecos anchos;
  - en los huecos pequeños no publica `urlMovil` aunque una pieza lo tenga guardado de cuando el hueco era ancho.
- **Datos guardados:** no hay migración. Los campos nuevos son opcionales y los datos de hoy siguen valiendo tal cual. No se escribe `aa_astro_anuncios` desde fuera de la pantalla.

### Pantalla Almanzora → Publicidad

- **Hueco pequeño:** tres casillas, «Imágenes a la vez — Escritorio / Tableta / Móvil».
- **Ficha de una imagen en un hueco ancho:**
  - un apartado «Imagen para el móvil (300 × 250)», con miniatura y los botones «Elegir imagen» (biblioteca de medios) y «Quitar»;
  - un aviso si su proporción no encaja con 300×250, con el mismo margen del 15 % que ya se usa.
- **Aviso del hueco:** si en un hueco ancho unas piezas tienen imagen de móvil y otras no, sale «En el móvil, N de M imágenes no tienen versión de móvil: saldrán con bandas.».
- **Vista previa** con tres botones, «Escritorio», «Tableta» y «Móvil». Pinta el hueco con las mismas reglas que la web, a un ancho de columna representativo:
  - escritorio, 970;
  - tableta, 736;
  - móvil, 358.
- **Comprobaciones iguales en los dos lados:** las de la pantalla (`logica.js`) y las del gestor dicen lo mismo y con las mismas palabras.

## No entra

- Los laterales (300×600) en el móvil. Jorge no los pidió.
- Imágenes de tableta. La tableta usa la de escritorio.
- Formatos de móvil distintos de 300×250.

## Riesgos y cómo se cubren

- **Estadísticas de facturación:** las pruebas en el navegador bloquean `/api/stats/**`, y en producción no se pulsa ningún anuncio.
- **Orden de despliegue:** da igual. Con el plugin nuevo y la web vieja, los campos nuevos se ignoran. Con la web nueva y el plugin viejo, no llegan y todo se ve como hoy. Aun así, va primero el plugin, después de mirar que nadie esté editando.
