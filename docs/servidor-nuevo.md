# El periódico en el servidor nuevo

Guía para pasar Actualidad Almanzora de galeon (pruebas) al Coolify definitivo (Debian 13, 4 núcleos, 8 GB) y para el día del cambio. Estado a 17-dic-2026. No contiene claves: donde hace falta una, se dice dónde está, nunca su valor. Este repositorio es público.

## Mudado al servidor definitivo el 17-dic-2026 (17:52)

La web y el gestor ya están en el Coolify definitivo. Lo que sigue de esta guía queda como referencia de cómo se hizo y para volver a montarlo.

- **Copia:** cms de galeon en solo lectura (`SET GLOBAL read_only=ON` en MariaDB: la web se ve, nadie guarda), ficheros y base de servidor a servidor, bases comparadas, y cambio de los registros A de `cms`, `www` y raíz a la vez. La base tarda unos 2 minutos.
- **Ensayo antes del cambio:** los puertos 80 y 443 cerrados salvo para quien prueba, los certificados de galeon copiados a `acme.json` (con el proxy **parado**: si está en marcha, lo sobrescribe al cerrarse) y `--add-host` para que la web nueva hablase con el cms nuevo. Las pruebas, con el DNS desviado solo dentro del proceso.
- **DNS del servidor:** Cloudflare y Quad9 en `/etc/systemd/resolved.conf.d/almanzora.conf`. El del proveedor no respeta el TTL: tras el cambio siguió dando galeon y, durante unos 4 minutos, la web no pudo guardar visitas ni formularios.
- **Reinicio probado** el 17-dic: todo vuelve solo en minuto y medio.
- **galeon** conserva su copia de cms, parada en solo lectura y sin cron, y sigue redirigiendo `almerianoticias24h.es` a `www`. Volver atrás es cambiar los tres registros A y quitar el solo lectura, pero se perdería lo guardado después de la mudanza.
- **Pendiente:** copias de seguridad (D12) y pasar `almerianoticias24h.es` al servidor nuevo con 301.

## Día D adelantado: hecho en galeon el 17-dic-2026 (15:48)

El servidor definitivo es el mismo que tenía el Plesk: Jorge lo formatea con Debian 13. Para no dejar la web caída, el día D se hizo antes, sobre galeon, y la mudanza viene después. Lo que sigue de esta guía vale con estos cambios:

- **Hecho:** última pasada del original (sin nada pendiente), cms en modo producción y con `ALMANZORA_FRENTE` en `www`, web con `SITE_URL` definitiva y sin `SIN_INDEXAR`, DNS de `www` y raíz a galeon, «Full (strict)», cabeceras de ubicación de Cloudflare, y el cron de WordPress como tarea de Coolify cada 5 minutos. Las 1.997 direcciones de la lista guardada: 3 sin 200, las esperadas.
- **En Cloudflare, «Email Address Obfuscation» va apagado:** su programa choca con los enlaces del mapa SVG de la portada y da un error de JavaScript.
- **Redirecciones en Traefik** (`actualidadalmanzora-redirecciones.yaml`, escrito a mano en la carpeta dinámica del proxy): raíz → `www` con 301 (Coolify lo hace con 302) y `almerianoticias24h.es` → `www` con 302, que pasa a 301 al acabar la mudanza. Hay que llevarlo al servidor definitivo.
- **Ya no hay vuelta atrás al Plesk.** Queda su última copia (base y ficheros del 17-dic, 15:34) en galeon.
- **Mudanza al servidor definitivo:** apartados 1 a 3 de esta guía, copiando cms de galeon. Como cms ya es el de verdad: copiar los ficheros con la web en marcha, parar la redacción, repetir la copia de ficheros (solo lo nuevo) y la de la base, y cambiar entonces el DNS de `cms`, `www` y raíz a la vez. Al copiar el servicio hay que volver a crear la tarea del cron.
- **Correo por Resend desde el 17-dic (23:30):** ver «Correo» en WORDPRESS.md. `WPMS_DO_NOT_SEND` ya no está en wp-config.
- **Correo entrante desde el 18-dic (01:05):** `actualidadalmanzora.es` sigue sin buzones, pero `redaccion@actualidadalmanzora.es` (el que enseña la web) se reenvía a publicidad@ y redaccion@grupoactualidadalmanzora.com y al Gmail. Va por Email Routing de Cloudflare (MX route1-3, SPF `include:_spf.mx.cloudflare.net ~all`, DKIM cf2024-1) y el Worker `reenvio-redaccion` (`cloudflare/reenvio-redaccion.js`), porque una regla sola solo admite un destino. Cualquier otra dirección del dominio rebota.

