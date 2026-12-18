# Actualidad Almanzora con WordPress y Astro

El equipo publica en el WordPress habitual. El lector recibe las plantillas de Astro del proyecto almeria24h. Las entradas, las imágenes y los archivos de audio se mantienen en el gestor. El servidor de Astro solo consulta contenido público por HTTP.

## Guía para la redacción

| Para… | En WordPress |
| --- | --- |
| Publicar una noticia | En **Entradas → Añadir entrada**, escribe el titular y el cuerpo con el editor de bloques. Usa el extracto para la entradilla y añade la imagen destacada con su texto alternativo. |
| Aparecer en la sección Noticias | Añade la categoría **Noticias** además del tema y del municipio que correspondan. Una pieza puede aparecer en varias secciones. |
| Elegir la noticia de apertura | **Almanzora → Portada → Noticia de apertura**: elige una de las 60 primeras de «Entradas → Ordenar» y guarda. La pantalla dice qué noticia abre ahora. «Automática» abre la primera de «Entradas → Ordenar» que no sea de Opinión, Entrevistas ni Mancomunidad (esas van en su bloque). Se guarda como entrada fijada; si alguien fija otra desde el editor, manda la más reciente. |
| Ordenar las noticias | **Entradas → Ordenar** (Post Types Order), como en la web de siempre. La portada y las secciones de la web siguen ese orden; la fecha solo desempata. Una noticia recién publicada sin colocar sube arriba del todo. El teletipo de última hora va siempre por hora, y en las secciones que agrupan por días, meses o años, cada grupo lleva dentro ese orden. |
| Publicar una columna o entrevista | Asigna **Opinión** o **Entrevista**. Tienen espacio propio en la portada, igual que **Mancomunidad** y **FESTEJOS**. |
| Incluir declaraciones, fotos, vídeos o documentos | Añade bloques de audio, imagen, vídeo o enlace a un PDF en el cuerpo. Los archivos siguen en la biblioteca de medios. |
| Publicar un informativo | Utiliza el tipo **Podcast** actual con un archivo de audio y una fecha de publicación. Los títulos con «Agenda» o «Informativo» se agrupan por programa. |
| Firmar una foto | En **Medios**, abre la foto y rellena **Crédito** (sale en la noticia como «Foto: …», detrás del pie) y **Licencia**. Con «Agencia» o «Cedida», pon hasta cuándo vale: la columna «Licencia» de la biblioteca avisa cuando caduca. |
| Describir una foto o transcribir un audio | En la ficha del medio, **Sugerir texto alternativo** escribe una propuesta en «Texto alternativo» y **Transcribir** escribe lo que se oye en «Descripción» (hasta 25 MB; si ya hay descripción, pregunta antes de sustituirla). Las dos lo guardan al momento: revísalo. Cada persona puede pedir 60 por minuto. |
| Subir fotos del móvil | Se suben tal cual. Al subirlas, el gestor las pone derechas y les quita la ubicación GPS y los datos de la cámara. Si una foto lleva GPS y no se puede limpiar (por ejemplo, porque está dañada), no se sube y el gestor lo dice. |
| Corregir o programar | Actualiza o programa la entrada en WordPress. Astro utiliza la fecha de publicación y excluye entradas privadas, protegidas, futuras y en borrador. |

El espacio de Comercial Vera de la portada (debajo de trenes, informativos y radio) no se cambia desde el gestor: es una pieza hecha a medida en `src/components/EscaparateComercialVera.tsx`, con el vídeo, el enlace y los textos en constantes al principio del fichero y las dos imágenes en `public/img/comercial-vera/`. Cambiarlo es cambiar ese fichero y redesplegar la web. Cuenta en las estadísticas de publicidad como el hueco «Escaparate de portada», a nombre de Comercial Vera: una vista cuando el documental está a la vista al menos a la mitad (como los banners) y un clic al ponerlo en marcha o al ir a su web. Su ficha fija está en `escaparates()` (`inc/publicidad.php`) y en `src/data/escaparates.ts`; si cambia el anunciante, hay que cambiar las dos.

Cada noticia lleva arriba el podcast de su mismo día en Madrid: el Informativo si lo hay y, si no, otro episodio de ese día.

