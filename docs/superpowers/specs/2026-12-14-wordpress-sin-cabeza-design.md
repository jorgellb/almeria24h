# Actualidad Almanzora: Astro delante y WordPress como único gestor

Diseño, 14 de diciembre de 2026. Rama `wordpress-sin-cabeza` (sale de `codex/wordpress-astro`, 1c095b0).

## Intención

Hoy hay dos sistemas para un mismo periódico:

- **El WordPress de Plesk** (`www.actualidadalmanzora.es`). La redacción publica aquí a diario: 1.749 noticias y 689 podcasts, unos 36 al mes.
- **La web de Astro con su propia base Postgres** (`almerianoticias24h.es`, en galeon). Tiene su propio panel. Su contenido se importó de WordPress el 13 de agosto y no ha cambiado desde entonces.

Jorge quiere un solo gestor. La redacción y la dirección trabajan en WordPress. Los lectores ven la web de Astro, que lee de WordPress. Postgres, el panel propio de Astro y el Plesk desaparecen. Todo lo que hoy hace el panel de Astro pasa a WordPress mediante plugins (decisión de Jorge).

## Objetivos

- La redacción sigue trabajando como hoy en el escritorio de WordPress: editor de bloques, podcasts con Seriously Simple Podcasting, cuadernillos y flipbooks.
- `www.actualidadalmanzora.es` la sirve Astro, que lee de `cms.actualidadalmanzora.es` por la API REST.
- Ninguna dirección que hoy funcione deja de funcionar:
  - las noticias `/<slug>/`, las categorías y los municipios;
  - el feed de podcast `/feed/podcast/`;
  - las descargas de audio y los PDF;
  - `/wp-content/uploads/...`.
- La publicidad funciona completa y con estadísticas de impresiones y clics por hueco y anunciante, que es lo que se enseña a los anunciantes.
- Todo corre en un solo servidor (galeon, con Coolify): sin Postgres y, al final, sin Plesk.

## Lo que no se hace

- Rediseñar la web: el diseño de Astro ya existe.
- Migrar comentarios: no hay ninguno.
- Crear un boletín por correo.

## Cosas que contarían como fracaso aunque todo funcione

- Perder una sola noticia, podcast o foto en el cambio, o que la redacción tenga que repetir trabajo.
- Que la web se caiga el día del cambio o que Google o los oyentes del podcast se encuentren enlaces rotos.
- Que el escritorio de WordPress quede más expuesto que hoy.
- Depender de plugins que solo funcionan cuando WordPress pinta la web.
- Que la tienda Oveja Bohemia, que comparte galeon, se resienta.

## Restricciones

- **galeon:** 8 GB de memoria y 4 núcleos, compartido con la tienda, que va primero. La copia de WordPress con su MariaDB usa unos 600 MB.
- **Disco:** 34 GB de medios, de los que 31 son 788 MP3. galeon tiene 118 GB libres.
- **Versiones** (las mismas que en producción): WordPress 7.2, PHP 8.5, MariaDB 12.3.
- **Licencias Pro:** WP Rocket, Rank Math Pro, Solid/iThemes Security Pro, Code Snippets Pro, Independent Analytics Pro y WP Mail SMTP Pro van ligadas al dominio. El diseño no depende de ninguna (decisión mía): el soporte «sin cabeza» de Rank Math está en la versión gratuita, Astro genera sus propios mapas del sitio (también el de noticias) y el envío por Gmail está en la versión gratuita de WP Mail SMTP. Si una licencia se puede pasar a cms, mejor, pero no hace falta.
- **El cambio necesita una pasada final**, porque la redacción publica todos los días.
- **El DNS de `actualidadalmanzora.es` está en IONOS**, y el de `almerianoticias24h.es` en GoDaddy. Ninguno de los dos pasa por Cloudflare (ver D11).
- **Lo que hace el Plesk, comprobado el 14-dic:** solo sirve este sitio. No guarda correo: los buzones están en IONOS (MX `mx00/mx01.ionos.de`, SPF de IONOS), y WordPress envía por una cuenta de Gmail (WP Mail SMTP, envío «Gmail» con OAuth). Los MP3 de los informativos los sube la redacción desde el escritorio (`async-upload.php`); no hay FTP ni procesos automáticos. Al cambiar el DNS hay que conservar los registros MX y TXT.
- **Estadísticas de descargas del podcast:** Seriously Simple Stats está en uso (11.969 descargas registradas, 939 en los últimos 30 días) y se conservan.

