# El archivo sonoro: la botonera de la cabina

Jorge, 18-dic: «necesitamos rediseñar este apartado completo, tienen que quedar
más claros los días, podemos poner algún calendario o algo que quede
espectacular, dentro de una cabina de radio o algo que propongas tú como
creativo». De tres ideas enseñadas en maqueta (botonera, cuadrante de papel,
fonoteca) eligió la **A, la botonera de la cabina** (20:58).

Antes, en la misma conversación, se arregló que un título cambiado en el gestor
tardara hasta un cuarto de hora en salir (7f04d24, `conSello.ts`): eso ya está
hecho y no forma parte de este diseño.

## Por qué

`/podcast` (`src/pages/podcast/index.astro`) es hoy una lista de 21 meses con
697 renglones en tres columnas. El día es un número gris de 12 px al lado de un
título que también lleva una fecha. Hay dos renglones por día (informativo y
agenda) que no se ven juntos, y no se ve qué días no hubo emisión. Quien entra
busca «el informativo del martes». Tiene que encontrar ese día de un vistazo y
escucharlo.

## Lo que hay (datos del 18-dic)

- 697 emisiones publicadas en 351 días, del 1-abr-2025 al 18-dic-2026.
  Hay 359 informativos, 336 agendas y 2 «Información dd/mm/aaaa» (tipo `otro`).
- Solo se emite de **lunes a viernes**. **Agosto está vacío** los dos años.
- 315 de cada 351 días llevan un informativo y una agenda.
  Un informativo dura de 1 h 10 a 2 h 15. Una agenda dura de 8 a 20 min.
- **La fecha de publicación no siempre es la de emisión.** La redacción a veces
  sube el programa a la mañana siguiente, con el día de emisión en el título:
  - «Informativo 01/12/2026» se publicó el 2-dic a las 09:45;
  - «Agenda Cultural 23/10/2026» e «Informativo 23/10/2026» se publicaron el
    sábado 24-oct (es el único «sábado» del archivo);
  - hay unos 10 días así, que hoy salen con 3 o 4 programas mientras el día
    anterior sale vacío.
- **El título a veces trae la fecha mal**:
  - «Informativo 14/11/2026» se publicó el 14-dic;
  - «Informativo 19/02/2025» se publicó el 20-may-2025;
  - «Agenda Cultural 02/12/2026» aparece dos veces el 2-dic: la de las 09:44
    seguramente es la del 1-dic.
- La ficha de cada emisión (`/podcast/<slug>`, `EstudioEmision.astro` +
  `estudio.ts`) ya es un estudio con pared de espuma, piloto «En el aire»,
  reloj de 7 segmentos (`src/lib/radio/reloj.ts`), vúmetros de aguja que miden
  el sonido real (`src/lib/radio/vumetro.ts`), teclas y cinta. El archivo debe
  ser el mismo mundo.
- El audio se pide por `/podcast-download/<id>/<slug>.mp3`. Esa ruta redirige al
  MP3 de cms y **cuenta la escucha**.
- La radio en directo de la barra de abajo y una emisión nunca suenan a la vez
  (`src/lib/radioStore.ts`: `radioSuena`, `setRadioState`, `alCambiarLaRadio`).
- La web usa el ClientRouter de Astro: el `<audio>` llega a la página nueva
  inerte (ver las notas de `estudio.ts`).
- **CSP:** el atributo `style` sí se admite (`astro.config.mjs`: `'unsafe-inline'`
  solo para atributos); un bloque `<style>` suelto no. Los estilos van en el
  `<style>` del componente, que Astro empaqueta, y lo que cambia se mueve por
  clases o por el CSSOM (`el.style.x = …` desde JS, como hace `estudio.ts`).
- Letras de la casa (`astro.config.mjs`):
  - Playfair Display, para títulos;
  - Merriweather, para el cuerpo;
  - Inter, para la interfaz;
  - IBM Plex Mono, para los rótulos.
- Colores de la ficha (`src/pages/podcast/[slug].astro`):
  - LED del informativo `#ff3d2e`, sobre espuma gris azulada (`#1b222c`, `#10151c`, `#161c25`);
  - LED de la agenda `#ffb020`.