Las listas de noticias se guardan en memoria durante 30 segundos, las categorías durante un minuto, los podcasts durante cinco minutos y el índice de entradas durante diez. El primer lector tras el vencimiento puede ver la versión anterior mientras se renueva un listado. Las fichas de noticias consultan de nuevo el gestor al vencer su caché. Los cambios se ven al volver a cargar la página. No hace falta recompilar. El proxy y los plugins de caché del alojamiento pueden añadir demora.

El botón de vista previa de borradores sigue dependiendo de WordPress. Este proyecto sirve únicamente contenido publicado.

## Controles adicionales del escritorio

Las noticias funcionan con la API REST de WordPress. Para gestionar las piezas específicas del rediseño, incluye el complemento opcional [Actualidad Almanzora para Astro](wordpress/almanzora-astro.zip). Está pensado para el escritorio y no carga JavaScript ni estilos en las páginas públicas.

1. Prueba en una copia de WordPress. En **Plugins → Añadir plugin → Subir plugin** selecciona el ZIP y actívalo.
2. En **Portada Astro**, los editores pueden elegir entre las siete maquetas de apertura y ordenar vídeos de YouTube. La noticia principal se elige en la misma pantalla (se guarda como entrada fijada de WordPress).
3. Los administradores pueden cambiar los datos de contacto y gestionar la publicidad. En **Publicidad** sale un mapa con los 22 huecos (14 laterales y 8 centrales) coloreados según su estado. Al pinchar un hueco se abre su editor: cada imagen o vídeo tiene su ficha con la empresa, el enlace, dónde se abre, las fechas y sus vistas y clics del mes y desde que se puso. Las imágenes se añaden arrastrándolas desde el ordenador, eligiendo varias de la biblioteca o pegando un enlace de YouTube. Cada hueco se guarda por separado y la vista previa enseña el fundido o el carrusel antes de guardar. La web no enseña la imagen con su nombre de fichero, sino una copia idéntica en `uploads/piezas/` con un nombre neutro (por ejemplo `8014076de5a2a68c.jpg`), que cms hace sola la primera vez. Así los bloqueadores de anuncios no la quitan por llevar la medida en el nombre (`…_300x600_…`, `…-300x250-…`), que es lo que pasaba con Galasa. No hay que hacer nada al subir: el nombre puede ser cualquiera.
4. Activa `WORDPRESS_PORTAL=1` en la aplicación de Astro y reinicia el proceso. Se consultará `/wp-json/almanzora/v1/portal`. Todos los campos de este apartado son públicos.

Los anuncios montados con Elementor se deben cargar en los espacios del nuevo diseño: el complemento no los importa. El código de una red de anuncios solo lo pueden pegar o cambiar quienes pueden publicar HTML sin filtrar. El visor PDF de la web anterior no forma parte del rediseño. Los PDF se pueden enlazar desde una noticia.

## Desarrollo y comprobaciones

Usa Node.js 24 y ejecuta estos comandos desde la raíz del proyecto.

```sh
npm ci
npm run dev -- --background
npm run astro -- dev status
npm run astro -- dev stop
```

Para compilar, establece `SITE_URL` en el entorno de la terminal o del proceso de compilación. Prueba el resultado con una API simulada y después con el gestor real.

```sh
npm run check
npm run build
npm run test:wordpress
npm start
```

En PowerShell puedes usar `$env:SITE_URL="https://www.actualidadalmanzora.es"` antes de compilar. Con el servidor de producción, usa variables de proceso o `node --env-file=.env servidor.mjs` en lugar de `npm start` si la configuración está en un archivo. Las instrucciones de PostgreSQL del README original corresponden al gestor anterior.

## Despliegue de prueba en Plesk