## Estado de partida (14-dic)

### Gestor en galeon

- Copia de producción funcionando en `https://cms.actualidadalmanzora.es`: servicio de Coolify `cms-actualidadalmanzora` (`v23z2qomfrwqlvvjvqm5nja0`), con `wordpress:php8.5-apache` y `mariadb:12.3`.
- La dirección del gestor es cms. Fotos y audios apuntan a `cms/wp-content`; los enlaces entre noticias siguen apuntando a www.
- Está en modo copia: sin cron, sin correo (`WPMS_DO_NOT_SEND`) y sin indexar.
- La copia intacta del Plesk se guarda en `galeon:/root/migracion-almanzora/`.

### Inventarios

Los inventarios completos están en `docs/superpowers/specs/inventario-wordpress-2026-12-14.md` y `inventario-astro-2026-12-14.md`. Lo que importa para este diseño:

- **WordPress:**
  - Los campos ACF no salen en REST: entradilla de portada y de noticia, entrevistado, firma, autor de opinión, relacionadas, respuesta a noticia y titular de actividades.
  - Los cuadernillos (`aa_edicion`) y los flipbooks (`aal_flipbook`) tampoco salen en REST.
  - La portada, las secciones y unas 12 páginas especiales de 2026 (ferias y fiestas) están hechas con Elementor.
  - La publicidad son 14 plantillas de Elementor en dos barras laterales.
  - El snippet «Mancomunidad» mete HTML en el título que devuelve REST.
  - Los snippets «Podcast automático» (el podcast del día dentro de cada noticia) y «relacionadas» pintan en el tema.
- **Astro** (rama `codex/wordpress-astro`):
  - Ya lee de WordPress las noticias, las categorías, la apertura (entrada fijada), los vídeos, los podcasts, la búsqueda, el mapa del sitio y los usuarios.
  - Lleva a medias la publicidad (sin código HTML de redes, sin rotación ni encendido) y los ajustes (7 de 16).
  - Pierde las estadísticas, el contacto (pasa a `mailto:`), la caché del asistente de IA, la transcripción, el texto alternativo con IA, las herramientas de medios, las relacionadas elegidas a mano y el SEO por noticia.
  - No le afectan la voz, la radio, el tiempo, la agenda ni el agente comercial.
- **Postgres:** no tiene nada propio que haya que llevarse. Las 1.507 entradas son la importación del 13 de agosto y nunca se editaron. Solo hay 1 mensaje de contacto.

## Enfoques considerados

- **A. Un plugin propio «Almanzora» más plugins conocidos solo donde funcionan sin tema.**
  - ACF, Seriously Simple Podcasting, Rank Math y PublishPress Authors se quedan, porque dan sus datos por REST.
  - Lo propio del periódico va al plugin propio, con sus pantallas en el escritorio de WordPress.
  - **Elegido por Jorge el 14-dic.**
- **B. Un plugin de terceros por función** (Contact Form 7, Advanced Ads, un plugin de estadísticas…). Es menos código propio, pero la mayoría pintan en el tema y no funcionan cuando la página la pinta Astro. Publicidad y estadísticas se quedarían cojas, con más licencias y más actualizaciones ajenas. Descartado.

## Diseño

### Piezas y direcciones

| Dirección | Qué es |
|---|---|
| `cms.actualidadalmanzora.es` | WordPress: `wp-admin` para la redacción, REST de solo lectura con lo publicado, medios en `/wp-content/uploads/`. |
| `www.actualidadalmanzora.es` | Astro (la app `almeria24h` de Coolify) con `WORDPRESS_URL=https://cms.actualidadalmanzora.es` y `WORDPRESS_PORTAL=1`. |
| `actualidadalmanzora.es` | 301 a www. |
| `almerianoticias24h.es` | Ver la decisión D8. |

### Tema «sin cabeza» en el gestor (decisión mía)

Un tema mínimo propio sustituye a GeneratePress. Hace tres cosas:

1. Registra las ubicaciones de menú.
2. Cualquier visita a una página pública de cms (`/<slug>/`, `/category/...`, la portada) recibe un 301 a su equivalente en www.
3. No toca `wp-admin`, `wp-login.php`, `wp-json`, `wp-content`, `wp-cron.php` ni `/podcast-download/`. El feed `/feed/podcast/` sigue la regla general: 301 a la misma ruta en www.

