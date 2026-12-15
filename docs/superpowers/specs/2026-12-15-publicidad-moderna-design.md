# Publicidad moderna en el gestor — diseño

Fecha: 15-dic-2026. Rama: `wordpress-sin-cabeza` (main = cbcf458). Parte del diseño general
`docs/superpowers/specs/2026-12-14-wordpress-sin-cabeza-design.md` (D3, publicidad), que se hizo en la fase 2.

## Para qué

Actualidad Almanzora vende los huecos de publicidad de su web a empresas de la comarca. Jorge los
monta en el gestor (cms.actualidadalmanzora.es) y la web en Astro los pinta.

Hoy cada hueco tiene **una campaña con un único enlace**. En la práctica, un hueco pequeño del
centro lleva varias imágenes de empresas distintas: «Variado» (`centro-5`, 3 imágenes) y
«Variado 3» (`centro-6`, 2). Todos sus clics van al mismo sitio y la estadística los apunta a
«Variado». Además, la pantalla es un formulario largo de 22 bloques desplegables. Las imágenes son
un cuadro de texto con direcciones, sin miniaturas ni forma de ordenarlas. Jorge quiere
«mejorar muchísimo el apartado donde configuramos todo».

**Éxito:**
- Jorge monta un hueco con imágenes de varias empresas, cada una con su enlace.
- Ve de un vistazo qué huecos están libres, cuáles acaban pronto y cuáles están parados.
- Ve las vistas y los clics de cada imagen sin salir del editor.

## Lo que decidió Jorge

- En cada hueco caben varias imágenes. **Cada imagen tiene su propio enlace, que hay que definir.**
- En un mismo hueco puede haber imágenes de empresas diferentes.
- Las pequeñas pasan en carrusel y las anchas, con un fundido. La web ya se mueve así: no se cambia.
- La pantalla es el **boceto A**: arriba, un mapa de la página con los 22 huecos colocados como en la
  web y un color por estado; al pinchar un hueco se abre su editor, con una ficha por imagen.
- Estadísticas: **de momento, vistas y clics de cada imagen dentro del editor.** Sin informes por
  empresa.
- Enfoque: **pantalla nueva hecha con las piezas del propio WordPress** (opción 1 de «Enfoques»).

Jorge vio y no corrigió las propuestas del boceto: fechas e interruptor por imagen, enlace
obligatorio salvo «Sin enlace», avisos de tamaño y de fin próximo, añadir varias imágenes a la vez o
arrastrándolas, orden arrastrando y vista previa. Van en el diseño como decisiones mías (abajo).

## Objetivos, no objetivos y anti-objetivos

**Objetivos**
1. Ficha por imagen: empresa, enlace, dónde se abre, fechas, interruptor y sus cifras.
2. Pantalla con mapa y editor del hueco, sin recargar la página.
3. La web usa el enlace y la empresa de cada imagen.
4. La estadística cuenta vistas y clics por imagen.
5. Las 13 campañas de ahora pasan solas al formato nuevo.

**No objetivos**
- Informes por empresa, envíos al cliente o enlaces para que el cliente vea sus cifras.
- Huecos nuevos, cambiar cuántos hay o dónde salen en la web.
- Cambiar cómo se ven los anuncios en la web: tamaños, carrusel, fundido y orden en móvil se quedan.
- El panel antiguo de Postgres (`src/components/admin/PanelPublicidad.tsx`) y el camino de
  estadísticas de Postgres (`src/lib/stats`): siguen como están y tienen que seguir funcionando.
- Cambiar quién entra: la pantalla sigue siendo solo para administradores (`manage_options`).

**Anti-objetivos (fracaso aunque funcione)**
- Que la web se quede sin publicidad, aunque sea un rato, durante el cambio: es lo que pagan los
  anunciantes.
- Perder o mezclar las estadísticas ya acumuladas (se guardan 800 días).
- Contar una vista de una imagen que el lector no llegó a ver: es lo que se le factura al anunciante.
- Que alguien sin permiso de HTML sin filtrar (`unfiltered_html`) pueda meter o cambiar código de red.
- Que una imagen subida desde la pantalla nueva se salte la limpieza de GPS y EXIF de la fase 3.

## Cómo funciona hoy