## En pocas palabras

- Se mueven dos piezas: la **web** (Astro) y el **gestor** (WordPress con MariaDB, `cms.actualidadalmanzora.es`).
- El gestor se copia **desde cms de galeon**, no desde el Plesk. Desde el 14-dic cms tiene trabajo que el original no tiene; un volcado nuevo del Plesk lo borraría (ver «Por qué no se vuelca el Plesk otra vez»). Lo publicado en el original después de la copia se trae con `wordpress/cms/traer-del-original.mjs`, la última vez con la redacción parada.
- Primero se mudan cms y la web de prueba (`almerianoticias24h.es`) al servidor nuevo y se ensaya allí con el tráfico de verdad todavía en el Plesk. El día D solo cambian `www` y el dominio raíz, y unas pocas variables.
- No se mueven: la emisora (sigue en Aruba, decisión de Jorge del 15-dic) ni lo que la web ya no usa: la base Postgres, el volumen `/img` y las variables de la etapa anterior (decisión de Jorge del 17-dic).

## Qué hay hoy en galeon

| Pieza | En Coolify | Datos | Memoria (15-dic) |
| --- | --- | --- | --- |
| Web | app `almeria24h` (`uxjn9gl4tnhh1ftbykqkgybf`), Dockerfile, repo `jorgellb/almeria24h`, rama `wordpress-sin-cabeza` (igual a `main`), puerto 4321 | volumen `…-fotos-reducidas` → `/var/cache/almanzora-fotos` (copias WebP de las fotos, unos MB); volumen `…-ImagenesActualidad` → `/img` (17 GB, sin uso en modo WordPress) | ~120 MB |
| Gestor | servicio `cms-actualidadalmanzora` (`v23z2qomfrwqlvvjvqm5nja0`), compose en `wordpress/cms/compose.yaml`: `wordpress:php8.5-apache` y `mariadb:12.3` | `wordpress-files` 34 GB (31 GB de MP3), `mariadb-data` 1,9 GB | ~280 MB + ~140 MB |
| Base de la etapa anterior | Postgres `vodcs07vf0l4suoriusvgjis` | noticias y estadísticas del gestor propio de Astro, sin uso en modo WordPress | — |

En la web, el modo WordPress no lee Postgres ni `/img`: noticias, fotos y audios salen del gestor (comprobado en el código el 17-dic).

## Por qué no se vuelca el Plesk otra vez

El plan del 14-dic (diseño, «El cambio», paso 3) era volcar el Plesk de nuevo el día D y sobrescribir cms. Ya no vale: desde entonces se ha trabajado directamente en cms y nada de esto está en el original:

- la publicidad (22 huecos, campañas y enlaces corregidos por Jorge en el panel);
- la portada y los ajustes del menú «Almanzora»;
- las páginas especiales convertidas de Elementor a bloques;
- los cinco libros (flipbooks) creados para los cuadernillos;
- los nombres y cargos de las entrevistas;
- la foto repuesta de la noticia 23903 y los datos de medios (texto alternativo, créditos).

Por eso se copia cms tal cual y lo nuevo del original se trae encima. `traer-del-original.mjs` no pisa lo que cms ha cambiado por su cuenta (ver `WORDPRESS.md`, «Traer lo nuevo de la web de siempre»). Lo que no trae: comentarios, usuarios nuevos y ajustes. Si la redacción crea una cuenta o cambia una contraseña en el original después del 14-dic, en cms hay que hacerlo a mano.

## Orden

1. Preparar el servidor nuevo.
2. Copiar el gestor de galeon al servidor nuevo y apuntar `cms.actualidadalmanzora.es` allí.
3. Montar la web en el servidor nuevo con `almerianoticias24h.es` (sigue sin indexar).
4. Ensayar y comprobar (lista más abajo). Desde aquí, todo lo que se toque en el escritorio se toca en el servidor nuevo, no en galeon.
5. Cloudflare para `actualidadalmanzora.es` (D11): activo desde el 17-dic. Hecho: `cms` con proxy, «Full (strict)» y la caché de páginas.
6. Día D.
7. Unas semanas después: retirar el Plesk, la copia de galeon y lo que sobre.