- La página lleva publicidad: raíles desde 1.280 px (`AdRail`) y `AdInlineTodos`
  por debajo. Cloudflare guarda la página 60 s. La lista sale de
  `episodiosPublicos()`.

## Objetivos

1. Que cualquier día se encuentre de un vistazo: un calendario de lunes a
   viernes por mes, con el número del día en grande.
2. Que se vea sin leer qué hubo cada día: luz roja si hubo informativo, ámbar si
   hubo agenda, tecla apagada si no hubo emisión.
3. Que se escuche sin salir: pulsar un día, elegir su programa y que suene en
   la cabina.
4. Que sea espectacular y del mismo mundo que la ficha del estudio, y que se
   vea igual de bien en el móvil.

## Fuera de alcance

- El gestor (cms): ni campos nuevos ni cambios en cómo sube la redacción.
- El feed del podcast, el mapa del sitio, las URL de los episodios y los
  títulos SEO de las fichas. `tituloDePodcast` sigue con la fecha de
  publicación; cambiarla es otro asunto.
- Corregir títulos mal fechados en el gestor. Eso es contenido y lo hace la
  redacción. Aquí solo se muestran bien.
- Un buscador de texto.
- La tira «Informativo del día» dentro de las noticias
  (`src/lib/wordpress/podcastDelDia.ts`). Sigue eligiendo por día de
  publicación: su caché va por día y tocarla es meterse en las noticias.
  Queda anotado como posible paso siguiente (mi decisión).

## Lo que haría que fallara aunque funcione

- Que se pierdan anuncios: los raíles y `AdInlineTodos` se quedan como están.
- Que dejen de contarse las escuchas. El audio se sigue pidiendo por
  `/podcast-download/…`.
- Que Google pierda los enlaces a las 697 fichas.
- Que suenen a la vez la radio en directo y una emisión.
- Que la página pese mucho: nada de librerías nuevas ni imágenes. Todo es CSS,
  SVG y un script pequeño.
- Que un programa salga en un día que no es el suyo, o que un día con emisión
  salga apagado.

## Cómo se construye (enfoques)

1. **Todo el archivo en una página, un mes visible cada vez** (elegido, mi
   decisión: Jorge habló del resultado y me dejó el cómo).
   - El servidor pinta las 21 botoneras con sus enlaces.
   - El dial enseña una y esconde las demás en el navegador.
   - Cambiar de mes no recarga la página, así que el audio sigue sonando.
   - Sin JavaScript se ve el mes del último episodio y el dial sigue
     funcionando: cada mes es un enlace `#2026-11` y el CSS enseña la botonera
     señalada (`:target`). Cada tecla y cada cartucho llevan a su ficha.
     (Cambio del 19-dic, mi decisión: pintar las 22 botoneras una debajo de
     otra hasta que llega el JavaScript haría saltar la página al cargar.)
2. **Una página por mes** (`/podcast/2026/12`), con el dial hecho de enlaces.
   - Da más páginas vistas.
   - Pero corta el audio al cambiar de mes y es más lenta de usar.
   - Descartada.
3. **Un componente de React que pida los meses a una API.**
   - Pesa más.
   - Sin JavaScript no hay nada, y los enlaces no están en el HTML.
   - Descartada.

## El diseño

### La fecha de emisión (confirmada por Jorge el 19-dic: «por el día del título»)

Cada emisión se coloca en su **día de emisión**, que se calcula así:

1. Si el título trae una fecha `dd/mm/aaaa` y esa fecha cae **entre 7 días
   antes y el mismo día** de la publicación (hora de Madrid), vale la del
   título.
2. Si no, vale el día de publicación en hora de Madrid, como hasta ahora.

Así los programas subidos a la mañana siguiente vuelven a su día: el 1-dic
recupera su informativo y el «sábado» 24-oct pasa al viernes 23. Una errata
lejana del título no mueve nada: «14/11» publicado el 14-dic se queda el 14-dic.