- **Gestor**, `wordpress/almanzora-astro/inc/publicidad.php`: 22 huecos fijos (`izq-1..7`,
  `der-1..7`, `centro-1..8`). La opción `aa_astro_anuncios` guarda, por hueco, una campaña:
  `anunciante`, `destino`, `apertura` (`auto|misma|nueva`), `formato` (solo en el centro:
  `ancho|pequeno`; `centro-1` es ancho de fábrica), `medios` (hasta 20; `tipo`
  `image|video|youtube`, `url`, `poster`), `html` (código de red), `rotacionMs`, `activo`, `inicio`
  y `fin`. `normalizar_anuncio()` lo sanea, `anuncio_vigente()` decide si se ve hoy, y
  `anuncios_publicos()` lo publica en `GET /almanzora/v1/portal` con `activo` ya evaluado.
- **Importar y exportar el portal** (`inc/portal.php`, `portal-cli.php`) usa `guardar_anuncios()`.
- **Web**: `src/lib/wordpress/portal.ts` (`anunciosWP`) lo traduce a `AdSlot`/`AdMedia`
  (`src/data/ads.ts`).
  - Laterales: `AdRail.tsx`.
  - Centro: `AdCentral.tsx`. Si es ancho, `AdCreative` hace un fundido entre piezas. Si es pequeño,
    la «marquesina» pone en fila las imágenes de ese hueco y desfila; con una sola se queda quieta.
  - El enlace es el del hueco (`slot.href`).
  - El carrusel saca su velocidad de `rotationMs/1000`, acotada a 10–120 s por vuelta. Hoy se guarda
    6 s, que la web sube a 10 s.
- **Estadísticas**:
  - `Analitica.astro` cuenta, una vez por hueco y por página vista, una impresión cuando
    `[data-ad-slot]` está visible al menos a la mitad, y un clic dentro de él.
  - Lo manda en lotes (`t: 'anuncios'`, `a: [{slot, impresiones, clics}]`) a Astro, que lo pasa al
    plugin con `ALMANZORA_CLAVE` (`src/lib/wordpress/estadisticas.ts`).
  - El plugin lo suma en la tabla `anuncios`: `fecha, hueco, anunciante, impresiones, clics`, con
    clave `(fecha, hueco)` y como mucho 40 elementos por suceso.
  - El panel de estadísticas (`inc/estadisticas-panel.php`) enseña y exporta la publicidad por
    anunciante.
- **Datos reales** (15-dic): 13 huecos con campaña, todas de imágenes, ninguna con código de red,
  vídeo ni fechas. `centro-1` («Marau 9 aniv») no tiene enlace.

## Enfoques

1. **Pantalla nueva con las piezas de WordPress.** *Elegida por Jorge.*
   - React y los componentes del escritorio los pone el propio WordPress (`wp.element`,
     `wp.components`, `wp.apiFetch`, la biblioteca de medios `wp.media`).
   - Guarda por la API del plugin.
   - Se ve como el resto del escritorio y permite mapa, arrastrar, avisos al momento y vista previa
     sin recargar.
   - Coste: un paso de compilación del JavaScript antes de desplegar.
2. **Pantalla nueva que reutiliza los componentes de la web.**
   - La vista previa sería idéntica a la web.
   - A cambio, el escritorio cargaría los estilos de la web, la pantalla pesaría más y el plugin
     quedaría atado al código de Astro. Descartada: no compensa.
3. **Mejorar el formulario actual de PHP.**
   - Es lo más rápido.
   - El mapa con panel, los avisos al momento y la vista previa quedarían torpes, y no cumple el
     «mejorar muchísimo». Descartada.

## Diseño

### Datos: una ficha por imagen

Cada hueco guarda:
- **Ajustes del hueco**:
  - `formato`: solo en el centro, como hoy.
  - `activo`: interruptor de todo el hueco.
  - `html`: código de red, con las reglas de hoy.
  - Velocidad, según cómo se mueva el hueco:
    - **fundido** (laterales y centro ancho): segundos entre imágenes, 2–30 s, 6 de fábrica;
    - **carrusel** (centro pequeño): segundos por vuelta, 10–120 s, 40 de fábrica.
- **Piezas**, en orden, como mucho 20 (el tope de hoy). Cada pieza lleva:
  - `id` estable: no cambia al reordenar y es la llave de sus estadísticas;
  - `tipo`, `url` y `poster`, como hoy;
  - `empresa`: texto; es la que sale en la estadística y en el texto alternativo;
  - `destino` (enlace), o `sinEnlace` marcado;
  - `apertura` (`auto|misma|nueva`);
  - `inicio` y `fin`, opcionales, con los dos días incluidos;
  - `activa`.