## 1. Preparar el servidor

- Debian 13 con Coolify (galeon va con la 4.7.11). Igual que galeon: cortafuegos (ver «Puertos y entradas»), fail2ban y actualizaciones automáticas de seguridad (`unattended-upgrades`).
- Disco: el periódico ocupa unos 37 GB. Durante la copia hace falta el doble si los ficheros pasan por una carpeta intermedia.
- Memoria: el periódico gasta unos 550 MB de 8 GB.
- Si Cloudflare va delante (D11), Traefik tiene que confiar en sus rangos de IP para `X-Forwarded-For`, como en galeon. La web lee la IP real de `CF-Connecting-IP` solo si la petición viene de Cloudflare (`src/lib/cloudflare.ts`). En cms la resuelve Apache (`wordpress/cms/apache/zz-almanzora-audios.conf`) y WordPress la lee ya buena.
- Acceso para Claude: una entrada SSH propia (en esta guía, `<nuevo>`) y un token de la API de Coolify guardado fuera del repo, como el de galeon.

## 2. El gestor

1. **Crear el servicio** en Coolify a partir de `wordpress/cms/compose.yaml`, con el dominio `https://cms.actualidadalmanzora.es`. Coolify genera las contraseñas (`SERVICE_PASSWORD_*`, `SERVICE_USER_*`), también `ALMANZORA_CLAVE_GESTOR`, que hay que copiar a la web con el mismo nombre. `ALMANZORA_ACCESO_EQUIPO` y `ALMANZORA_ACCESO_AUD` (el equipo y el AUD de la aplicación de Access del gestor) y `RESEND_API_KEY` se ponen a mano.
2. **Arrancarlo dormido**, como el 14-dic: `command: sleep infinity` en `wordpress` mientras se cargan los datos, para que nadie vea el instalador de WordPress.
3. **Copiar la base** desde galeon. El volcado se hace dentro del contenedor, sin mostrar la contraseña:

   ```sh
   # en galeon
   docker exec mariadb-v23z2qomfrwqlvvjvqm5nja0 sh -c \
     'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb-dump --single-transaction --routines aa_zora' | gzip > cms.sql.gz
   # en el servidor nuevo, con el contenedor de MariaDB del servicio nuevo
   gunzip -c cms.sql.gz | docker exec -i mariadb-<servicio> sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb aa_zora'
   ```

4. **Copiar los ficheros**: el contenido del volumen `wordpress-files` de galeon (34 GB, de servidor a servidor con una llave temporal, como el 14-dic) al volumen nuevo, y luego `chown -R 33:33`. `wp-config.php` va dentro: lee la base de las variables de Coolify y conserva las sales, de las que sale el secreto de la vista previa, así que los enlaces firmados siguen valiendo.
5. **Despertarlo**: quitar el `sleep infinity` y redesplegar.
6. **DNS de cms**: el registro A de `cms` a la IP nueva, con el proxy de Cloudflare. Let's Encrypt emite el certificado también a través de él. Las subidas tienen un tope de 99 MB (ver «Puertos y entradas»).
7. **Instalar las herramientas** con `wordpress/cms/desplegar.sh` (plugin, tema y `configurar.php`; ver «Lo que está atado a galeon»).
8. **Comprobar**: `CMS_IP=<ip nueva> CMS_SSH=<nuevo> npm run test:cms`.

Los guiones que prepararon la primera copia (14-dic) están en `wordpress/cms/copia-inicial/`: `cms-final.sh` (ficheros al volumen y wp-config), `cms-wpconfig.py`, `cms-wpcli.sh` (direcciones de fotos y audios a cms, `home` y `siteurl`) y `cms-check.sql`. No hay que repetirlos al copiar desde galeon, porque la base ya está convertida. Se guardan por si alguna vez hay que partir otra vez del Plesk.

## 3. La web

Una app de Coolify desde GitHub (`jorgellb/almeria24h`), con Dockerfile, rama `main` y puerto 4321.

**Volumen**: uno nuevo montado en `/var/cache/almanzora-fotos`. La imagen ya pone `FOTOS_DIR` ahí y deja la carpeta a nombre del usuario `node`; un volumen nuevo hereda ese dueño. Si el volumen no existe, las copias reducidas de las fotos se hacen en el contenedor y se pierden en cada despliegue, que es lo que pasaba antes del 17-dic. Al crear un almacenamiento por la API, Coolify antepone la uuid de la app al nombre que se le da; al cambiarlo con PATCH, no.

