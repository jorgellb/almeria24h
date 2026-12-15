# Estadísticas con estilo «Periódico» — diseño

15-dic-2026. Rama `wordpress-sin-cabeza` (= `main` = `03df350`). Sigue a la fase 2
(`docs/superpowers/specs/2026-12-14-wordpress-sin-cabeza-design.md`, apartado 3).

## Qué quiere Jorge y por qué

La pantalla «Estadísticas» del gestor (cms, plugin `almanzora-astro`) es hoy una
lista de tablas grises. Jorge quiere ver **todo lo que se recoge**, y verlo **mucho
más visual, mucho más bonito, algo mucho más estético**. Sus palabras, sobre esta
lista:

- lo que ya se enseña: un resumen, las visitas por día, lo más leído, de dónde
  llegan y las webs que enlazan, la publicidad por anunciante y por hueco con su
  descarga;
- lo que se recoge y no se enseña: país, región y ciudad; móvil u ordenador,
  navegador, sistema e idioma; la sección de cada noticia; la hora de cada visita;
  las campañas con etiquetas UTM.

De tres muestras (Periódico, Noche, Claro) eligió la **A, «Periódico»**. La muestra
está en `.superpowers/brainstorm/*/content/estilo-visual-v2.html` y el generador en
el borrador de la sesión; lo que manda es la descripción de abajo.

Quién la mira: la redacción y Jorge, en el gestor, con el permiso de hoy
(`edit_others_posts`). *Suposición mía: no la ven anunciantes; a ellos se les manda
el CSV.*

## Objetivos

1. Todos los datos de la lista, en una sola pantalla del gestor que sustituye a la
   actual (mismo sitio en el menú: «Almanzora Astro → Estadísticas»).
2. El estilo de la muestra A (detalle en «Cómo se ve»).
3. Cada cifra clave comparada con el periodo anterior de la misma duración.
4. Que siga siendo rápida y barata: el informe se calcula como mucho una vez cada
   diez minutos por periodo, y no pesa sobre el servidor que comparte.

## Fuera (no se hace ahora)

- Descargas de podcast, oyentes de la radio y «leyendo ahora» (tiempo real).
- Filtros y desgloses al pinchar (p. ej. ver solo una sección). Solo hay periodos.
- Cifras por imagen de publicidad: ya salen en el editor de Publicidad.
- El panel antiguo de Astro (`src/components/admin/PanelEstadisticas.tsx`, en
  `/admin`, inalcanzable en modo WordPress): no se toca ni se borra.
- Cambiar lo que se recoge, salvo leer las cabeceras de lugar de Cloudflare.

## Lo que no puede pasar

- Que se pierda la privacidad actual: sin cookies, sal diaria, nadie seguible de un
  día a otro. El único dato que se suma es la región y la ciudad aproximadas
  (solo su nombre, nunca la IP), y **las páginas legales lo dicen antes** de que
  se recoja (decisión de Jorge, 15-dic 21:33).
- Gráficos que mientan: ejes que no empiezan en cero en barras, porcentajes que no
  suman lo que dicen, colores de «mejor/peor» al revés (en «sesiones de una sola
  página» bajar es bueno).
- Que la pantalla cargue algo de fuera (fuentes de Google, librerías de un CDN).
- Que una consulta lenta tumbe cms o galeon (la tienda vive al lado).
- Que las pruebas dejen filas en las tablas de cms.

## Datos disponibles (no cambian)

Tablas del plugin (`inc/estadisticas.php`, prefijo `TCJR0_almanzora_`):

- `sesiones`: `fecha` (Madrid), `paginas`, `segundos`, `referente`, `referente_tipo`
  (Buscador, Redes, Enlace, Directo…), `utm_source`, `utm_medium`, `utm_campaign`,
  `pais`, `region`, `ciudad`, `navegador`, `sistema`, `dispositivo`, `idioma`, `ancho`.
- `visitas`: `ruta`, `titulo`, `seccion`, `segundos`, `profundidad` (0–100),
  `creada_en` (**UTC**, `gmdate`), `fecha` (Madrid), `visitante`, `sesion_id`.
- `anuncios`: `fecha`, `hueco`, `anunciante`, `impresiones`, `clics` (800 días).

**País, región y ciudad están vacíos hoy.** `src/lib/stats/agente.ts` (`geoDe`) los
leía de cabeceras de Vercel, que en el servidor propio no llegan.

## Enfoques