Una pieza se ve hoy si está activa, está dentro de sus fechas y su hueco está activo. Las piezas de
YouTube no llevan enlace propio (al pinchar se reproduce el vídeo), así que para ellas el enlace no
se pide.

**Validación en el servidor** (manda el servidor, la pantalla solo adelanta los avisos):
- **Enlace**: sin enlace y sin «Sin enlace» marcado, la pieza no se guarda y el hueco devuelve el
  error. Solo se aceptan `http`/`https` con host, como hace hoy `url_http()`.
- **Fechas**: un final anterior al inicio es un error.
- **Código de red**: se mantiene la regla de hoy. Sin `unfiltered_html` se conserva el guardado y no
  se puede cambiar.
- **Empresa**: es obligatoria. Sin ella, la estadística apuntaría «sin nombre».

### Pantalla (boceto A)

Submenú «Publicidad» del menú del plugin, como hoy. Solo para administradores.

- **Mapa** arriba:
  - los 22 huecos colocados como en la web: izquierda, centro (el 1 ancho y del 2 al 8 pequeños) y
    derecha;
  - cada hueco con su número, sus empresas o «N empresas» y un color por estado (en marcha / acaba
    en 7 días o menos / parado o caducado / libre), con leyenda;
  - pinchar un hueco lo abre en el editor.
- **Editor del hueco**, debajo del mapa:
  - **Ajustes del hueco**: formato (solo en el centro), la velocidad que toque, «Hueco activo» y el
    botón «Vista previa».
  - **Fichas de imagen**, una por pieza:
    - miniatura con sus medidas;
    - campos de la ficha;
    - cifras de la imagen;
    - avisos dentro de la ficha: falta el enlace (bloquea el guardado); el tamaño no encaja con el
      hueco, comparando la proporción de la imagen con la del hueco (300×600, 970×330 o 300×250),
      que avisa sin bloquear; acaba en 7 días o menos.
  - **Orden**: arrastrando la ficha, con botones subir y bajar para teclado.
  - **Añadir imágenes**:
    - arrastrando ficheros a la zona «Añadir imágenes», que se suben a la biblioteca por la API de
      medios de WordPress;
    - o eligiendo varias a la vez en la biblioteca;
    - un campo para pegar un enlace de YouTube o de vídeo, como hoy.
  - **Código de red**: plegado; solo lo ven quienes pueden usarlo, con el aviso de cookies de hoy.
  - **Guardar** guarda este hueco. Si hay cambios sin guardar y se pincha otro hueco o se sale, la
    pantalla pregunta antes.
- **Vista previa**:
  - reproduce en la pantalla el hueco a su tamaño, con fundido o carrusel a la velocidad elegida,
    con lo que hay en el editor aunque no esté guardado;
  - es una aproximación con las medidas y tiempos de la web, no la web misma.

### API del plugin

- **Leer**: un endpoint devuelve los 22 huecos con sus piezas y las cifras de cada pieza.
- **Guardar**: otro guarda un hueco.
- **Permisos**: ambos exigen `manage_options` y el nonce de la API de WordPress.
- **Validación**: el guardado pasa por la misma normalización que el resto (portal, importación).
- **Conflictos**:
  - si el hueco cambió en el servidor desde que se abrió (otro administrador guardó entretanto),
    el guardado se rechaza con un aviso, en vez de pisar lo del otro;
  - la pantalla ofrece recargar el hueco.

### Web (Astro)

- `AdMedia` gana campos opcionales: `id`, `href`, `destino` y `advertiser`. El camino de Postgres
  no los rellena y sigue funcionando como hoy, con el enlace del hueco.
- Cada pieza se envuelve en su propio enlace, con las reglas de hoy:
  - dónde se abre: `seAbreAqui`;
  - `rel="sponsored"`, con `noopener noreferrer` si sale fuera;
  - etiqueta «Publicidad: empresa».
  - En el fundido solo se puede pulsar la pieza visible; en el carrusel, cada imagen es su propio
    enlace.
- El plugin solo publica las piezas que se ven hoy. Un hueco sin ninguna pieza vigente y sin código
  de red no se pinta, igual que hoy uno vacío.

### Estadísticas por imagen