**`/img` (17 GB)**: no se mueve (Jorge, 17-dic). El modo WordPress no lo usa. La copia de galeon se queda hasta retirar el Plesk.

**Variables** (las mismas en construcción y en ejecución):

| Variable | Valor | Nota |
| --- | --- | --- |
| `WORDPRESS_URL` | `https://cms.actualidadalmanzora.es` | Siempre puesta: sin ella y sin `DATABASE_URL`, la web lee de `www`, que el día D es ella misma |
| `WORDPRESS_PORTAL` | `1` | |
| `SITE_URL` | `https://almerianoticias24h.es` en el ensayo; `https://www.actualidadalmanzora.es` el día D | Dirección canónica, mapas del sitio y feeds. Es de construcción: al cambiarla hay que redesplegar |
| `ALMANZORA_CLAVE` | La misma que `SERVICE_PASSWORD_64_ALMANZORA` del servicio nuevo de cms | Sin ella no se cuentan las visitas ni se guardan los mensajes |
| `ALMANZORA_CLAVE_GESTOR` | La misma que `SERVICE_PASSWORD_64_GESTOR` del servicio nuevo de cms | Sin ella el gestor no puede pedir a la web el texto alternativo ni la transcripción (sin respaldo desde el 20-dic) |
| `ANTHROPIC_API_KEY` | Se crea en la consola de Anthropic (platform.claude.com), solo de ejecución | Redactor de guardia, con Claude Haiku 5.5 (23-dic). Sin ella contesta la reserva gratuita de OpenRouter |
| `OPENROUTER_API_KEY` | La de galeon | Reserva del redactor de guardia, agente comercial, texto alternativo de las fotos y transcripciones |
| `TURNSTILE_SECRET` | La del widget «Actualidad Almanzora — formularios» de Cloudflare (17-dic), solo de ejecución | Comprobación anti-robots de los formularios. Sin ella, los formularios no comprueban nada |
| `TURNSTILE_HOSTNAMES` | `www.actualidadalmanzora.es` | Webs donde vale una ficha de Turnstile |
| `SIN_INDEXAR` | `1` hasta el día D | Pone `noindex` en todo. Se quita el día D |

Variables de galeon que no hacen falta en modo WordPress: `DATABASE_URL`, `PGSSLROOTCERT`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `DEPLOY_HOOK_URL` y `DEPLOY_HOOK_TOKEN` son del gestor propio de Postgres. `AEMET_API_KEY` y `TRANSCRIPCION_API_KEY` ya no las lee el código: el tiempo sale de MET Norway. No se copian (Jorge, 17-dic).

**Dominio**: en el ensayo, `almerianoticias24h.es` (registro A en GoDaddy a la IP nueva). El día D, `https://www.actualidadalmanzora.es` y `https://actualidadalmanzora.es`, con la redirección de Coolify al `www` (ajuste `redirect`: `www`; hoy está en `both`).

**Compresión**: Traefik comprime las respuestas (etiqueta `gzip` de Coolify). Los PDF de los libros (`/pdf/…`) se piden a trozos y la web ya marca su propia `Content-Encoding` para que Traefik no los toque. No hay nada que configurar, pero en el ensayo hay que abrir un libro.

## 4. Cloudflare (D11)

**Activo desde el 17-dic (15:15):** Jorge pasó el DNS de `actualidadalmanzora.es` de IONOS a Cloudflare (plan gratuito). `www` y el dominio raíz van con proxy hacia el Plesk, y el raíz redirige a `www`. No hay buzones de correo (Jorge, 17-dic): los registros de correo que vienen de IONOS (MX, SPF, DMARC) no se usan y se ordenan al montar Resend. Los certificados de origen son válidos (Plesk, comodín, hasta el 18-ene-2027; cms hasta el 14-mar-2027), así que se puede usar «Full (strict)». El certificado comodín del Plesk se renovaba por DNS en IONOS y ya no podrá renovarse: no importa si el día D llega antes del 18-ene.

