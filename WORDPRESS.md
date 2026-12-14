# Actualidad Almanzora con WordPress y Astro

El equipo publica en el WordPress habitual. El lector recibe las plantillas de Astro del proyecto almeria24h. Las entradas, las imágenes y los archivos de audio se mantienen en el gestor. El servidor de Astro solo consulta contenido público por HTTP.

## Guía para la redacción

| Para… | En WordPress |
| --- | --- |
| Publicar una noticia | En **Entradas → Añadir entrada**, escribe el titular y el cuerpo con el editor de bloques. Usa el extracto para la entradilla y añade la imagen destacada con su texto alternativo. |
| Aparecer en la sección Noticias | Añade la categoría **Noticias** además del tema y del municipio que correspondan. Una pieza puede aparecer en varias secciones. |
| Elegir la noticia de apertura | Fija una entrada publicada. Para volver a la apertura automática, quita todas las entradas fijas. Si hay varias, Astro elige la más reciente entre las diez que consulta. |
| Publicar una columna o entrevista | Asigna **Opinión** o **Entrevista**. Tienen espacio propio en la portada, igual que **Mancomunidad** y **FESTEJOS**. |
| Incluir declaraciones, fotos, vídeos o documentos | Añade bloques de audio, imagen, vídeo o enlace a un PDF en el cuerpo. Los archivos siguen en la biblioteca de medios. |
| Publicar un informativo | Utiliza el tipo **Podcast** actual con un archivo de audio y una fecha de publicación. Los títulos con «Agenda» o «Informativo» se agrupan por programa. |
| Corregir o programar | Actualiza o programa la entrada en WordPress. Astro utiliza la fecha de publicación y excluye entradas privadas, protegidas, futuras y en borrador. |

Las listas de noticias se guardan en memoria durante 30 segundos, las categorías durante un minuto, los podcasts durante cinco minutos y el índice de entradas durante diez. El primer lector tras el vencimiento puede ver la versión anterior mientras se renueva un listado. Las fichas de noticias consultan de nuevo el gestor al vencer su caché. Los cambios se ven al volver a cargar la página. No hace falta recompilar. El proxy y los plugins de caché del alojamiento pueden añadir demora.

El botón de vista previa de borradores sigue dependiendo de WordPress. Este proyecto sirve únicamente contenido publicado.

## Controles adicionales del escritorio

Las noticias funcionan con la API REST de WordPress. Para gestionar las piezas específicas del rediseño, incluye el complemento opcional [Actualidad Almanzora para Astro](wordpress/almanzora-astro.zip). Está pensado para el escritorio y no carga JavaScript ni estilos en las páginas públicas.

1. Prueba en una copia de WordPress. En **Plugins → Añadir plugin → Subir plugin** selecciona el ZIP y actívalo.
2. En **Portada Astro**, los editores pueden elegir entre las siete maquetas de apertura y ordenar vídeos de YouTube. Para la noticia principal se usa la función de fijar de WordPress.
3. Los administradores pueden cambiar los datos de contacto y gestionar 14 posiciones laterales y 8 centrales de publicidad. Selecciona una o varias imágenes o vídeos de la biblioteca y el destino del enlace. Guarda los cambios.
4. Activa `WORDPRESS_PORTAL=1` en la aplicación de Astro y reinicia el proceso. Se consultará `/wp-json/almanzora/v1/portal`. Todos los campos de este apartado son públicos.

Los anuncios montados con Elementor se deben cargar en los espacios del nuevo diseño. El complemento no importa campañas ni admite código publicitario arbitrario. El visor PDF de la web anterior no forma parte del rediseño. Los PDF se pueden enlazar desde una noticia.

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

El gestor de trabajo es `https://cms.actualidadalmanzora.es`, un servicio de Coolify en galeon (`v23z2qomfrwqlvvjvqm5nja0`). Es una copia del WordPress de producción. El frente de pruebas es `https://almerianoticias24h.es`, la app de Coolify `uxjn9gl4tnhh1ftbykqkgybf`, que lee de ese gestor.

