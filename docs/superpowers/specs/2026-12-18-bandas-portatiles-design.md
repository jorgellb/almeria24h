# Las dos bandas de publicidad en portátiles de 13 y 14 pulgadas

Jorge, 18-dic 21:06: «los portátiles de 13 y 14 pulgadas se tienen que ver las
dos bandas laterales de publicidad, se tienen que ver». Vio capturas de la web
real a 1.280, 1.366, 1.440 y 1.536 px, comparando hoy con la propuesta, y la
aprobó a las 21:13: «sí, hazlo y despliégalo».

## Lo que hay

`AdRail.tsx` monta las bandas así:

- la derecha aparece desde 1.280 px;
- la izquierda, desde 1.600;
- en medio, la derecha acoge los huecos `izq-*`;
- por debajo de 1.280 se intercalan entre las noticias (`AdInlineTodos`).

Las bandas miden 300 px (`AD_WIDTH`) y cada hueco 300×600. Esa medida va en el
atributo `style` de `<aside>` y de `AdUnit`.

El contenedor de cada página es `flex justify-center gap-6 px-0
min-[1280px]:px-6`. Está repetido en 10 páginas y en `MainApp.tsx`, la portada.

Ancho de pantalla que ve el navegador en los portátiles de 13 y 14 pulgadas:

| Ancho | Portátil |
|---|---|
| 1.280 | Full HD con Windows al 150 % |
| 1.366 | HD |
| 1.440–1.470 | MacBook Air |
| 1.512 | MacBook Pro 14" |
| 1.536 | Full HD al 125 % |

Ninguno llega a 1.600, así que ninguno ve la banda izquierda.

## Objetivo

Desde 1.280 px se ven siempre las dos bandas, con la columna de la noticia del
ancho que ya está probado. Hoy esa columna mide 908 px a 1.280 con una banda y
904 a 1.600 con las dos.

## Fuera de alcance

- Por debajo de 1.280 no cambia nada: siguen los intercalados.
- Desde 1.600, todo igual.
- Una imagen estrecha propia para portátiles. Se verá con la publicidad por
  dispositivo, que está a medias.

## Enfoques

1. **Bandas que se estrechan** (elegido).
   - Entre 1.280 y 1.599 cada banda mide
     `clamp(160px, (100vw − 15px de barra − márgenes − 880px) / 2, 300px)`.
   - El anuncio se ve entero, en su misma proporción 1:2.
   - La columna se queda en unos 895 px a todos esos anchos.
   - Comprobado en la maqueta, con los raíles a 161, 204, 241 y 289 px.
2. **Bandas de 300 px y columna más estrecha.** A 1.280 la columna se
   quedaría en unos 580 px, y el comentario de `AdRail.tsx` ya mide que a
   700 px la portada se rompe. Descartado.
3. **Una imagen estrecha (160×600) de cada anunciante.** Hace falta pedirla a
   todos y no resuelve nada hasta que la manden. Queda para la publicidad por
   dispositivo.

## El diseño

- Los dos raíles aparecen desde 1.280: `hidden min-[1280px]:block`.
- El raíl derecho deja de acoger los huecos de la izquierda, porque ya tienen
  su banda. Fuera el bloque `acogidos` y su `min-[1600px]:hidden`.
- El ancho del raíl es una variable CSS:
  - fluida entre 1.280 y 1.599, con 160 px como mínimo;
  - 300 px desde 1.600.
- Cada hueco mide el ancho del raíl y el doble de alto (`aspect-ratio: 1 / 2`).
  Las medidas pasan del atributo `style` a clases de `global.css`.
- La creatividad ya se ajusta a su caja (`object-contain`). Se comprueba que
  imagen, vídeo y YouTube encojan bien.
- Entre 1.280 y 1.599 el contenedor usa 16 px de margen y de hueco, en vez de
  24, para darle a cada banda unos píxeles más. Desde 1.600, los 24 de hoy.
  Va en una clase común (p. ej. `.con-raíles`) en las 11 plantillas, en vez
  del mismo trío de utilidades repetido.
- Las estadísticas no cambian: la vista se cuenta con la misma regla de
  visibilidad, y un anuncio más pequeño que se ve entero sigue contando.

## Pruebas

- `scripts/probar-anuncios-web.mjs` comprueba hoy los cortes de 1.280 y 1.600
  y el bloque `acogidos`. Se cambia por la regla nueva:
  - los dos raíles desde 1.280;
  - nada acogido;
  - el intercalado sigue por debajo de 1.280;
  - las 11 plantillas usan la clase común.
- Capturas de la web desplegada a 1.280, 1.366, 1.440, 1.536 y 1.600, con el
  registro de estadísticas bloqueado:
  - las dos bandas a la vista;
  - columna de unos 895 px;
  - sin anuncios repetidos;
  - por debajo de 1.280, como antes.

## Lo que queda a quien lo construya

- El nombre de la clase y de la variable.
- Si los 16 px de margen se aplican con una regla de rango o con dos.