- `www`, el dominio raíz, `cms` y `panel` con proxy (nube naranja). `cms` empezó sin él y pasó el 17-dic por la tarde (ver «Puertos y entradas»).
- SSL «Full (strict)».
- «Add visitor location headers» (Reglas → Transformaciones gestionadas): de ahí salen la región y la ciudad de las estadísticas.
- **Caché de páginas: encendida el 17-dic (16:09).** La web dice en `Cache-Control` cuánto se puede guardar cada cosa (`s-maxage`: 60 s portada, noticias y secciones; 5-15 min agenda, tiempo y podcast; 1 h el mapa del sitio). Una regla de caché de Cloudflare («Páginas del periódico…») lo respeta, y lo que no lo dice no se guarda. Fuera de la regla: `/podcast-download/` (cada petición es una escucha), `/radio/`, `/entrada/` y `/vista-previa` (la ruta interna de las noticias y los borradores; las noticias se ven en `/titular/`, que sí se guarda) y todo lo que tenga extensión salvo `.xml` y `.json`. No hace falta purgar al publicar: lo nuevo sale en un minuto más lo que tarde la web (30 s en noticias, 5 min en podcast). Lo que se **retira** sí se purga: el gestor pide a Cloudflare olvidar lo guardado de `www` al momento y a los 45 s (`inc/purga.php`), con `ALMANZORA_PURGA_TOKEN` y `ALMANZORA_PURGA_ZONA` del servicio de cms. El token (cuenta → «API Tokens», `cms-almanzora-purga-al-retirar`, desde el 18-dic) solo puede «Purgar caché» de esta zona y solo desde las direcciones del servidor: si el servidor cambia de IP, hay que cambiarlas en el token o la purga falla (lo dice el registro del gestor, `[almanzora purga]`). Si falla o falta, una retirada urgente se purga a mano: Cloudflare → la zona → Caché → Configuración → Purga personalizada → «Nombre de host» `www.actualidadalmanzora.es`. «Browser Cache TTL» va en «Respect Existing Headers»: con las 4 h de fábrica, el navegador se quedaría con páginas viejas. Para apagarla de golpe: desactivar la regla y purgar.
- **Parámetros que no crean copias (22-dic).** Una segunda regla de caché («…los parámetros que la web no usa no crean otra copia») ignora lo que va detrás del `?`: con `/?x=1`, `/?x=2`… cada una era una página nueva y llegaba a la web. El plan gratuito solo deja ignorarlos TODOS, así que la regla no se aplica donde la web los lee en el servidor: `pagina` en `/seccion/`, `pueblo` en `/agenda`, `p` en la portada y toda la `/api/`. En secciones y agenda tampoco se aplica si hay un `%`: `?%70agina=2` es `pagina=2` disfrazado y dejaría la página 2 guardada como la 1. **Si una página nueva lee un parámetro en el servidor (`Astro.url.searchParams`), hay que añadirla a esa regla**, o Cloudflare dará a todos la misma.

## Puertos y entradas (17-dic)

Desde internet solo responde el 22 (SSH con llave, sin contraseñas, con fail2ban). El 80 y el 443 solo contestan a Cloudflare, por IPv4. Todo lo demás está cerrado.

| Dirección | Quién entra |
| --- | --- |
| `www` y el dominio raíz | Todo el mundo |
| `cms` | Cloudflare Access (código por correo). Públicos: `/wp-content/uploads/*`, `/podcast-download/*` y `/robots.txt` |
| `panel` (Coolify) | Cloudflare Access (código por correo, 24 h) y después la cuenta de Coolify |