1. Crea una copia de seguridad de WordPress, incluidos la base de datos y los medios. Mantén el dominio público en su alojamiento actual durante las pruebas.
2. Crea un subdominio de pruebas con HTTPS, por ejemplo `beta.actualidadalmanzora.es`. Protégelo frente al acceso público y la indexación. Comprueba que el servidor admita [Node.js en Plesk](https://docs.plesk.com/en/administrator-documentation/website-management/web-applications/hosting-nodejs-applications/) con Node 24.
3. Configura la raíz de la aplicación en la carpeta del proyecto. Ejecuta `npm ci` con las dependencias de desarrollo y después `npm run build` con `SITE_URL` definido. La raíz de documentos es `dist/client`. Usa `servidor.mjs` como archivo de inicio en la raíz de la aplicación. Si la instalación de Plesk no admite este arranque ESM, usa un proceso Node gestionado con `npm start` y un proxy inverso. Respeta el puerto que le asigne el alojamiento.
4. Establece estas variables. Los dominios de prueba y de CMS son ejemplos, aún sin provisionar.

| Variable | En la prueba | Al cambiar el dominio |
| --- | --- | --- |
| `SITE_URL` durante la compilación | `https://www.actualidadalmanzora.es` como destino canónico | `https://www.actualidadalmanzora.es` |
| `WORDPRESS_URL` al arrancar | `https://www.actualidadalmanzora.es` o la copia de pruebas | Origen de WordPress, por ejemplo `https://cms.actualidadalmanzora.es` |
| `WORDPRESS_PORTAL` | Omitir hasta instalar el complemento | `1` si está activo |
| `TZ` | `Europe/Madrid` | `Europe/Madrid` |

La variable `WORDPRESS_URL` apunta al sitio WordPress, sin añadir `/wp-json`. Cuando `www` sirva Astro, debe existir un origen de WordPress independiente. Una configuración que devuelva la petición REST al mismo Astro dejaría el sitio sin contenido. Conserva el acceso a la biblioteca histórica en `/wp-content/uploads/` mediante el alojamiento o el proxy y verifica los enlaces internos, las imágenes y las descargas tras cualquier cambio de dominio.

## Frente de pruebas y despliegue de cms

El gestor es `https://cms.actualidadalmanzora.es` y la web, `https://www.actualidadalmanzora.es`: un servicio y una app de Coolify en el servidor definitivo desde el 17-dic-2026 (ver `docs/servidor-nuevo.md`). Los dos son producción.

**Qué hay en el gestor.** El tema `almanzora-sin-cabeza` manda cualquier visita pública al frente (`ALMANZORA_FRENTE`). Los únicos que no se redirigen son el escritorio, el acceso, la API, los medios, wp-cron y las descargas del podcast. El plugin `almanzora-astro` añade:

- el campo `almanzora` de cada noticia, con la entradilla, la firma, las relacionadas y el SEO de Rank Math;
- las rutas `almanzora/v1/menu`, `cuadernillos`, `flipbooks`, `vista-previa` y `portal`;
- `POST almanzora/v1/estadisticas`, por donde Astro manda las visitas con la clave;
- `POST almanzora/v1/contacto`, por donde Astro manda los mensajes del formulario con la clave;
- `GET` y `POST almanzora/v1/asistente`, la caché del asistente de los lectores, también con la clave. La llave lleva una huella del texto: si la redacción corrige una noticia, su explicación y sus traducciones se rehacen. Lo que lleva un año sin escribirse se borra;
- `POST almanzora/v1/medios/<id>/alt` y `…/transcripcion`, los botones de la biblioteca de medios, para quien puede editar ese medio. Los dos los hace Astro con su clave de OpenRouter: el texto alternativo (`POST /api/gestor/alt`, con una copia de la foto a 768 px) y la transcripción (`POST /api/gestor/transcribir`, con la dirección del audio). El gestor llama con `ALMANZORA_CLAVE_GESTOR`, que Coolify genera en el servicio de cms y que la web lleva igual; es distinta de `ALMANZORA_CLAVE`, la de la web hacia el gestor;
- el cierre de `/wp/v2/users` a quien no tiene sesión.
- el atajo `[aal_flipbook id="N"]` (y su alias `[actualidad_flipbook]`) cambiado por una tarjeta del PDF con la clase `almanzora-flipbook`. Astro la convierte en el libro que pasa páginas (ver «Libros de las ferias» más abajo).
- el permiso para que la web pida los audios (`Access-Control-Allow-Origin: *`) en las descargas del podcast. Los ficheros de audio lo llevan desde el Apache (`zz-almanzora-audios.conf` en `wordpress/cms/compose.yaml`). Sin él, el reproductor de la web no oye los audios de cms y no suena nada.

**Libros de las ferias (flipbooks).** Para poner el libro en una página se pega su atajo, `[aal_flipbook id="N"]`, en un bloque «Código corto» o «HTML personalizado»; el número está en «Flipbooks». El visor del plugin no puede funcionar en Astro (carga PDF.js y StPageFlip de otros dominios que la política de contenido no deja), así que el gestor deja la tarjeta del PDF y Astro monta su propio visor, el mismo aspecto y los mismos ajustes que el del plugin (`src/lib/flipbook/`, `src/styles/flipbook.css`). El libro se carga al acercarse a él y pide el PDF a trozos por `/pdf/<año>/<mes>/<fichero>.pdf`, que lo trae de la biblioteca de cms: así un cuadernillo de 50 MB no se baja entero. Solo valen PDF de la biblioteca; un libro protegido con contraseña, sin PDF o que no existe no pinta nada. Si algo falla, queda la tarjeta con el enlace al PDF. La conversión de páginas de Elementor deja el atajo en su sitio. En una página con libro, debajo del título va solo el libro: la portada del cuadernillo (que es su primera página) no se pinta encima, aunque sigue saliendo al compartir la página. Desde el 16-dic los diez cuadernillos de 2026 tienen su libro y su página lleva su atajo.

**El menú «Almanzora» del escritorio** tiene cinco pantallas:

| Pantalla | Quién la ve | Qué hace |
| --- | --- | --- |
| Portada | editores | Noticia de apertura, estilo de la portada y vídeos |
| Ajustes | administradores | Logo, tiempo, datos públicos, contacto, datos legales y vídeos de la portada. Un campo vacío vuelve al valor de fábrica de la web |
| Publicidad | administradores | Mapa de los 22 huecos con su estado y sus empresas. En cada hueco, hasta 20 imágenes o vídeos, cada uno con su ficha: empresa, enlace (una web con `https://`, una página del periódico con `/`, como `/marau-9-aniversario`, o «Sin enlace»), cómo se abre, fechas, activa y sus vistas y clics. Las grandes pasan con fundido y las pequeñas en carrusel, con su velocidad; vista previa antes de guardar. Las cifras se cuentan por imagen y por empresa. El código de una red de anuncios solo lo ve y lo guarda quien puede publicar HTML sin filtrar |
| Estadísticas | editores | Visitas, lo más leído, procedencia y publicidad por anunciante y hueco, con descarga en CSV |
| Mensajes | editores | Lo que llega por el formulario de contacto, con su estado (nuevo, en curso, cerrado o descartado) y una nota interna. No se pueden crear a mano |

**Mensajes del formulario.** Astro guarda cada mensaje en «Mensajes» y el gestor avisa por correo según de qué se trate: «Quiero anunciarme» a `publicidad@grupoactualidadalmanzora.com`; «Tengo una noticia» y «Nota de prensa o convocatoria» a `redaccion@grupoactualidadalmanzora.com`; y todos, con copia a `actualidadalmanzora@gmail.com`. Las tres direcciones se cambian en Ajustes → «Mensajes del formulario» y no salen en la web. Responder a ese correo contesta al lector. Lo que se escribe directamente a `redaccion@actualidadalmanzora.es` llega a los mismos tres buzones: lo reenvía Cloudflare (ver `cloudflare/reenvio-redaccion.js`). Si el gestor no contesta en 10 s, el lector ve que escriba al correo de la redacción y el mensaje entero queda en el registro de Astro (`[contacto] NO SE PUDO GUARDAR`). En cms los correos no salen (`WPMS_DO_NOT_SEND`), así que allí los mensajes solo se ven en el escritorio.

El correo sale por Resend: los avisos del formulario de contacto (a la dirección de Ajustes o, si no hay, a la de redacción; responder contesta al lector) y los de WordPress, como las contraseñas de la redacción. Lo envía WP Mail SMTP con los valores de `inc/correo.php`: el SMTP de Resend y el remitente `web@actualidadalmanzora.es`, que no tiene buzón. La clave está en Coolify, en la variable `RESEND_API_KEY` del servicio de cms; sin ella no sale nada nuevo y vale lo que diga la pantalla de WP Mail SMTP. El dominio está verificado en Resend (región de Irlanda) con sus registros en Cloudflare (`resend._domainkey`, `send`, `rsend`). Desde el 17 de diciembre el dominio no tiene MX (no recibe correo), su SPF es `v=spf1 -all` (Resend envía desde `send.`) y `_dmarc` es `v=DMARC1; p=none`.

Las estadísticas no usan cookies. Astro junta las visitas y las manda en lotes, como mucho uno cada dos segundos y más espaciados si el gestor falla. El gestor guarda un visitante cifrado con una sal que cambia cada día y se borra a la semana; la sesión del navegador se cifra con la misma sal y se corta a medianoche. Así una persona no se puede seguir de un día a otro. El anunciante de cada impresión sale de la campaña del hueco, no de lo que diga el navegador. Visitas y sesiones se borran a los 400 días; la publicidad, a los 800.

Las visitas del 18 de octubre al 17 de diciembre de 2026 vienen de la estadística de la web antigua (Independent Analytics), importadas el 17 de diciembre a las mismas tablas. Son visitas y sesiones como las demás, con tres diferencias: no traen hasta dónde se leyó (la pantalla enseña «—» si nadie lo midió en el periodo) ni el idioma, y su tiempo de lectura solo existe cuando el lector abrió otra página después. Antes del 18 de octubre no hay datos: en 90 y 365 días esos días salen a cero.

**Portada, ajustes y publicidad entre gestores.** `wp almanzora portal exportar > portal.json` saca las tres cosas en JSON. `wp almanzora portal importar portal.json` (o `-` para leerlo de la entrada) las escribe. Los ajustes se mezclan con los que haya; los vídeos y las campañas se sustituyen. Para traerlos de la base Postgres antigua:

```sh
ssh galeon 'docker exec -i vodcs07vf0l4suoriusvgjis sh -c '\''psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'\''' < wordpress/cms/portal-desde-postgres.sql \
  | ssh galeon '/root/migracion-almanzora/wp.sh almanzora portal importar -'
```

El botón «Vista previa» del editor lleva a `{frente}/vista-previa/` con un enlace firmado que vale una hora. Funciona con los borradores y con los cambios de una noticia ya publicada. El gestor firma el enlace con un secreto propio, sacado de las sales de wp-config, y lo comprueba cuando Astro le pide el borrador. Astro no conoce ese secreto: su `ALMANZORA_CLAVE` solo le sirve para escribir estadísticas.

**Desplegar el plugin, el tema y la configuración.** Desde la raíz del repo:

```sh
wordpress/cms/desplegar.sh
```

El script hace esto:

1. Copia el plugin y el tema al contenedor.
2. Comprueba la sintaxis de todo el PHP antes de sustituir nada.
3. Pone al día la configuración de Apache (`wordpress/cms/apache/`), la comprueba antes de recargar y le da la copia nueva a Coolify, que es la que pone si se redespliega el servicio.
4. Aplica `wordpress/cms/configurar.php` con wp-cli. Este paso es idempotente: activa el plugin y el tema, asigna el menú «Principal», apaga el snippet de Mancomunidad, apaga el mapa de autores, crea o pone al día las tablas del plugin (estadísticas y caché del asistente) y desactiva los plugins que sobran (ver «Plugins»).

**Plugins.** `configurar.php` desactiva los que sobran con Astro delante, pero no los borra: para volver atrás basta con activarlos. Si alguno no está instalado, lo dice y sigue.

| Plugin | Qué pasa con él |
| --- | --- |
| Elementor, PRO Elements y Anywhere Elementor | Se desactivan. Las páginas especiales ya son bloques (`wp almanzora paginas convertir`) y lo demás lo pinta Astro. Sus datos (`_elementor_data`) se quedan en la base. |
| Post Grid Ultra | Se desactiva: era la rejilla de Elementor. |
| Independent Analytics Pro | Se desactiva: las visitas las cuenta el plugin `almanzora-astro` desde el frente. |
| Code Snippets y Code Snippets Pro | Se desactivan con sus snippets. El podcast del día y las relacionadas los pinta Astro; el estilo del lateral de ACF lo carga el plugin (`escritorio.css`) en el editor; el CORS de los PDF solo servía al visor de Elementor. |
| CookieYes, WP Rocket y GeneratePress Pro | Se desactivan si están activos. En cms ya estaban apagados y WP Rocket ni siquiera está copiado. |
| ACF, PublishPress Authors y Post Types Order | Se quedan: dan los campos, las firmas y el orden de las noticias. |
| Seriously Simple Podcasting y Seriously Simple Stats | Se quedan: los podcasts y sus descargas. |
| Rank Math | Se queda: títulos y descripciones para buscadores. |
| Rank Math Pro | Se desactiva (17-dic-2026): el mapa de Google News lo hace la web y lo demás no se usaba. |
| WP Mail SMTP Pro, Imagify y Duplicate Post | Se quedan: el correo, las imágenes y duplicar entradas. |
| Cuadernillos (`aa-ediciones-especiales`) y flipbooks | Se quedan: la redacción los edita y la API los lee. |
| Solid Security Pro | Se desactiva (17-dic-2026): ver «Seguridad». |
| `almanzora-astro` | Se queda: es el nuestro. |

**Aviso de cookies (D9).** La web no pone cookies, así que no lleva aviso. Si algún día se pega en «Publicidad» un código de red que las ponga (AdSense y otras redes), antes de activarlo hay que añadir un aviso propio y ligero en Astro que solo aparezca en ese caso. La pantalla lo recuerda junto al campo del código.

**Seguridad.** Sin plugin de seguridad desde el 17-dic-2026. Lo que hacía Solid Security lo hacen ahora:

- la entrada: Cloudflare Access, con código al correo, y la comprobación del pase en WordPress (`inc/acceso.php`). Nadie llega a `wp-login.php` a probar contraseñas;
- lo que no se sirve nunca: `wordpress/cms/apache/zz-almanzora-audios.conf` impide ejecutar PHP dentro de `wp-content` (sobre todo en `uploads`, que es pública) y cierra `wp-config.php`, `xmlrpc.php`, el instalador y los ficheros internos;
- XML-RPC sin métodos y el editor de código del escritorio apagado: `inc/seguridad.php`.

Lo que ya no hay es quien avise de un fallo conocido en un plugin: hay que tenerlos al día. El plugin sigue en el disco, desactivado, y sus tablas (`itsec_*`) en la base.

Después de importar una base nueva hay que volver a ejecutarlo. Justo después, `wp.sh almanzora paginas convertir --guardar` pasa a bloques las páginas especiales de Elementor (ferias y fiestas con su libro, su PDF o su vídeo, y el índice de cuadernillos). Sin `--guardar` solo dice qué haría con cada página. Deja una revisión y no borra los datos de Elementor: para volver atrás basta con poner otra vez `_elementor_edit_mode = builder` en la página. Las secciones y la portada no se convierten: Astro ya las pinta por su cuenta. El compose del servicio está en `wordpress/cms/compose.yaml` y se aplica por la API de Coolify. `wordpress/cms/wp.sh` es el wp-cli del servidor y se instala en `/root/migracion-almanzora/wp.sh`.

**Pruebas.** Si el DNS de tu equipo aún no ve cms, `CMS_IP` fuerza su IP. `CMS_SSH` activa las pruebas que necesitan wp-cli y `POSTGRES_SSH`, la de la base antigua. La prueba del formulario del frente deja un mensaje en «Mensajes» y lo borra al terminar. Si el gestor ya no es cms, se salta, para no escribir a la redacción.

```sh
CMS_SSH=almanzora npm run test:cms                           # el gestor
npm run build && npm run test:wordpress                     # Astro contra un WordPress simulado
CMS_SSH=almanzora node --test scripts/probar-frente.mjs      # la web pública, en vivo
```

**Variables del frente de pruebas** (en construcción y en ejecución):

| Variable | Valor |
| --- | --- |
| `WORDPRESS_URL` | `https://cms.actualidadalmanzora.es` |
| `WORDPRESS_PORTAL` | `1` |
| `SIN_INDEXAR` | `1`: toda respuesta lleva `X-Robots-Tag: noindex, nofollow`. Se quita el día del cambio |
| `ALMANZORA_CLAVE` | La misma que la del gestor (`SERVICE_PASSWORD_64_ALMANZORA` del servicio). Sin ella, el frente no cuenta visitas |

## Traer lo nuevo de la web de siempre

Mientras la redacción siga publicando en actualidadalmanzora.es, cms se pone al día con:

```sh
node wordpress/cms/traer-del-original.mjs --lote /tmp/lote.json --simular                     # probar sin guardar
node wordpress/cms/traer-del-original.mjs --lote /tmp/lote.json --copia --ficheros --aplicar  # de verdad
```

- Trae noticias, podcasts (informativos y agenda cultural), fotos, audios, páginas y cuadernillos cambiados desde la última vez (`wp almanzora original desde`), y el orden de «Entradas → Ordenar» de todo lo publicado. Lo borrado del todo en el original va a la papelera de cms; si fueran más de 25, no se tira nada y se avisa.
- Del original solo lee (consultas SELECT y un tar a la salida). `--copia` guarda antes la base de cms en `/root/migracion-almanzora/db/cms-antes-de-traer-<fecha>.sql.gz` en galeon.
- Hasta el ID 23661 (la copia del 14-dic) cada pieza tiene el mismo número en los dos; lo posterior entra con un número nuevo de cms y se apunta su origen en `_almanzora_origen`, así que repetir no duplica.
- `--ficheros` compara las carpetas de mes de las fotos y audios del lote en las dos webs y copia lo que falta en cms o tiene otro tamaño, sea de cuando sea.
- No pisa lo que cms ha cambiado por su cuenta: las páginas convertidas a bloques, lo editado en cms después que en el original (sale en «saltadas» en todas las pasadas, no solo en la primera), los datos de medios (`almanzora_*`) y el texto alternativo si el original no trae ninguno.
- No trae comentarios, usuarios nuevos ni ajustes. El día del cambio se pasa una última vez con la redacción ya parada.

## Antes de cambiar el tráfico

La mudanza al servidor definitivo y el día del cambio, paso a paso, están en `docs/servidor-nuevo.md`.

- Confirma que la portada muestra la última noticia y que fijar, desfijar, editar y retirar una noticia de ensayo actualiza la copia.
- Revisa en móvil y escritorio una noticia antigua sin foto, una con audio, un artículo con varias categorías, una columna con firma y el buscador. Las noticias mantienen `/titular/`. Las secciones anteriores y sus categorías conocidas redirigen a `/seccion/…`.
- Verifica la radio en directo, la reproducción y descarga de podcasts y los identificadores del feed de suscripción. Conserva el complemento de podcasts y las integraciones de autoría que proporcionan los datos en WordPress.
- Comprueba en la copia si algún complemento altera el orden de las noticias. Revisa las URL antiguas que no son entradas, como archivos por fecha, autores, paginación y páginas especiales, antes de retirar Elementor.
- Revisa los anuncios, los textos legales, los datos de contacto y los metadatos de buscadores. La ficha genera sus metadatos desde título, extracto e imagen. El formulario del modo WordPress guarda en «Mensajes» del gestor y avisa por correo; con el gestor de producción, comprueba que el aviso llega. La analítica va a las tablas del plugin.
- El gestor va detrás de Cloudflare Access (17-dic; `docs/servidor-nuevo.md`, «Puertos y entradas»). Cloudflare corta las peticiones a los 100 s y las subidas de más de 100 MB; WordPress avisa desde 99.
- Rank Math tiene «Instant Indexing» encendido para entradas y páginas: al guardar, avisa a IndexNow con la dirección de WordPress, que en cms no es la que ven los lectores. Antes del cambio hay que apagarlo o hacer que avise con la dirección del frente. La conversión de páginas ya lo esquiva.
- Conserva el sitio anterior como destino de reversión. Si una comprobación falla, restaura el enrutamiento previo sin sobrescribir las noticias nuevas.

El proyecto incluye el código y una configuración de ejemplo. La instalación del complemento, el cambio de dominios y la retirada de plugins en producción se realizan por separado.