Comprobado el 18-dic con los 697 publicados (fechas locales de cms):

- 663 coinciden con la fecha de su título.
- 21 vuelven al día anterior.
- 8 traen una errata lejana en el título, como «19/02/2025» publicado el
  20-may o «16/06/2026» publicado el 16-feb. Se quedan en su día de publicación.
- 5 no traen una fecha legible y se quedan en su día de publicación:
  - «Informativo 14-05-2025»;
  - «22/12-/2025»;
  - «15/05/25»;
  - «13/10/026»;
  - «Agenda Cultural» sin fecha.
- Después de aplicar la regla no queda ningún programa en sábado ni domingo, y
  hay 360 días con emisión. De ellos, 331 tienen informativo y agenda, 25 solo
  informativo, 1 solo agenda y 3 tienen tres programas.
- Repasado el 19-dic con los 695 que tienen audio (los que salen en la web):
  661 coinciden con su título, 21 vuelven al día anterior, 8 traen errata
  lejana y 5 no traen fecha legible. Quedan 360 días con emisión, ninguno en
  fin de semana, y tres días con tres programas (20-may-2025, 24-sep-2025 y
  2-dic-2026).
- El primer programa pasa a ser el **lunes 31-mar-2025** («Informativo
  31/03/2025», publicado el 1-abr). El dial empieza, pues, en **marzo de
  2025**, con un único día encendido.

La regla vive en una función pura, `diaDeEmision(titulo, publicadoEn)`, con
pruebas hechas sobre los casos reales de arriba. La usa el archivo. La ficha la
usa para su línea de fecha visible y para el cartucho «Del mismo día», de modo
que la ficha y el calendario digan lo mismo. Las fechas de publicación
guardadas, el JSON-LD y el feed no cambian.

`diaDeEmision` mira cada programa por separado, sin compararlo con los demás.
Por eso la «Agenda Cultural 02/12/2026» de las 09:44, que seguramente es la del
1-dic, se queda el 2-dic: ese día sale con dos agendas y el 1-dic sin la suya
(mi decisión: no compensa una regla de duplicados por un caso). Si la redacción
corrige ese título a 01/12 en el gestor, la regla la lleva sola a su día.

### La página, de arriba abajo

```
[migas: PORTADA › PODCAST]
EL ARCHIVO SONORO  (h1, Playfair)   ·  «697 emisiones · {horas} horas desde abril de 2025 · Seguir el podcast» (cifras calculadas)
┌──────────────────── la cabina (pared de espuma) ────────────────────┐
│ [reloj LED: VIE 18 DIC 2026]   [vúmetros LED]        [EN EL AIRE]   │
│ [▶ INFORMATIVO  2:06:16]   [▶ AGENDA CULTURAL  14:28]               │
│ [══════ cinta: 0:12:40 ───────●──────────── 2:06:16 ]  Abrir ficha  │
│ [dial ámbar: 2025 abr may jun jul ~ago~ sep … 2026 … dic  │aguja]   │
│ ┌── botonera: Diciembre · 11 días · 21 emisiones ──┐                │
│ │  L    M    X    J    V                           │                │
│ │ [30] [ 1] [ 2] [ 3] [ 4]                          │                │
│ │ [ 7] [ 8] [ 9] [10] [11]                          │                │
│ │ [14] [15] [16] [17] [18·ÚLTIMO]                   │                │
│ │ [21] [22] [23] [24] [25]   ← futuros, planos      │                │
│ │ ▸ La lista del mes (enlaces a cada ficha)         │                │
│ └───────────────────────────────────────────────────┘                │
└───────────────────────────────────────────────────────────────────────┘
[publicidad como hoy]
```

La maqueta aprobada está en
`.superpowers/brainstorm/1544028-1797623155/content/archivo-sonoro-ideas-3.html`
(es local y no está en el repositorio). En ella son reales el aspecto de las
teclas, el dial, el reloj y los cartuchos.

### La botonera (un mes)

- Columnas L M X J V. Las semanas van de lunes a viernes, con los días del mes
  anterior o siguiente atenuados para completar la semana.