- **Cortafuegos**: los puertos que publica Docker se saltan ufw. Los cierra `almanzora-cortafuegos.service` (cadena `ALMANZORA`, colgada de `DOCKER-USER`), que se aplica al arrancar y con cada reinicio de Docker. Los puertos de Coolify (8000, 6001, 6002) y de Traefik (8080) quedan fuera.
- **Rangos de Cloudflare**: están en cuatro sitios y, si cambian, se cambian en los cuatro: el cortafuegos, `forwardedHeaders.trustedIPs` de Traefik, la regla del panel (`panel-solo-cloudflare.yaml` en la carpeta dinámica del proxy) y el Apache de cms. La rutina semanal (`mantenimiento.sh`) los compara con la lista oficial y avisa por correo si no coinciden.
- **El candado se comprueba dos veces**: Access decide por cómo está escrita la dirección, y con rutas como `/wp-content/uploads/..;/..;/wp-login.php` o `…?rest_route=…` se colaba por las excepciones públicas. Por eso WordPress exige además el pase firmado por Cloudflare en todo lo que trae `CF-Ray` (`inc/acceso.php`, opción `almanzora_acceso`), y una regla del WAF corta las rutas con `..`, `;` o barras codificadas en `cms` y `panel`.
- **Certificados**: `cms` sigue con Let's Encrypt, con `/.well-known/acme-challenge/*` abierto en Access. `panel` lleva un certificado de origen de Cloudflare (hasta 2041, `certs/` en la carpeta del proxy) y no tiene ninguna excepción: por ella se veía la entrada de Coolify.
- **Antes de tocar Access**, mirar si alguien tiene el editor abierto: al cerrar, su pestaña deja de guardar hasta que entra con el código en otra.
- **La web habla con cms por dentro**: la app lleva `--add-host=cms.actualidadalmanzora.es:host-gateway`. Sin eso, su petición saldría a Cloudflare y Access la pararía: la web se quedaría sin noticias.
- **Redes y límites (18-dic)**: la web va en su propia red de Docker, el destino `almanzora` de Coolify (10.0.4.0/24), y ya no comparte la de Coolify (su base y su Redis). Coolify no deja cambiar de destino dentro del mismo servidor desde el panel ni por la API (`migrate` solo existe en desarrollo); se hizo con `php artisan tinker` cambiando `destination_id`/`destination_type`, igual que hace Coolify al promover. En ufw, `80,443/tcp from 10.0.4.0/24` («web almanzora a cms por dentro») sustituye a la regla vieja `10.0.0.0/8`, pero **ufw no filtra de verdad esta vía**: Docker reescribe la petición antes de que la vea. Lo que la cierra es la clave de la web (ver «Candado de Access» en «Mantenimiento»). Memoria: la web 1 GB (`limits_memory`), WordPress y MariaDB 2 GB (`mem_limit`) y `no-new-privileges`.
- **Tope de subida**: Cloudflare (plan gratuito) corta las peticiones de más de 100 MB. El plugin baja el tope de WordPress a 99 MB para que avise al elegir el archivo (`inc/medios.php`). Lo que pese más se sube por SSH con `wp media import`.
- **Entrada de emergencia**: si Cloudflare o Access fallan, Coolify se abre con un túnel SSH al puerto 8000 del servidor, y cms con otro al 443.
- **Pruebas del gestor**: van por el túnel (`scripts/probar-cms.mjs` explica cómo).

## 5. Ensayo: lista de comprobación

Con cms y `almerianoticias24h.es` ya en el servidor nuevo:

- [ ] `CMS_IP=<ip nueva> CMS_SSH=<nuevo> npm run test:cms` y `FRENTE=https://almerianoticias24h.es CMS_IP=<ip nueva> CMS_SSH=<nuevo> node --test scripts/probar-frente.mjs`.
- [ ] `DESTINO=https://almerianoticias24h.es node scripts/comprobar-direcciones.mjs`: todas las direcciones del mapa del sitio original, más las formas que no salen en él (fotos, `/wp-admin`, paginación, feeds…), tienen que acabar en 200. La pasada completa del 17-dic (1.997 direcciones) dejó 3 que no dan 200, y está bien:
  - dos del visor de PDF (`themencode-pdf-viewer`, `-sc`), que deben dar 404;
  - `/podcast/informativo-20-10-2026/`, que no tiene audio ni en el original. La web no publica episodios sin audio; aparece cuando se le sube el MP3.
- [ ] Portada con la última noticia; fijar, desfijar, editar y retirar una noticia de ensayo, y verlo en la web.
- [ ] Una noticia con audio, una columna de opinión con firma, una entrevista, el buscador y el tiempo.
- [ ] Un podcast de principio a fin **en cms de pruebas, nunca en producción**: cada descarga de `/podcast-download/` cuenta como una escucha.
- [ ] Un libro de feria abierto (PDF a trozos).
- [ ] Publicidad: los anuncios rotan y las estadísticas cuentan la vista.
- [ ] Formulario de contacto: el mensaje aparece en «Mensajes» del escritorio. El correo de aviso solo sale el día D.
- [ ] La vista previa de un borrador desde el editor.
- [ ] Copias reducidas de fotos en el volumen (`/var/cache/almanzora-fotos`), y que siguen ahí después de redesplegar.
- [ ] Cron (ver el día D, paso 4): `wp cron event list` muestra las tareas al día.

## 6. Día D

1. **Fecha y aviso** (D10, la pone Jorge): ventana sin publicar para la redacción.
2. **Guardar la lista de direcciones del original**, con `www` todavía en el Plesk:

   ```sh
   GUARDAR=direcciones-originales.tsv node scripts/comprobar-direcciones.mjs
   ```

   Después del cambio, el mapa de `www` ya es el de la web nueva y no sirve de referencia.