Así no hay contenido duplicado y todo enlace que comparta WordPress acaba en Astro.

### Lo que el gestor publica para Astro

- **Campos ACF:** el plugin los publica en un campo propio `almanzora` de cada noticia, con la forma exacta que usa Astro: entradilla, firma, relacionadas (813 noticias las tienen), entrevistado y SEO. No se abren los grupos de ACF enteros (ajuste del 14-dic al preparar la fase 1: contrato estable y solo lo público).
- **Tipos de contenido:** `aa_edicion` (con `aa_coleccion`) y `aal_flipbook` salen en REST, con sus PDF y portadas.
- **Menú «Principal»:** un endpoint público de solo lectura del plugin. El de WordPress exige sesión. El orden y la visibilidad se editan en *Apariencia → Menús*, y deja de estar fijado en el código de Astro.
- **SEO por noticia:** el campo `almanzora.seo` lleva el título, la descripción y el `noindex` que la redacción pone en Rank Math (unas 30 noticias), con sus variables ya resueltas por Rank Math. No hace falta su modo «sin cabeza» ni una petición más por noticia. El canónico lo pone siempre Astro (ninguna noticia lo personaliza). Las relacionadas salen del campo ACF.
- **Títulos limpios:** el snippet de Mancomunidad se retira, y Astro pinta la etiqueta a partir de la categoría.
- **Usuarios:** se cierra `/wp/v2/users` a quien no tenga sesión. Astro saca las firmas de PublishPress Authors y de ACF.

### Plugin «Almanzora»

Es el plugin de la rama (`wordpress/almanzora-astro`), ampliado y dividido en módulos, cada uno con su pantalla en el escritorio:

1. **Portal y ajustes.** Las 16 claves de ajustes:
   - logo;
   - municipio del tiempo;
   - estilo y color de portada;
   - director, descripción y frecuencia;
   - contacto;
   - datos registrales y revisión legal.

   Más los vídeos de portada. Endpoint público `/almanzora/v1/portal`.
2. **Publicidad.** 22 huecos (`izq-1..7`, `der-1..7`, `centro-1..8`). Cada uno lleva:
   - anunciante;
   - creatividades de la biblioteca (imagen o vídeo) o código HTML de una red;
   - destino;
   - nueva pestaña;
   - rotación;
   - activo;
   - fechas de inicio y fin.

   Va dentro del endpoint del portal.
3. **Estadísticas.** Es el sistema actual de Astro (`src/lib/stats`) pasado a tablas propias de WordPress:
   - sin cookies;
   - sal diaria;
   - vistas, sesiones, tiempo y profundidad de lectura;
   - impresiones y clics por hueco;
   - retención de 400 y 800 días.

   Panel en el escritorio con las visitas por día, lo más leído, la procedencia y la publicidad por anunciante, que se puede exportar.
4. **Contacto.** Los mensajes se guardan como un tipo privado «Mensajes», con estado y nota, y se avisa por correo a la redacción.
5. **Caché del asistente de IA.** Guarda los resúmenes fáciles y las traducciones que genera Astro, para no volver a pagarlos.
6. **Medios.** Según lo que se decida en D5 y D6:
   - botón «Transcribir» en los audios, con Whisper en Groq;
   - botón «Sugerir texto alternativo» en las imágenes;
   - quitar el GPS y el EXIF al subir;
   - campos de crédito y licencia.

### Cómo escribe Astro en WordPress (decisión mía)

Los lectores nunca hablan directamente con cms. Las estadísticas, el contacto y la caché siguen entrando por las rutas de Astro (`/api/stats/registro`, `/api/contacto`, `/api/asistente`), que guardan las defensas actuales: el señuelo antirrobots, el límite de peticiones y el país sacado de las cabeceras del proxy. Desde el servidor, Astro llama al plugin con una clave compartida (`ALMANZORA_CLAVE`), que exigen todos los endpoints de escritura.

Así no hace falta abrir CORS en el gestor, y el plugin sabe que los datos le llegan de Astro. Las claves de OpenRouter y de Groq se quedan en Astro, salvo la de transcripción, que va en WordPress si D5 sale sí.

### Vista previa de borradores (decisión mía)