- Una tecla por día, con el número en grande (Inter 800, la más gruesa que
  carga la web; cifras tabulares).
  Cada tecla tiene un estado:
  - **Encendida:** hubo emisión. Tapa lechosa con luz detrás y, abajo, una
    barrita por programa: roja el informativo, ámbar la agenda y gris el tipo
    `otro`. Si no hubo uno de los dos, su barrita queda apagada.
  - **Apagada:** día laborable pasado sin emisión. Goma oscura con el número gris.
  - **Plana:** fuera del archivo, después del último episodio o antes del
    primero (marzo de 2025 hasta el 30). Plana y más oscura, sin relieve.
  - **Fuera del mes:** atenuada y sin acción.
- La tecla puesta se ve hundida y con un aro rojo. La del último episodio
  lleva el rótulo «ÚLTIMO».
- Cabecera de la botonera: el nombre del mes (Playfair) y «N días · M emisiones».
- Leyenda debajo: «informativo · agenda · tecla apagada: no hubo emisión».
- Un día de emisión que caiga en sábado o domingo después de aplicar la regla
  de fechas (hoy no queda ninguno): ese mes, la botonera gana la columna que
  haga falta (S o D). No se pierde nunca un programa.
- **La lista del mes:** un `<details>` cerrado bajo cada botonera con todos los
  episodios del mes como enlaces a su ficha. Sirve a los lectores de pantalla,
  a quien no tiene JavaScript y a Google.
- Cada tecla encendida es un `<a href>` a la ficha de su primer programa. Con
  JavaScript, pulsarla pone el día en la cabina en vez de navegar.

### El dial (los meses)

- La escala ámbar retroiluminada de una radio antigua, con marcas finas, los
  meses como frecuencias y el año en Playfair sobre su primer mes.
- Agosto aparece tachado y apagado («agosto de 2025: vacaciones, sin emisión»)
  y no se puede elegir. Un mes sin emisión que no sea agosto se trata igual.
- La aguja roja se desliza al mes elegido, con un pequeño rebote. Con
  «reducir movimiento», salta sin animación.
- En el móvil, el dial se desliza con el dedo y arranca mostrando el mes
  elegido.
- Se puede manejar con el teclado: cada mes es un botón y las flechas cambian
  de mes.
- Al abrir la página queda elegido el mes del último episodio.

### La cabina (lo que suena)

- **Reloj LED** con el día puesto: «VIE 18 DIC 2026». Va en IBM Plex Mono,
  rojo, con resplandor y el rótulo «RADIO ACTUALIDAD · 105.6 FM» debajo.
  Se puede usar el reloj de 7 segmentos de `lib/radio/reloj.ts` para las
  cifras si queda bien; si no, Plex Mono como en la maqueta.
- **Piloto «EN EL AIRE»**: apagado, y encendido solo mientras suena algo, como
  en la ficha.
- **Un cartucho por programa del día**, normalmente dos. Cada uno muestra el
  programa, la duración y un botón de reproducir o pausar. Si un día tiene
  más (dos agendas), salen todos con su título. Si falta uno, su cartucho sale
  desactivado y dice «ese día no hubo».
- **La cinta**: avance de lo que suena, con tiempo pasado y total. Se puede
  saltar pulsando en ella. A su lado, «Abrir la ficha», que lleva a la ficha
  del programa que suena o del primero del día.
- **Vúmetros LED**: dos escaleras de luces (izquierda y derecha) que miden el
  sonido real con la misma regla que la ficha. Sin permiso CORS o sin Web
  Audio se quedan quietas y el sonido no depende de ellas.
- **Pulsar un día no hace sonar nada** (mi decisión). Pone el día en el reloj y
  saca sus cartuchos, que se encienden un momento para invitar a pulsarlos.
  Suena el cartucho que se pulse.
  - Motivo: cada día tiene dos programas y no hay forma de saber cuál quiere el
    oyente.
  - Además, cada audio pedido cuenta como escucha. Si sonara al pulsar el día,
    quien solo curiosea por el calendario inflaría las escuchas.
  - En la maqueta ponía «pulsas el día y suena ahí mismo»; queda así: pulsas el
    día y luego su programa.