- **Elegido (decisión mía, Jorge habló de resultados y dejó el cómo): una pantalla
  React en el gestor hecha como la de Publicidad**, con el React que trae WordPress
  (`wp.element`), compilada con esbuild junto al plugin y leyendo su propia API.
  Gráficos dibujados a mano en SVG. Da un aspecto propio, pesa poco y no añade
  dependencias.
- Descartado: una librería de gráficos (Chart.js, Recharts…). Más rápida de montar,
  pero de aspecto genérico, más peso y más actualizaciones ajenas.
- Descartado: retocar las tablas PHP con SVG dibujado en el servidor. Sin
  interacción (ni detalle al pasar el ratón ni cambio de periodo sin recargar).

Estilo: Jorge eligió A «Periódico» frente a B «Noche» (oscuro, degradados) y C
«Claro» (tarjetas blancas redondeadas).

## Cómo se ve (estilo A, «Periódico»)

El aire de una infografía de periódico impreso, con la identidad de la web:

- Fondo crema `#f8f7f4`, tinta `#18181b`, azul de la marca `#005ac0`
  (`--color-brand-600`), grises cálidos para filetes (`#d4d0c8`, `#e4e1da`).
- Letras de la web: **Playfair Display** (titulares y cifras grandes), **Inter**
  (texto), **IBM Plex Mono** (rótulos en versalitas con espaciado, fechas,
  números de tabla). *Decisión mía: los ficheros woff2 van dentro del plugin
  (licencia OFL), sin pedir nada a Google desde el gestor.*
- Filete negro grueso bajo la cabecera; filete fino bajo cada titular de bloque;
  sin tarjetas con sombra ni esquinas redondeadas.
- Subidas en verde (`#15803d`) y bajadas en rojo (`#b91c1c`) con ▲/▼, salvo donde
  bajar es bueno.
- Se adapta al ancho: dos columnas en pantalla grande, una en el móvil.

Orden de los bloques (de arriba abajo):

1. **Cabecera.** Rótulo «ACTUALIDAD ALMANZORA · AUDIENCIA», titular «Los últimos N
   días», fechas del periodo «frente a los N anteriores» y selector de periodo
   (7, 30, 90, 365 días, los de hoy). *Decisión mía:* el periodo son N días
   **completos que acaban ayer**; si no, cada mañana el día a medias haría bajar
   todo en rojo. Lo de hoy va aparte, en una línea «Hoy, hasta ahora: …».
2. **Cifras clave.** Cuatro grandes en fila, separadas por filetes: páginas vistas,
   visitantes, tiempo de lectura medio, «leído hasta» (profundidad media). Debajo,
   en pequeño: sesiones, duración media de la visita, páginas por sesión, sesiones
   de una sola página. Todas con su variación frente al periodo anterior.
   «Visitantes» lleva una nota corta: se cuentan por día, sin cookies.
   *Decisión mía:* «tiempo de lectura» es la media por página leída
   (`visitas.segundos`), al lado de «leído hasta»; la duración por sesión va en
   la fila pequeña.
   *Decisión mía:* solo se compara si los datos cubren entero el periodo anterior;
   si no, «sin comparación todavía». Con la retención de 400 días, los 365 días
   no tendrán nunca comparación: se dice en su sitio y no se guarda nada más
   tiempo.
3. **Visitas por día.** Área azul con línea, y el periodo anterior en gris
   discontinuo. El día más alto se marca con un punto y un rótulo en cursiva con su
   fecha y la noticia más leída de ese día. Al pasar el ratón (o con el teclado),
   un detalle con fecha, páginas vistas, visitantes y sesiones.
4. **Lo más leído.** Lista numerada en Playfair azul: titular, sección, «leído
   hasta N %», tiempo medio y vistas. Diez a la vista y «ver las 25».
   *Decisión mía:* solo noticias; la portada y los listados no entran ni aquí ni
   en el rótulo del día pico (si no, la portada encabezaría siempre).
5. **Secciones.** Barras horizontales con las vistas por sección.
6. **De dónde llegan.** Barras por tipo de origen y, al lado, las webs que enlazan.
7. **Campañas.** Tabla de UTM (fuente, medio, campaña) con sesiones; si no hay
   ninguna, una línea que explica cómo etiquetar un enlace.
8. **A qué hora se lee.** 24 barras por hora **de Madrid**, las tres horas más
   altas en azul fuerte y el resto en azul claro; frase con las dos horas punta.
9. **Dónde están.** Países y, debajo, regiones y ciudades, en barras. Mientras no
   haya datos de lugar, el bloque explica por qué («llegarán cuando la web esté
   detrás de Cloudflare») en vez de salir vacío.