El botón «Vista previa» de WordPress lleva a una ruta de Astro (`/vista-previa`) con un token firmado que caduca en una hora. Astro pasa el token al plugin, que lo comprueba y devuelve el borrador; Astro lo pinta sin caché y con `noindex`. No hace falta ninguna cuenta especial ni guardar claves en Astro. Sin esto, la redacción se queda sin vista previa al quitar el tema.

### Podcast

- **El feed público sigue siendo el de Astro** (`www.../feed/podcast/`), que hoy ya lo genera, y conserva el `guid` de cada episodio para que las aplicaciones no repitan episodios.
- **El feed de cms** (`/feed/podcast/` de Seriously Simple Podcasting) redirige con un 301 al de www.
- **Las descargas se siguen contando** (decisión mía): la ruta de Astro `/podcast-download/<id>/<nombre>` redirige a la misma ruta en cms, que es la de Seriously Simple Podcasting. Esa ruta apunta la descarga en sus estadísticas y luego entrega el MP3. El tema sin cabeza no redirige esa ruta.
- **«Podcast automático»** (el informativo del día dentro de cada noticia) pasa a la plantilla de noticia de Astro en la fase 3. Hasta entonces el snippet sigue activo: solo actúa al pintar en el tema, no ensucia la API.

### Páginas de Elementor

- **Portada y secciones:** las sustituyen las plantillas que Astro ya tiene.
- **Las unas 12 páginas especiales de 2026** (ferias, fiestas y fotos del carnaval): ver la decisión D7.
- **Las páginas legales** salen de los ajustes en Astro, como ahora.

### Plugins que se retiran

| Plugin | Qué pasa con él |
|---|---|
| Elementor, PRO Elements, Anywhere Elementor | Se retiran después de D7. |
| GeneratePress Pro y el tema hijo | Los sustituye el tema sin cabeza. |
| WP Rocket | No hay páginas que cachear. |
| Post Grid Ultra | Era la rejilla de Elementor. |
| CookieYes | Ver D9. |
| Independent Analytics | Deja de contar cuando las visitas van a Astro. Ver D1. |
| Code Snippets (+Pro) | Sus 5 snippets pasan a Astro (podcast del día, relacionadas, Mancomunidad) o al plugin (estilo de ACF en el escritorio y CORS de los PDF si siguen haciendo falta). |
| Seguridad | Solid/iThemes Security Pro y WP Cerber se pisan; se queda uno. Lo elige el constructor tras revisar sus ajustes. |

### Cron y correo en producción

- **Cron:** cuando la copia pase a ser el gestor real, se quita `DISABLE_WP_CRON`. Lo lanza una tarea programada de Coolify cada 5 minutos, porque el cron de WordPress depende de visitas y el gestor apenas las tendrá.
- **Correo:** se quita `WPMS_DO_NOT_SEND`. La autorización de Gmail (OAuth) va ligada a la dirección del escritorio, así que hay que volver a autorizarla con la cuenta de Gmail desde cms; se prueba con un correo de prueba.

### Configuración como código (decisión mía)

El volcado nuevo del día D sobrescribe la base de cms. Todo lo que se configure antes en cms tiene que poder volver a aplicarse con un guion versionado en el repo, que se ejecuta después de importar:

- plugins y tema activados o retirados;
- campos ACF en REST, menú y ajustes de Rank Math;
- ajustes iniciales del plugin «Almanzora».

Las tablas propias del plugin (estadísticas, mensajes) se crean al activarlo. Las páginas especiales convertidas (D7) se convierten con un guion o después del día D, nunca a mano antes.

### El cambio (día D)

1. Se ensaya el día entero con la copia antes de la fecha.
2. Se avisa a la redacción de una ventana sin publicar.
3. Pasada final:
   - `rsync` de `wp-content/uploads` desde el Plesk;
   - volcado nuevo de la base;
   - importación;
   - el mismo cambio de direcciones que el 14-dic (`cms-wpcli.sh`).
4. Comprobación con una lista: la última noticia, el último podcast, fotos, audios, PDF, el feed y el acceso de la redacción.
5. Se cambia el DNS de `www` y del apex a galeon (en IONOS o en Cloudflare, según D11), conservando los registros MX y TXT del correo.
6. Astro pasa a `www.actualidadalmanzora.es`.
7. Se redirigen los enlaces que hoy existen y Astro no tenga.
8. El Plesk se queda apagado pero intacto unas semanas como vuelta atrás. Luego se retiran el Plesk, la base Postgres y el código de Postgres de Astro.