3. **Última pasada** con la redacción parada: `node wordpress/cms/traer-del-original.mjs --lote <fichero> --copia --ficheros --aplicar` (ver `WORDPRESS.md`).
4. **Gestor en modo producción**. En `wp-config.php`, en el bloque «Copia de trabajo»:
   - `WP_ENVIRONMENT_TYPE` pasa de `staging` a `production`;
   - se quita `WPMS_DO_NOT_SEND`, para que salgan los correos;
   - `DISABLE_WP_CRON` se queda, y una **tarea programada de Coolify** en el contenedor `wordpress`, cada 5 minutos (`*/5 * * * *`), lanza el cron:
     `curl -fsS -o /dev/null "http://127.0.0.1/wp-cron.php?doing_wp_cron"`.
     Sin él no se publican las noticias programadas ni se limpian las estadísticas. (El diseño decía quitar `DISABLE_WP_CRON`. Con un cron de verdad es mejor dejarlo, para que las visitas no lo disparen también.)

   Después:
   - **Correo por Resend** (Jorge, 17-dic). Ni Gmail ni buzones. Propuesta: en WP Mail SMTP, «Otro SMTP» con el SMTP de Resend. Así salen por Resend los avisos del formulario de contacto y también los correos propios de WordPress, como los cambios de contraseña de la redacción. Antes hay que verificar el dominio en Resend (sus registros van en Cloudflare) y guardar su clave en Coolify, nunca en el repo. Se prueba con un mensaje del formulario.
   - En Rank Math, «Instant Indexing» se apaga o pasa a avisar con la dirección de `www`. Con la de cms, avisaría a IndexNow con direcciones que no ven los lectores.
   - En `wordpress/cms/compose.yaml`, `ALMANZORA_FRENTE` pasa a `https://www.actualidadalmanzora.es`. Es adonde el tema manda las visitas públicas y la vista previa. Se aplica por la API de Coolify y se redespliega el servicio.
   - `blog_public` sigue en 0: es el escritorio, no la web. El `noindex` de cada noticia sale de su ajuste de Rank Math (`rank_math_robots`), no de ahí.
5. **Web**: quitar `SIN_INDEXAR`; `SITE_URL=https://www.actualidadalmanzora.es`; añadir los dominios `www` y raíz; redesplegar.
6. **DNS**: en Cloudflare, `www` y el dominio raíz a la IP nueva (con proxy, el cambio es inmediato). Con Cloudflare en «Full (strict)», el minuto que tarda Let's Encrypt en emitir el certificado da error. Se puede poner «Full» durante el cambio y volver a «Full (strict)» al ver el certificado.
7. **Comprobar** con la lista guardada:

   ```sh
   LISTA=direcciones-originales.tsv DESTINO=https://www.actualidadalmanzora.es node scripts/comprobar-direcciones.mjs
   ```

   Repasar también la lista del ensayo con la redacción: entrar, publicar una noticia y verla en la portada.
8. **`almerianoticias24h.es`** pasa a 301 hacia `www` (D8). **Pendiente de programar**: una redirección por nombre de dominio en la web o en Traefik.
9. **El Plesk**: se queda encendido pero sin tráfico unas semanas, como vuelta atrás.

## Vuelta atrás

Devolver `www` y el dominio raíz a la IP del Plesk (en Cloudflare es inmediato). La redacción vuelve a publicar allí. Lo que se haya publicado en cms entre medias no está en el Plesk: hay que volver a meterlo a mano o con un guion, nunca sobrescribiendo lo nuevo.

## Después del cambio

- Unas semanas sin incidencias: retirar el Plesk, la copia de galeon (`/root/migracion-almanzora`, el servicio y la app de prueba), la base Postgres y `/img`. Quitar la llave SSH de Claude del Plesk.
- Retirar el código de Postgres de la web (gestor propio, panel `/admin` antiguo, `DATABASE_URL`).
- **Copias de seguridad (D12, aplazada por Jorge el 14-dic).** Desde que se retire el Plesk, todo lo publicado está solo en el servidor nuevo. La propuesta sigue siendo una copia diaria cifrada de la base y de `uploads` a un almacenamiento externo, con una restauración probada.

## Los guiones y el servidor