- **Vistas**: una por imagen y página vista, cuando esa imagen está de verdad a la vista.
  - **Fundido**: cuando le toca su turno y el hueco está al menos a la mitad en pantalla.
  - **Carrusel**: cuando la imagen está al menos a la mitad dentro de la pantalla. Las copias que
    usa la marquesina para dar la vuelta cuentan como la misma imagen.
- **Clics**: el clic en una imagen se apunta a esa imagen.
- **Total de cada empresa (decisión de Jorge): una vista por hueco y página vista, como hasta
  ahora.** Si una empresa tiene varias imágenes en el mismo hueco y el lector las ve pasar todas,
  su total suma 1, no una por imagen. Así el número que se enseña al cliente no se infla por tener
  más imágenes y se puede comparar con meses anteriores.
  - El contador de la web lleva, además de la cuenta por imagen, la cuenta por empresa y hueco, que
    no se repite en la misma página vista.
  - El panel de estadísticas y su CSV usan esta cuenta para los totales por empresa. Las cifras por
    imagen del editor usan la cuenta por imagen.
  - Los clics no se inflan: cada clic es uno. El total de clics de una empresa es la suma de los de
    sus imágenes.
  - La cuenta por empresa no se puede deducir sumando filas por imagen: hay que contarla en el
    navegador.
- **Lotes**: llevan `pieza` (el `id`) junto a `slot`.
  - El plugin solo acepta piezas que existan en ese hueco y toma la empresa de la ficha.
  - Un lote sin `pieza`, de una web aún sin actualizar, se apunta como hasta ahora, a nivel de hueco.
  - Ahora puede haber una entrada por imagen (22 huecos × hasta 20 piezas). En vez de subir el
    tope de 40 elementos por suceso, el navegador parte el envío en trozos de 30, porque la ruta
    que recibe los lotes rechaza cuerpos de más de 4.000 caracteres (ajustado al hacer el plan).
- **Dónde se guarda** (ajustado al hacer el plan; antes decía una sola tabla con la columna `pieza`):
  - **`anuncios`, por empresa**: la tabla de hoy, con su clave ampliada de `(fecha, hueco)` a
    `(fecha, hueco, anunciante)`, para que quepan varias empresas en un hueco. Guarda la vista por
    empresa, hueco y página y la suma de sus clics. Las filas antiguas valen tal cual (tenían una
    empresa por hueco y día): no se borra ni se reparte nada. El cambio de clave necesita un
    `ALTER TABLE` explícito, porque `dbDelta` no cambia claves primarias.
  - **`anuncios_piezas`, por imagen**: tabla nueva con clave `(fecha, hueco, pieza)` y sus vistas y
    clics. En cada fila se copian, al contar, la empresa de la ficha y un nombre legible de la imagen
    (el nombre del fichero o, en YouTube, su dirección). Así se entiende aunque la pieza se borre
    después; se guarda 800 días, como la otra.
  - En las dos, lo contado antes de que Jorge corrija «Variado» se queda como «Variado».
- **Panel de estadísticas**: «Publicidad por anunciante» sale de `anuncios`, como hoy.
  «Publicidad por hueco» pasa a listar cada empresa de cada hueco en su propia fila: sumarlas en una
  sola daría hasta una vista por empresa y página. El CSV de publicidad sigue por día, hueco y
  empresa, con las mismas columnas. Las cifras por imagen solo se ven en el editor, que es lo que
  pidió Jorge de momento.
- **El contador de hoy tiene un fallo que el nuevo arregla**: `Analitica.astro` vuelve a vigilar
  todos los huecos a los 2,5 s (`setTimeout(vigilarAnuncios, 2500)`). Un hueco que se ve en los dos
  momentos cuenta doble, y uno que aparece más tarde no cuenta nunca. El contador nuevo vigila cada
  imagen cuando aparece y la cuenta una sola vez por página vista. Las cifras se moverán algo por
  esto, aparte del cambio a imágenes.
- **En el editor**, cada ficha enseña **vistas y clics de este mes y desde que se puso** la imagen.

### Paso de los datos actuales

- **Cuándo**: una sola vez, al cargar el plugin nuevo con datos en la forma vieja.
- **Copia**: antes de convertir se guarda una copia de la opción tal cual.
- **Conversión**:
  - cada imagen pasa a pieza con la `empresa`, el `destino`, la `apertura` y las fechas de su
    campaña;
  - el interruptor de la campaña pasa a ser el del hueco;
  - el código de red se queda en el hueco.