## Decisiones de Jorge

El 14-dic Jorge aprobó todas las propuestas de esta tabla, salvo D12, que queda aplazada.

| # | Qué | Mi propuesta |
|---|---|---|
| D1 | Estadísticas | Las propias en el plugin, sin cookies, desde el día D. Independent Analytics se retira; de su histórico (1,5 GB) se guarda una exportación y no se migra. |
| D2 | Contacto | **Decidido (14-dic):** se guarda en WordPress y se avisa por correo a la cuenta de Gmail del periódico, de momento. La dirección se cambia en los ajustes del plugin, sin tocar código. |
| D3 | Publicidad | Los 22 huecos completos, con código HTML de redes, rotación, encendido y fechas. |
| D4 | Asistente de IA de los lectores | Se mantiene, con caché en WordPress. |
| D5 | Transcripción de audios y texto alternativo con IA | Se mantienen como botones en la biblioteca de medios. |
| D6 | Herramientas de medios | Se queda quitar el GPS y el EXIF al subir, más crédito y licencia. Fuera la marca de agua, las caras, el OCR y los duplicados. |
| D7 | Páginas especiales de Elementor, cuadernillos y flipbooks | Las de eventos ya pasados se convierten en páginas de bloques con galería. Las futuras se hacen con bloques. Elementor se retira después. Cuadernillos y flipbooks no tienen dirección propia: solo aparecen dentro de 7 de esas páginas. En Astro se muestran como tarjetas con portada y un botón que abre el PDF; el visor de pasar páginas no se rehace al principio. |
| D8 | `almerianoticias24h.es` | Sirve de frente de pruebas leyendo de cms mientras se construye, con `noindex`. Después del día D, 301 a www. |
| D9 | Aviso de cookies | Solo hace falta si se activa código de redes publicitarias que ponga cookies. Sería un aviso propio y ligero en Astro, que solo aparece en ese caso. |
| D10 | Fecha del día D y ventana sin publicar | La pone Jorge cuando las fases 1 a 3 estén probadas. |
| D11 | Poner `actualidadalmanzora.es` detrás de Cloudflare | Sí, antes del día D, como la tienda: el periódico comparte galeon con la tienda y la caída del 7-dic fue por una avalancha. Jorge añade el dominio a su cuenta de Cloudflare y cambia los servidores de nombres en IONOS; se copian antes todos los registros (correo incluido). Caché de páginas como en la tienda, `wp-login` con límite de peticiones y el país de las estadísticas sacado de `CF-IPCountry`. |
| D12 | Copias de seguridad fuera de galeon | **Aplazado por Jorge (14-dic): «más adelante».** Mientras no existan, todo lo publicado después del cambio está solo en galeon. La propuesta sigue siendo esta: antes de retirar el Plesk, copia diaria cifrada de la base y de `uploads` de cms (y de paso de la tienda, que tampoco la tiene) a un almacenamiento externo de pago que elija Jorge. Se prueba una restauración antes del día D. |

## Fases (para el plan)

1. **Gestor listo para Astro:**
   - REST de ACF, cuadernillos y flipbooks;
   - menú;
   - SEO de Rank Math;
   - cierre de `/users`;
   - tema sin cabeza con redirecciones;
   - vista previa.

   Más el frente de pruebas leyendo de cms.
2. **Plugin, primera parte:** portal y ajustes completos, publicidad y estadísticas.
3. **Plugin, segunda parte:**
   - contacto;
   - caché de IA;
   - medios (D5 y D6);
   - páginas especiales (D7);
   - el podcast del día dentro de cada noticia;
   - retirada de los plugins que sobran.
4. **Día D:** Cloudflare (D11) funcionando antes, y las copias (D12) cuando Jorge las active; pasada final, guion de configuración, DNS, comprobación y retirada del Plesk y de Postgres.

## Lo que queda en manos del constructor

- La estructura interna del plugin y del tema, los nombres de las tablas y de los endpoints (dentro de `almanzora/v1`) y la forma de desplegarlos en cms. La recomendación es un guion versionado en el repo que copie el plugin al volumen y lo active con wp-cli.
- Qué plugin de seguridad se queda.
- Cómo pintar en Astro los bloques de las páginas especiales.
- La regla que falta para `/entrada/<x>-aa<id>`: quitar el `-aa<id>` y buscar por ID de WordPress.
