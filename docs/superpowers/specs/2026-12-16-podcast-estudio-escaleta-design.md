# Fichas de informativo y agenda: el estudio y la escaleta

> **Retirado el 16-dic (17:26).** Jorge no quiere que se analice el audio ni que
> se haga escaleta: «solo quiero un diseño espectacular cuando entramos a cada
> informativo o agenda, quiero un mundo espectacular como si entraras en una
> radio». Se quitó todo lo de la escaleta (trabajador, servicios, metas, prueba)
> y la ficha pasó a ser un estudio entero: pared de espuma con el piloto «En el
> aire», reloj, pecera con el título, micro con el cubo del 105.6 y la mesa con
> dos vúmetros de aguja que miden el sonido real, canales, máster, teclas y
> cinta (`EstudioEmision.astro`, `estudio.ts`, `src/lib/radio/`). La
> transcripción de Groq también se quitó: la de Medios va por OpenRouter a
> través de la web (`/api/gestor/transcribir`). Lo de abajo queda como historia.

Jorge, 16-dic: «cuando entramos en un informativo o agenda, veo pobre el diseño
[…] podemos mejorar espectacularmente el diseño de cada una de las plantillas
internas de cada informativo y de cada agenda, con animaciones SVG, ambiente
profesional de radio o lo que se te ocurra pero más bonito». Ante las dos vías
(solo diseño, o diseño más titulares con su minuto) respondió «hazlo todo».

## Lo que hay

- `/podcast/<slug>`: título, fecha, el reproductor oscuro de las noticias, una
  frase genérica, «Descargar el audio» y el anterior. Mucho hueco vacío.
- Los episodios vienen de la web de siempre SIN texto, resumen ni foto: solo
  título, fecha, duración y el MP3 (MPEG-2 capa III, 96 kbps, 22 050 Hz, CBR,
  con ID3 delante). Informativo: 1 h 30–2 h 15, ~60 MB. Agenda: 10–15 min.
- ~690 episodios, ~710 horas.
- cms tiene la clave de Groq; la web, la de Groq y la de OpenRouter. Ni cms ni
  la web tienen ffmpeg. WP-Cron está apagado en cms y nadie lo lanza.

## Qué se hace

1. **La escaleta** (índice de temas con su minuto) y la **transcripción** de
   cada episodio, generadas solas:
   - Un trabajador en el servidor de la web (solo en producción, con las dos
     claves y el gestor activo) pide a cms el siguiente episodio sin escaleta,
     de más nuevo a más viejo, con turno de 6 h para que dos webs no hagan
     el mismo (ver «Límites de Groq»).
   - Baja el MP3 de cms por trozos de 20 MB cortados en el límite de trama
     MPEG (sin ffmpeg: se leen las cabeceras), los manda a Groq
     (`whisper-large-v3-turbo`, español, `verbose_json`, pistas de topónimos) y
     desplaza los tiempos de cada trozo por las muestras de los anteriores.
   - Quita las alucinaciones conocidas de Whisper (Amara.org y compañía, frases
     con `no_speech_prob` alta y repeticiones).
   - Pide a OpenRouter (el modelo de la casa) los temas en JSON: `t` (segundo de
     la frase donde empieza), `titulo`, `resumen`. Se validan y se ajustan a la
     frase más cercana; nada fuera de la duración ni desordenado.
   - Lo guarda en cms (`_almanzora_escaleta`, `_almanzora_transcripcion`). Los
     metadatos `_almanzora…` no los pisa la pasada desde la original.
   - Fallos: se apuntan en cms; tres fallos y ese episodio se deja. 429 de Groq:
     se espera lo que diga. Tope diario de horas de audio (`ESCALETA_HORAS_DIA`,
     100 por defecto) contra bucles desbocados.
2. **En cms**, en la ficha del episodio: el estado, la escaleta editable
   («mm:ss | título | resumen» por línea), «No mostrar la transcripción» y
   «Volver a generar».
3. **La ficha nueva** (`/podcast/<slug>`):
   - Panel de estudio oscuro con textura de espuma acústica; piloto rojo
     «EN EL AIRE» que se enciende al sonar; **reloj de estudio en SVG**: 60 LED
     de segundos alrededor, arco del avance del episodio con una marca por tema
     y dígitos de siete segmentos (segmentos apagados visibles) con el tiempo de
     emisión. Es la seña de la página.
   - Mandos: escuchar/pausa, ±15 s, velocidad, volumen; línea de tiempo con las
     marcas de los temas y el tema que suena; medidor de nivel de LED movido por
     el sonido real (`AnalyserNode`, mismas reglas que el reproductor de las
     noticias: sin permiso CORS no hay barras, y el sonido nunca depende de
     ellas).
   - **Escaleta** debajo: hora, titular y resumen; el tema que suena se marca
     y se sigue; pulsar uno salta a su minuto. «Índice automático a partir del
     audio».
   - **Transcripción por temas** plegada (`<details>`), con el minuto de cada
     párrafo para saltar. «Transcripción automática: puede contener errores».
   - Agenda cultural con su propio aire: LED ámbar en vez de rojo, panel
     berenjena, «Cartelera» en vez de «Escaleta».
   - Sigue escuchando: el anterior y el siguiente. Descargar el MP3.
   - Descripción para buscadores con los primeros temas.
   - Sin escaleta todavía: la ficha se ve completa sin esa sección.

## Fuera

- Forma de onda «dibujada»: no se inventa un gráfico que parece dato (regla de
  la casa, ver ReproductorAudio.astro).
- Cambiar los episodios de la web de siempre, el feed o el índice del podcast.

## Decisiones mías (Jorge dijo «hazlo todo»)

- El trabajo vive en la web (Node) y no en cms: ahí están las dos claves y se
  prueba con `node --test`; cms solo guarda y reparte.
- Se publica sin revisión previa, con la etiqueta de automático y la ficha de
  cms para corregir u ocultar: con 690 atrasados nadie podría revisar antes.

## Límites de Groq (medidos el 16-dic)

- La cuenta admite **1.800 s de audio por hora** (cabecera
  `x-ratelimit-limit-audio-seconds`) y 100 peticiones por ventana. Un trozo de
  20 MB son ~29 min de audio: con dos trozos así se pasa del tope y Groq pide
  esperar casi una hora.
- Por eso los trozos se cortan también por tiempo (15 min, `ESCALETA_TROZO_S`) y,
  cuando Groq pide esperar, el trabajador espera y repite el mismo trozo sin
  tirar lo hecho (hasta 3 h por espera). Un informativo de hora y media tarda
  unas tres horas; el turno en cms dura 6.
- A ese ritmo salen ~12 h de audio al día: lo nuevo de cada día (~1 h 45) al
  momento y el atraso (~710 h) en unos dos meses, de lo más nuevo a lo más
  viejo. Con una cuenta de pago en Groq iría mucho más deprisa sin tocar nada.
- El trabajador solo baja audio de `https://<cms>/wp-content/uploads/…mp3`, sin
  seguir redirecciones y con tope de bytes leídos.