- `wordpress/cms/desplegar.sh` va por defecto a la entrada SSH `almanzora` (`SERVIDOR=…` para otra) y, como `wp.sh`, encuentra solo el contenedor del gestor: no llevan escrita la uuid del servicio.
- `wordpress/cms/traer-del-original.mjs` ya no sirve: el Plesk del que leía no existe.
- `desplegar.sh` pone también la configuración de Apache y le da la copia nueva a Coolify: sin eso, un redespliegue del servicio pondría la vieja.

## El motor SEO (fase 10 del plan SEO, 18-dic)

- Corre en el propio servidor, fuera de los contenedores: `/opt/seo-motor` (los guiones, de root), `/var/lib/seo-motor` (sus datos, del usuario de sistema `seomotor`, sin entrada) y dos temporizadores de systemd: `seo-motor.timer` (a los 5 y 35 de cada hora; solo hace algo si `wp almanzora seo cola` trae noticias publicadas o cambiadas) y `seo-motor-noche.timer` (04:20, pasada completa y la web leída de nuevo).
- Necesita `python3-numpy`, `python3-lxml`, `python3-pil`, `python3-rapidfuzz` y `fonts-liberation`, de Debian.
- Solo lee el gestor y deja propuestas de enlaces sin decidir en Almanzora → Enlaces SEO; nada llega a la web sin aprobarlo en el panel. El panel enseña la última pasada.
- Los guiones del motor no están en este repositorio (son los del plan SEO, en la carpeta de trabajo de Jorge). En otro servidor: copiarlos, crear el usuario y activar los temporizadores. Registro: `journalctl -u seo-motor -u seo-motor-noche`.

## Mantenimiento

- **Node** va con la versión exacta en el `Dockerfile` (`node:26.15.0-alpine`, en las dos etapas) para que un arreglo de seguridad no llegue sin verlo. Se sube a mano con cada versión de seguridad que tenga más de 7 días. `scripts/probar-imagen.mjs` comprueba que es exacta, igual en las dos etapas y no anterior a la primera con el arreglo conocido.
- **WordPress y MariaDB** van con las etiquetas del compose (`wordpress:php8.5-apache`, `mariadb:12.3`), las mismas que el Plesk.
- **Desplegar el gestor**: `wordpress/cms/desplegar.sh`. **La web**: «Redeploy» en Coolify, o `POST /api/v1/deploy?uuid=<app>` por la API, después de subir a la rama.
- **Plugins, temas y núcleo del gestor** (desde el 18-dic): el escritorio no instala ni actualiza nada (`DISALLOW_FILE_MODS`). Lo hace la rutina `wordpress/cms/mantenimiento.sh` con su temporizador `almanzora-mantenimiento.timer` (lunes 05:40, hora de Madrid): versiones menores del núcleo, plugins, temas y traducciones; sumas del núcleo y de los plugins públicos; que el gestor contesta. Si cambia algo o falla algo, manda un resumen a la dirección de administración de WordPress. `desplegar.sh` deja el guion en `/root/migracion-almanzora/` e instala las unidades. A mano: `systemctl start almanzora-mantenimiento`; registro: `journalctl -u almanzora-mantenimiento`. Para instalar un plugin nuevo: `wp.sh plugin install …` (wp-cli no está sujeto a la regla).
- **Candado de Access**: lo carga `mu-plugins/000-almanzora-acceso.php` (lo escribe `desplegar.sh`) antes que ningún plugin. Sin CF-Ray entra el propio contenedor (el cron, `desplegar.sh`, `mantenimiento.sh`; Apache lo marca con `ALMANZORA_BUCLE` mirando la conexión real, no `X-Forwarded-For`) y, desde la red de Docker, solo lo que traiga la clave de la web en `x-almanzora-clave` (`ALMANZORA_CLAVE`): por dentro todas las peticiones llegan a Apache con la misma dirección, la de la pasarela, y la red no distingue a la web de otro contenedor del servidor. Lo demás recibe 403. Lee el equipo y el aud de `ALMANZORA_ACCESO_EQUIPO` y `ALMANZORA_ACCESO_AUD` si están en el entorno del gestor y, si no, de la opción `almanzora_acceso`; sin ninguno, lo que llega de internet recibe 503.

## Pendiente de Jorge

- Dirección principal: `www.actualidadalmanzora.es` (la de siempre, con el raíz redirigiendo) o el dominio sin `www`.
- Copias de seguridad (D12).