10. **Con qué leen.** Móvil / ordenador / tableta como tres cifras grandes con un
    filete de color encima (azul, negro, gris); debajo, navegadores, sistemas e
    idiomas en listas cortas.
11. **Publicidad.** Por anunciante (impresiones, clics, proporción de clics, con
    barras) y por hueco; el formulario «Descargar CSV de publicidad» de hoy, igual.

Cada bloque sin datos dice «Todavía no hay datos» en su sitio, sin romper la
rejilla. Cada gráfico tiene una descripción en texto para lectores de pantalla.

## Cómo funciona

- **API.** `GET /almanzora/v1/estadisticas/informe?dias=N` en el plugin, para
  usuarios con `edit_others_posts` (nonce de `wp-api-fetch`), separada del `POST`
  de ingesta que usa la clave compartida. Devuelve el informe de hoy ampliado con:
  el periodo anterior (las cifras clave y la serie diaria), la noticia más leída
  del día pico, secciones, campañas, horas, países/regiones/ciudades,
  dispositivos/navegadores/sistemas/idiomas. Se guarda diez minutos por periodo,
  como `informe_guardado()` hoy.
- **Hora de Madrid.** `creada_en` está en UTC: la hora del día se calcula en la
  zona de Madrid con el cambio de horario bien hecho (no sumar una hora fija).
- **La IP detrás de Cloudflare (decisión mía, va en este trabajo).** `origenDe`
  (`src/lib/limitador.ts`) toma la última dirección de `X-Forwarded-For`, que tras
  Cloudflare será la de un servidor de Cloudflare: todos los lectores parecerían
  pocos y «Visitantes» caería en silencio el día D (y el limitador de peticiones
  también se confundiría). Se lee `CF-Connecting-IP` solo cuando el último salto es
  una dirección de Cloudflare (lista de sus rangos en el código); si no, como hoy.
- **Lugar.** `geoDe` lee `cf-ipcountry`, `cf-region` y `cf-ipcity` (las pone
  Cloudflare con «Add visitor location headers», gratis) y sigue aceptando las de
  Vercel. `XX` y `T1` cuentan como desconocido. Activar esa opción es parte de poner
  `actualidadalmanzora.es` tras Cloudflare (decisión D11).
- **Páginas legales (decisión de Jorge: sí a región y ciudad).** Hoy
  `src/pages/legal/politica-privacidad.astro` (≈ líneas 148-161) y
  `src/pages/legal/politica-de-cookies.astro` (≈ 175-186) dicen que la IP solo
  sirve para deducir el país. Pasan a decir «el país y, de forma aproximada, la
  región y la ciudad», en el mismo cambio que `geoDe` y desplegados a la vez. Son
  páginas de código de la web, no contenido de cms. *Riesgo aceptado:
  mientras el origen sea alcanzable sin Cloudflare, alguien podría falsear su país;
  solo afecta a estadísticas.*
- **Pantalla.** Código en `wordpress/estadisticas-panel/` (JSX) → `build/estadisticas.js`
  y `.css` con un guion como `scripts/compilar-publicidad.mjs`. La lógica sin
  pantalla (números en español, variaciones, escalas, trazados SVG, horas punta) en
  un módulo puro probado con `node --test`.
- **Despliegue.** Al plugin de cms con `wordpress/cms/desplegar.sh`. El front solo
  cambia por `geoDe`; se redespliega la web de prueba.

## Pruebas

- Unidades (`node --test`): la lógica de la pantalla y `geoDe` con las cabeceras de
  Cloudflare.
- cms (`scripts/probar-cms.mjs`): forma del informe, permiso (un usuario sin
  `edit_others_posts` recibe 403), periodo anterior, hora de Madrid en un día de
  verano y uno de invierno, caché. Las filas que creen se borran al terminar.
- Vista: un banco de pruebas local que carga `build/estadisticas.js` con datos de
  ejemplo y se fotografía con Chrome sin ventana (sin cookies de administrador).
  Jorge la mira en el gestor.

## Lo que se deja a quien lo construya

Los nombres de funciones y ficheros, cómo partir los componentes, las consultas
exactas y sus índices. Escala de referencia, medida en el histórico del periódico
real copiado en cms: 37.412 páginas vistas y 29.947 sesiones en 30 días (unos
520.000 registros de visitas en 400 días). Con eso, el informe de 365 días por
debajo de un segundo sin caché; si las consultas directas no llegan, una tabla de
totales por día sin datos de personas, borrada con la misma retención. Y las animaciones (sobrias o ninguna) y el
diseño en el móvil dentro de lo dicho.