**Qué hay en el gestor.** El tema `almanzora-sin-cabeza` manda cualquier visita pública al frente (`ALMANZORA_FRENTE`). Los únicos que no se redirigen son el escritorio, el acceso, la API, los medios, wp-cron y las descargas del podcast. El plugin `almanzora-astro` añade:

- el campo `almanzora` de cada noticia, con la entradilla, la firma, las relacionadas y el SEO de Rank Math;
- las rutas `almanzora/v1/menu`, `cuadernillos`, `flipbooks` y `vista-previa`;
- el cierre de `/wp/v2/users` a quien no tiene sesión.

El botón «Vista previa» del editor lleva a `{frente}/vista-previa/` con un enlace firmado que vale una hora. Funciona con los borradores y con los cambios de una noticia ya publicada. El gestor firma el enlace con `ALMANZORA_CLAVE` y lo comprueba cuando Astro le pide el borrador. Astro no necesita la clave.

**Desplegar el plugin, el tema y la configuración.** Desde la raíz del repo:

```sh
wordpress/cms/desplegar.sh
```

El script hace esto:

1. Copia el plugin y el tema al contenedor.
2. Comprueba la sintaxis de todo el PHP antes de sustituir nada.
3. Aplica `wordpress/cms/configurar.php` con wp-cli. Este paso es idempotente: activa el plugin y el tema, asigna el menú «Principal», apaga el snippet de Mancomunidad y apaga el mapa de autores.

Después de importar una base nueva hay que volver a ejecutarlo. El compose del servicio está en `wordpress/cms/compose.yaml` y se aplica por la API de Coolify. `wordpress/cms/wp.sh` es el wp-cli del servidor y se instala en `/root/migracion-almanzora/wp.sh`.

**Pruebas.** Si el DNS de tu equipo aún no ve cms, `CMS_IP` fuerza su IP. `CMS_SSH` activa las pruebas que necesitan wp-cli o la base antigua.

```sh
CMS_IP=93.93.117.206 CMS_SSH=galeon npm run test:cms        # el gestor
npm run build && npm run test:wordpress                     # Astro contra un WordPress simulado
FRENTE=https://almerianoticias24h.es CMS_IP=93.93.117.206 CMS_SSH=galeon \
  node --test scripts/probar-frente.mjs                     # el frente de pruebas, en vivo
```

**Variables del frente de pruebas** (en construcción y en ejecución):

| Variable | Valor |
| --- | --- |
| `WORDPRESS_URL` | `https://cms.actualidadalmanzora.es` |
| `WORDPRESS_PORTAL` | `1` |
| `SIN_INDEXAR` | `1`: toda respuesta lleva `X-Robots-Tag: noindex, nofollow`. Se quita el día del cambio |

## Antes de cambiar el tráfico

- Confirma que la portada muestra la última noticia y que fijar, desfijar, editar y retirar una noticia de ensayo actualiza la copia.
- Revisa en móvil y escritorio una noticia antigua sin foto, una con audio, un artículo con varias categorías, una columna con firma y el buscador. Las noticias mantienen `/titular/`. Las secciones anteriores y sus categorías conocidas redirigen a `/seccion/…`.
- Verifica la radio en directo, la reproducción y descarga de podcasts y los identificadores del feed de suscripción. Conserva el complemento de podcasts y las integraciones de autoría que proporcionan los datos en WordPress.
- Comprueba en la copia si algún complemento altera el orden de las noticias. Revisa las URL antiguas que no son entradas, como archivos por fecha, autores, paginación y páginas especiales, antes de retirar Elementor.
- Revisa los anuncios, los textos legales, los datos de contacto y los metadatos de buscadores. La ficha genera sus metadatos desde título, extracto e imagen. El formulario del modo WordPress prepara un correo para que el visitante complete el envío. El antiguo buzón y la analítica de PostgreSQL se desactivan en este modo.
- Conserva el sitio anterior como destino de reversión. Si una comprobación falla, restaura el enrutamiento previo sin sobrescribir las noticias nuevas.

El proyecto incluye el código y una configuración de ejemplo. La instalación del complemento, el cambio de dominios y la retirada de plugins en producción se realizan por separado.