- **Sin enlace**: las piezas cuya campaña no tenía enlace (hoy `centro-1`) pasan con «Sin enlace»
  marcado, para que sigan viéndose igual.
- **Velocidad del carrusel**: los huecos pequeños conservan la velocidad que de verdad tienen hoy en
  la web (10 s por vuelta), no la de fábrica.
- **Importar el portal**: la importación de Postgres sigue aceptando la forma vieja y la convierte
  igual.

Tras el paso, Jorge pone la empresa y el enlace reales de las imágenes de «Variado» y «Variado 3».

### Despliegue sin huecos vacíos

El plugin y la web se despliegan por separado, así que cada uno tiene que entender al otro mientras
el segundo no esté actualizado:
- **Lo que publica el plugin nuevo**: además de las piezas, sigue publicando en cada hueco los
  campos que la web actual lee: `medios`, con todas las imágenes vigentes, y `anunciante` y
  `destino`, tomados de la primera. Así, la web de antes sigue pintando el hueco hasta que se
  redespliegue.
- **Lo que acepta la web nueva**: entiende las dos formas.
- **Estadísticas**: los lotes con y sin `pieza` se aceptan, como se dice arriba.
- **Orden**: primero el plugin (cms) y luego la web, comprobando entre medias que la web publicada
  sigue enseñando los 13 huecos.

### Compilación

- El JavaScript de la pantalla se compila con esbuild, que ya está en el proyecto por Vite; se
  declara como dependencia de desarrollo con la misma versión.
- React, los componentes y la API los pone WordPress (se cargan como dependencias del script), así
  que no se empaqueta ninguna librería.
- `wordpress/cms/desplegar.sh` compila antes de copiar, y falla si la compilación falla.

### Pruebas

- **cms** (`scripts/probar-cms.mjs`):
  - normalización y validación de piezas: enlace, «Sin enlace», fechas, empresa, código de red sin
    permiso, tope de piezas;
  - vigencia por pieza y por hueco;
  - el paso de la forma vieja con los datos reales, en una transacción que se deshace;
  - los campos de compatibilidad que publica el portal;
  - el guardado por la API, con permisos y conflicto;
  - estadísticas por pieza y lotes sin pieza;
  - el cambio de la tabla sin perder filas;
  - que la pantalla carga su script.
- **Astro** (`scripts/probar-wordpress*.mjs`):
  - traducción de las dos formas;
  - enlace por pieza;
  - lotes con `pieza`.
- **Web publicada** (`scripts/probar-frente.mjs`): los huecos siguen saliendo y cada imagen lleva su
  enlace.
- **Lo que no prueba nada automático**: el aspecto de la pantalla y el arrastrar. Lo mira Jorge
  antes de dar el trabajo por bueno.

## Decisiones mías (para que Jorge las revise)

1. Fechas e interruptor por imagen, además del interruptor del hueco.
2. El enlace es obligatorio salvo «Sin enlace»; la empresa, también. Las piezas de YouTube no llevan
   enlace.
3. El aviso de tamaño no bloquea el guardado; el de enlace, sí.
4. Se guarda hueco a hueco, con aviso de cambios sin guardar y rechazo si otro guardó entretanto.
5. Cifras del editor: este mes y desde que se puso la imagen.
6. «Acaba pronto» quiere decir 7 días o menos.
7. Los huecos pequeños conservan su velocidad real de hoy (10 s por vuelta). Las campañas nuevas
   salen con 40 s.
8. Las filas de estadística antiguas se quedan a nivel de hueco, sin repartir.
9. Sigue siendo solo para administradores.
10. Cada fila de estadística guarda la empresa y un nombre legible de la imagen tal como eran al
    contar, no los de la ficha actual.
11. Durante el cambio, el plugin publica en la forma vieja todas las imágenes vigentes del hueco,
    con la empresa y el enlace de la primera, para que la web de antes no deje fuera ningún anuncio.

## Lo que queda al constructor

- Nombres de endpoints, de ficheros y de componentes, y la forma exacta del JSON, siempre que se
  cumplan la compatibilidad y la validación de arriba.
- Cómo se genera el `id` de cada pieza.
- Cómo se implementa el arrastrar.
- Cómo sabe el contador de la web qué pieza está a la vista en el fundido.
- El detalle visual de la pantalla, siguiendo el boceto A y el estilo del escritorio de WordPress.