- Al cambiar de día mientras suena algo, sigue sonando lo que sonaba.
- Una tecla apagada o plana no hace nada; si se pulsa, no cambia la cabina.
- **«Abrir la ficha» mientras suena** (mi decisión): la ficha sigue por el mismo
  segundo, no desde 0:00.
  - El archivo deja el programa y el segundo en `sessionStorage` al pulsar el
    enlace.
  - La ficha, al cargar, mira si es su programa y arranca ahí.
  - El ClientRouter mantiene el mismo documento, así que el navegador deja
    reproducir sin otro toque. Si aun así lo impide, la ficha se queda
    preparada en ese segundo y la tecla de reproducir sigue ahí.
  - La radio de la barra de abajo no se usa para esto.
- Si el oyente está bajo la botonera en el móvil y pulsa un día, la cabina se
  desplaza a la vista para que los cartuchos sean visibles.
- Se respetan las mismas reglas de audio que en la ficha:
  - el directo y la emisión no suenan a la vez;
  - el ClientRouter deja el `<audio>` inerte;
  - si el audio con permiso falla, se pide sin permiso una vez;
  - se rellena la información de la pantalla de bloqueo del móvil
    (`mediaSession`).

### Enlaces y direcciones

- `/podcast#2026-12-16` abre ese día; `/podcast#2026-12` abre ese mes.
- Al elegir un día o un mes, la dirección se actualiza con
  `history.replaceState`, así el enlace se puede compartir.
- En la ficha, el enlace «PODCAST» de las migas lleva a `/podcast#<su día>`.
- Las anclas viejas `#anio-2025` y `#mes-2025-04` siguen funcionando: llevan
  al primer mes de ese año o a ese mes.

### Móvil, tableta y escritorio

- Las mismas 5 columnas en todas las pantallas. Las teclas encogen y el número
  sigue siendo grande y legible: en 360 px, cada tecla mide unos 58 px.
- La cabina se apila en el móvil: el reloj ocupa una fila, el piloto otra y los
  dos cartuchos van uno al lado del otro.
- Modo oscuro: la cabina ya es oscura. Lo de alrededor sigue el tema de la web.

### Lo que se quita

- La rejilla de meses en tres columnas.
- El mando pegajoso con «Todos / Informativos / Agendas» y los años.
- La cabecera «Lo último».

Las cifras del archivo pasan a una línea bajo el título.

## Pruebas

- Funciones puras con su prueba en `scripts/`, y la prueba añadida a
  `npm run test:unidades`:
  - `diaDeEmision`, con los casos reales de arriba;
  - el armado del mes: semanas de lunes a viernes, estados de las teclas,
    varios programas por día, columna extra para fin de semana, agosto vacío y
    el cambio de mes en hora de Madrid.
- `astro check` y `oxlint` en verde.
- Comprobar en el navegador, en escritorio y en un móvil de 390 px:
  - pulsar días y mover el dial;
  - escuchar y comprobar que la escucha se cuenta;
  - comprobar que el directo se calla;
  - probar sin JavaScript;
  - abrir con `#2026-12-01`, que debe enseñar el informativo subido el 2-dic.
- No se piden audios de `/podcast-download` siguiendo la redirección en las
  pruebas automáticas, porque contarían escuchas.

## Lo que queda al criterio de quien lo construya

- El reparto en ficheros. Una sugerencia:
  - `src/lib/podcast/calendario.ts` para lo puro;
  - un componente `Botonera.astro` y otro `Cabina.astro`;
  - un script `cabina.ts` que reutilice lo de `estudio.ts` que se pueda sacar
    sin romper la ficha.
- Las medidas finas, sombras y animaciones, dentro del aspecto de la maqueta.
- Si el reloj usa los 7 segmentos de la casa o Plex Mono.
- Cómo se comparten los vúmetros con la ficha: sacar a un módulo común o
  copiar lo justo. Sin romper la ficha.
