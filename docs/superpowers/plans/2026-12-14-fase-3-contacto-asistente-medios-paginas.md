# Fase 3: seguridad, contacto, asistente, medios, páginas especiales y retirada — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el plugin «Almanzora» de cms guarde los mensajes del formulario y la caché del asistente, que la biblioteca de medios quite el GPS y ofrezca texto alternativo y transcripción, que las páginas especiales de Elementor pasen a bloques y salgan en Astro, que cada noticia lleve el podcast de su día, y que cms se quede con su plugin de seguridad y sin los plugins que sobran.

**Architecture:** El plugin crece en módulos `inc/`:
- **`contacto.php`:** tipo privado «Mensajes» y `POST almanzora/v1/contacto`.
- **`asistente.php`:** tabla de caché y `GET|POST almanzora/v1/asistente`.
- **`medios.php`:** limpieza del GPS al subir, y crédito y licencia.
- **`medios-ia.php`** (con `medios-ia.js`): botones «Sugerir texto alternativo» y «Transcribir».
- **`paginas.php`** (con `paginas-cli.php`): conversión de Elementor a bloques, tarjetas de cuadernillos y `GET almanzora/v1/paginas`.

La configuración (plugin de seguridad, plugins retirados) va en `desplegar.sh` y `configurar.php`.

En Astro, todo lo que escribe en el gestor pasa por un ayudante nuevo, `src/lib/wordpress/gestor.ts`, que lleva `ALMANZORA_CLAVE` y un tiempo máximo de espera. Los lectores siguen hablando solo con Astro:
- `/api/contacto` y `/api/asistente` conservan sus defensas actuales;
- `/api/gestor/alt` es la única ruta que llama el gestor, y exige la clave.

Las páginas de WordPress se pintan en `/pagina/[slug]`, a la que solo se llega por reescritura desde `[slug].astro`.

**Tech Stack:** WordPress 7.2 (PHP 8.5, MariaDB 12.3, Imagick) en Coolify; Solid Security Pro 9.0.8; Astro 7 SSR con `@astrojs/node`; pruebas con `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-14-wordpress-sin-cabeza-design.md`. Este plan cubre la fase 3 («Plugin, segunda parte»):
- los módulos 4 a 6 del plugin;
- las decisiones D2, D4, D5, D6, D7 y D9;
- el podcast del día;
- la tabla «Plugins que se retiran», plugin de seguridad incluido.

## Lo que se ha encontrado al preparar el plan (14-dic, solo lectura)

Esto corrige o concreta el diseño, y las tareas ya lo tienen en cuenta:

- **Seguridad:**
  - WP Cerber no está instalado en ninguna parte. Solo queda su cargador, `mu-plugins/aaa-wp-cerber.php`, que busca `plugins/wp-cerber/` y no la encuentra.
  - El único plugin de seguridad real es Solid Security Pro 9.0.8, activo en producción y sin claves de licencia (`ithemes-updater-keys` vacío).
  - En cms no está: al montar la copia se desinstaló, sin carpeta, sin ajustes y sin tablas. **Hoy `cms/wp-login.php` es público, con las cuentas de producción y sin bloqueo por intentos.** Por eso va en la tarea 1.
  - El captcha de producción (hCaptcha) tiene claves ligadas al dominio www: en cms dejaría a todos fuera.
- **Páginas especiales:** no son galerías de fotos. Las 10 de fiestas, ferias, carnaval y Canteros son lectores de un PDF:
  - 5 con el widget de flipbook (`book_id`);
  - 5 con un visor HTML propio que carga un PDF de `uploads`;
  - Canteros lleva además un vídeo de YouTube.

  Aparte está el índice `fiestas-celebraciones-levante-almeriense`, que solo tiene `[aa_ediciones coleccion="2026"]`. Cada cuadernillo (`aa_edicion`) apunta a su página. Marau ya tiene su página propia en Astro.
- **Plugins:**
  - WP Rocket y Solid ya no están en cms.
  - CookieYes, GeneratePress Pro y el snippet 11 ya están apagados.
  - El snippet 10 (CORS de los PDF) solo servía al visor dentro de la página. Con una tarjeta que abre el PDF, sobra.
- **Retirar Elementor no cambia ninguna noticia:**
  - la única noticia hecha con Elementor (15402, `accidentes-trenes-responsabilidades-ii`) ya sale por la API con su texto plano guardado;
  - `[elementor-template]` solo aparece en páginas que Astro ya sustituye (secciones, portada, `informativos`, Marau y `accidentes-de-trenes…`);
  - ninguna noticia usa atajos de Post Grid, Code Snippets ni de la analítica.
- **IP detrás del proxy:** Traefik solo se fía de `X-Forwarded-For` cuando viene de las IP de Cloudflare (`forwardedHeaders.trustedIPs`). A cualquier otro cliente se lo sustituye por su IP real, así que Solid puede leer esa cabecera sin que nadie se invente la IP.
- **D9:** ninguna de las 13 campañas lleva código de red, así que hoy no hace falta aviso de cookies.
- **Transcripción:** los servicios admiten 25 MB por audio. Los informativos diarios (unos 40 MB) no caben; las declaraciones y entrevistas, sí.

## Global Constraints

- **Dónde se trabaja:** solo en el worktree `~/Documentos/ActualidadAL-wordpress`, rama `wordpress-sin-cabeza` (= `main` = 2503ab6). No se toca el checkout principal `~/Documentos/ActualidadAL`.
- **Identidad de los commits:** la misma que los commits anteriores de la rama. Antes de cada commit:
  ```
  export GIT_AUTHOR_NAME="$(git log -1 --format=%an)" GIT_AUTHOR_EMAIL="$(git log -1 --format=%ae)" GIT_COMMITTER_NAME="$(git log -1 --format=%cn)" GIT_COMMITTER_EMAIL="$(git log -1 --format=%ce)"
  ```
  Cada mensaje termina con:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01NY2FPLKpSwhjo3RH5QV7EY
  ```
- **Cambios en cms:** solo con `wordpress/cms/desplegar.sh`, `configurar.php` y los comandos de wp-cli del plugin. Nunca se publica, edita ni borra contenido.
  - La única excepción es la conversión de las páginas especiales (tarea 10), y va con el OK de Jorge.
  - La prueba de humo del formulario crea un mensaje y lo borra.
- **Pruebas de cms que escriben:** van dentro de `START TRANSACTION … ROLLBACK` en un solo `wp eval`, así que no queda nada.
  - Dentro de esas pruebas no hay DDL. Las tablas las crea el despliegue.
  - Los correos se interceptan con `pre_wp_mail`, y las llamadas a servicios externos con `pre_http_request`.
  - Las líneas `use function` van al principio del código de cada `wp eval`.
- **Secretos:** nunca se imprimen: `ALMANZORA_CLAVE`, `ALMANZORA_TRANSCRIPCION_CLAVE`, `OPENROUTER_API_KEY`, `TRANSCRIPCION_API_KEY` y el token de Coolify.
  - En PHP se leen con `getenv()` y se comparan con `hash_equals` dentro del propio PHP.
  - Para saber si una variable tiene valor se usa `test -n` o un booleano, nunca su contenido.
- **Escritura en WordPress (spec, «Cómo escribe Astro en WordPress»):** solo desde el servidor de Astro, con la cabecera `X-Almanzora-Clave`, comprobada por `clave_de_astro()` (`inc/estadisticas.php`). Sin clave en cms, todo endpoint de escritura responde 401.
- **Claves (spec):**
  - OpenRouter se queda en Astro. El texto alternativo lo pide el gestor a Astro.
  - La de transcripción va en cms como `ALMANZORA_TRANSCRIPCION_CLAVE`.
- **galeon es compartido y la tienda va primero:** la página del lector nunca espera más de 3 s al gestor por la caché del asistente, y lo que Astro lee del gestor se guarda en memoria (`recordar`).
- **Fechas:** la zona es `Europe/Madrid`. «El día» de una noticia es su día en Madrid.
- **Pantallas del escritorio:**
  - el menú «Mensajes» cuelga del menú «Almanzora» (`almanzora-astro`);
  - el permiso es `edit_others_posts`: editores y administradores, nunca autores.
- **Estilo:** comentarios y textos en español. El PHP va en `namespace Almanzora\Astro`, y cada módulo nuevo se carga desde `almanzora-astro.php`.
- **Sin dependencias nuevas** de npm ni de Composer.
- **Antes de compilar Astro**, la CI de la tienda tiene que estar parada:
  ```
  cd ~/Documentos/oveja-bohemia && gh run list --branch main --status in_progress --json databaseId --jq length
  ```
  tiene que imprimir 0.
- **Pruebas:**
  - Astro: `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress`. Desde la tarea 2, `test:wordpress` ejecuta los dos ficheros `scripts/probar-wordpress.mjs` y `scripts/probar-wordpress-servicios.mjs`.
  - cms: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`.
  - Frente: `FRENTE=https://almerianoticias24h.es CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test scripts/probar-frente.mjs`.
- **Hace falta el OK de Jorge** (tarea 10) para:
  - subir la rama;
  - añadir `ALMANZORA_TRANSCRIPCION_CLAVE` al servicio de cms en Coolify y reiniciarlo;
  - convertir las páginas especiales en cms;
  - redesplegar almerianoticias24h.es.

## Review Focus

1. **cms caído o lento cuando un lector envía el formulario.** El lector recibe en 10 s como mucho el aviso «escríbenos al correo». El mensaje entero queda en el registro de Astro, porque es la única copia. Prueba en la tarea 2.
2. **Una foto de móvil hecha en vertical, o una imagen dañada:**
   - la vertical sale derecha y sin GPS;
   - una imagen dañada sin GPS se sube igual;
   - una que lleva GPS y no se puede limpiar se rechaza con un mensaje claro.

   Pruebas en la tarea 5.
3. **Intentos de acceso detrás del proxy de Coolify.** El bloqueo cae sobre la IP de quien ataca (`X-Forwarded-For`), no sobre la del proxy, que es la de toda la redacción. Prueba en la tarea 1.
4. **Una noticia publicada de madrugada.** El podcast del día es el de su día en Madrid, no el del día en UTC. Prueba en la tarea 4.
5. **Una noticia corregida después de que alguien pidiera su traducción.** La caché no sirve la traducción del texto viejo: la llave lleva una huella del texto. Prueba en la tarea 3.

---

### Task 1: Plugin de seguridad en cms

**Files:**
- Modify: `wordpress/cms/desplegar.sh`
- Modify: `wordpress/cms/configurar.php`
- Modify: `WORDPRESS.md` (sección de seguridad, más los avisos para la fase 4)
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: Solid Security Pro 9.0.8 de la copia del Plesk, en `galeon:/root/migracion-almanzora/httpdocs/wp-content/plugins/ithemes-security-pro/`.
- Produces: nada que usen otras tareas.

**Decisión (spec: «lo elige el constructor tras revisar sus ajustes»):** se queda Solid Security Pro, la misma versión que en producción. Es el único que de verdad protege hoy el escritorio, y el volcado del día D traerá sus ajustes de producción. En cms:
- el captcha va apagado, porque sus claves de hCaptcha son de www (vuelve con Cloudflare en la fase 4);
- la IP se lee de `X-Forwarded-For`, que pone Traefik;
- se borra el cargador muerto de Cerber.

- [ ] **Step 1: Escribir las pruebas que fallan** en `probar-cms.mjs`:

```js
test('seguridad: Solid protege el acceso y bloquea a quien ataca, no al proxy', { skip: !SSH }, () => {
  const salida = wpcli('eval', `$_SERVER['REMOTE_ADDR'] = '10.0.1.5'; $_SERVER['HTTP_X_FORWARDED_FOR'] = '203.0.113.9';
    $m = fn ($id) => class_exists('ITSEC_Modules') && ITSEC_Modules::is_active($id);
    echo wp_json_encode([is_plugin_active('ithemes-security-pro/ithemes-security-pro.php'), $m('brute-force'), $m('ban-users'),
      $m('recaptcha'), class_exists('ITSEC_Lib') ? ITSEC_Lib::get_ip() : null, file_exists(WPMU_PLUGIN_DIR . '/aaa-wp-cerber.php')]);`);
  assert.deepEqual(JSON.parse(salida), [true, true, true, false, '203.0.113.9', false]);
});

test('seguridad: la página de acceso no pide un captcha que en cms no funciona', async () => {
  const r = await pedir('/wp-login.php');
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.cuerpo, /hcaptcha|recaptcha|turnstile/i);
});
```

- [ ] **Step 2: Ejecutar** `CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern="seguridad" scripts/probar-cms.mjs`. Expected: FAIL, porque el plugin no está activo y el cargador de Cerber existe.

- [ ] **Step 3: Implementar.**
  - **`desplegar.sh`:** en la parte remota, antes de `configurar.php`:
    1. Si en el contenedor no existe `wp-content/plugins/ithemes-security-pro`, se copia con `docker cp` desde la copia del Plesk y se le aplica `chown -R 33:33`. Antes se comprueba con `grep -q 'Version: 9.0.8'` que la cabecera del fichero principal es la 9.0.8.
    2. Se borra `wp-content/mu-plugins/aaa-wp-cerber.php` si existe.
    3. Se ejecuta `wp.sh plugin activate ithemes-security-pro`. Va en un proceso aparte para que `configurar.php` ya encuentre el plugin cargado.
  - **`configurar.php`:** un bloque con `class_exists('ITSEC_Modules')`. Si falta la clase, imprime `AVISO: Solid Security no está cargado`. Si está:
    - activa `brute-force` y `ban-users`;
    - desactiva `recaptcha`;
    - pone `ITSEC_Modules::set_setting('global', 'proxy', 'manual')` y `('global', 'proxy_header', 'HTTP_X_FORWARDED_FOR')`;
    - solo cambia lo que no está ya así, e imprime cada paso.

    Antes de escribirlo, se comprueba en `ithemes-security-pro/core/modules.php` de la copia el nombre y la firma de `activate`, `deactivate`, `is_active` y `set_setting`.
  - **`WORDPRESS.md`:** qué plugin se queda y por qué. Añadir a la lista de la fase 4:
    - con Cloudflare, `proxy_header` pasa a `HTTP_CF_CONNECTING_IP`;
    - el captcha vuelve con claves que admitan cms (o con Turnstile);
    - Cloudflare corta a los 100 s.

- [ ] **Step 4: Desplegar en cms y ejecutar la batería entera de cms.** Expected: PASS. Después se comprueba a mano que `https://cms.actualidadalmanzora.es/wp-admin/` sigue llevando a `wp-login.php` (302) y no a un bloqueo.

- [ ] **Step 5: Commit:** `feat(cms): Solid Security protege el escritorio de cms, sin captcha y con la IP del proxy`.

### Task 2: Formulario de contacto guardado en «Mensajes»

**Files:**
- Create: `wordpress/almanzora-astro/inc/contacto.php`
- Modify: `wordpress/almanzora-astro/almanzora-astro.php` (require)
- Modify: `wordpress/almanzora-astro/inc/portal.php`: en la pantalla «Ajustes», el campo «Avisar de los mensajes a».
- Create: `src/lib/wordpress/gestor.ts`
- Create: `src/lib/wordpress/contacto.ts`
- Modify: `src/pages/api/contacto.ts`, `src/middleware.ts` (quitar el 404 de `/api/contacto`) y `src/pages/contacto.astro`
- Create: `scripts/probar-wordpress-servicios.mjs`
- Modify: `package.json`: `"test:wordpress": "node --test scripts/probar-wordpress.mjs scripts/probar-wordpress-servicios.mjs"`.
- Modify: `WORDPRESS.md`
- Test: `scripts/probar-cms.mjs`, `scripts/probar-wordpress-servicios.mjs`

**Interfaces:**
- Produces (PHP):
  - CPT `almanzora_mensaje`:
    - `public` false, `show_ui` true, `show_in_menu` `'almanzora-astro'`, `show_in_rest` false;
    - `map_meta_cap` true;
    - capacidades primitivas a `edit_others_posts`, salvo `create_posts`, que va a `do_not_allow`.
  - Metas de cada mensaje: `almanzora_intencion`, `almanzora_nombre`, `almanzora_email`, `almanzora_telefono`, `almanzora_empresa`, `almanzora_servicio`, `almanzora_presupuesto`, `almanzora_origen`, `almanzora_estado` y `almanzora_nota`.
  - `const ESTADOS_MENSAJE = ['nuevo', 'en-curso', 'cerrado', 'descartado'];`
  - `const INTENCIONES_CONTACTO = ['anunciarse', 'redaccion', 'institucional'];`
  - `function aviso_contacto(): string`: la opción `almanzora_aviso_contacto` si es un correo válido; si no, `'actualidadalmanzora@gmail.com'` (D2). No sale en `/portal`.
  - `function guardar_mensaje(array $datos): int|\WP_Error`:
    - el título es `"{nombre} · {intención}"`, el contenido es el mensaje y el estado es `private`;
    - sanea igual que Astro, con `sanitize_text_field` y los topes de `api/contacto.ts`;
    - `is_email` obligatorio, mensaje de 10 caracteres como mínimo e intención de la lista.
  - `function avisar_mensaje(int $id): bool`: `wp_mail` a `aviso_contacto()`.
    - Asunto: `[Web] {etiqueta de la intención}: {nombre}`.
    - Cabecera `Reply-To` con el nombre y el correo del remitente, sin saltos de línea.
    - En el cuerpo van los campos, el mensaje y el enlace a `post.php?post={id}&action=edit`.
  - `POST almanzora/v1/contacto`, con `permission_callback` `clave_de_astro`:
    - 201 `{id}` si se guarda;
    - 400 si los datos no valen;
    - si falla el correo, se guarda igual y responde 201.
  - Pantalla de edición: datos de solo lectura, un desplegable de estado y una nota, guardados con nonce y `current_user_can('edit_post', $id)`. Columnas: fecha, nombre, correo, intención, servicio y estado.
- Produces (Astro):
  - `gestor.ts`:
    - `export function gestorActivo(): boolean`: `wordpress` y `ALMANZORA_CLAVE` tienen valor.
    - `export async function pedirAlGestor(ruta: string, opciones: { metodo?: 'GET' | 'POST'; cuerpo?: unknown; esperaMs: number }): Promise<Response>`: llama a `wordpress + '/wp-json/almanzora/v1/' + ruta` con `x-almanzora-clave`, JSON y `AbortSignal.timeout(esperaMs)`.
    - `export function claveDeAstroValida(dada: string | null): boolean`: compara con `timingSafeEqual` sobre los hashes sha256 de las dos claves.
  - `contacto.ts`: `export async function guardarContactoWP(datos: NuevoContacto): Promise<number>`. Espera 10 s como mucho y lanza un error si la respuesta no es 2xx.

- [ ] **Step 1: Escribir las pruebas que fallan.**

  **En `probar-cms.mjs`:**
  - `contacto: sin clave no se guarda`: un POST a `/wp-json/almanzora/v1/contacto` sin cabecera y con la cabecera `'mala'` responde 401 las dos veces.
  - `contacto: se guarda como mensaje privado y avisa a la redacción`. Dentro de una transacción, con `pre_wp_mail` guardando los argumentos y devolviendo true, se envía con `rest_do_request` este cuerpo:
    ```
    intencion 'anunciarse', nombre "Ana\r\nBcc: robo@example.org", email 'ana@example.org',
    servicio 'lateral', presupuesto 'hasta-150', mensaje 'Quiero anunciar mi tienda en Vera.', origen 'https://www.google.com/'
    ```
    Más dos envíos malos: intención `'otra'` y correo `'no-es-correo'`.
    ```js
    assert.deepEqual([estado, tipo, privado, fase, email], [201, 'almanzora_mensaje', 'private', 'nuevo', 'ana@example.org']);
    assert.equal(mensaje, 'Quiero anunciar mi tienda en Vera.');
    assert.deepEqual([correos, para], [1, 'actualidadalmanzora@gmail.com']);
    assert.match(cabeceras, /^Reply-To: .*ana@example\.org/m);
    assert.doesNotMatch(cabeceras + asunto, /Bcc/i);
    assert.deepEqual(malos, [400, 400]);
    ```
  - `contacto: los mensajes solo los ven editores y administradores`:
    ```js
    // [$tipo->public, $tipo->show_in_rest, autor edit_posts, editor edit_posts, editor create_posts]
    assert.deepEqual(JSON.parse(salida), [false, false, false, true, false]);
    ```

  **En `probar-wordpress-servicios.mjs` (nuevo):**
  - Arranque común en `before()`, con un WordPress falso y un OpenRouter falso en `127.0.0.1`.
    - Variables: `WORDPRESS_URL`, `WORDPRESS_PORTAL=1`, `ALMANZORA_CLAVE='clave-de-prueba'`, `OPENROUTER_API_KEY='prueba'`, `OPENROUTER_URL=<falso>/v1/chat/completions` y `ASTRO_NODE_AUTOSTART='disabled'`; sin `DATABASE_URL`.
    - Se importa `dist/server/entry.mjs`.
    - `console.error` se envuelve antes de importar, para poder leer los avisos.
    - El portal falso lleva `ajustes.contactoEmail = 'redaccion@example.org'`.
  - Prueba `contacto: el formulario guarda en el gestor y no da el correo como única vía`:
    1. Un POST a `/api/contacto` con `origin` y un cuerpo válido responde 200 `{ ok: true, id: 41 }`. El WordPress falso recibe `clave === 'clave-de-prueba'` y un cuerpo sin IP ni `user-agent`.
    2. Con `web: 'x'` (el señuelo) responde 200 y el falso no recibe nada.
    3. Con el falso respondiendo 500, responde 503 con un `error` que menciona «correo», y `console.error` recibe una línea con `NO SE PUDO GUARDAR` y el mensaje.
    4. En `GET /contacto`, ningún atributo `props` de `astro-island` contiene `redaccion@example.org`, porque en modo WordPress el formulario ya no abre el `mailto:`.

- [ ] **Step 2: Ejecutar las dos baterías.** Expected: FAIL. No existe la ruta del gestor, y `/api/contacto` responde 404 en modo WordPress.

- [ ] **Step 3: Implementar.**
  - **`/api/contacto`:** en modo WordPress usa `guardarContactoWP` si `gestorActivo()`; si no, Postgres como hasta ahora. La validación, el señuelo, el límite y el registro de error no cambian.
  - **`contacto.astro`:** `correo={wordpress && !gestorActivo() ? correo : undefined}`.
  - **`WORDPRESS.md`:** «Mensajes», a quién avisa y cómo se cambia.

- [ ] **Step 4: Desplegar en cms, compilar y ejecutar las dos baterías.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat: el formulario de contacto se guarda en «Mensajes» del gestor y avisa por correo`.

### Task 3: Caché del asistente en WordPress

**Files:**
- Create: `wordpress/almanzora-astro/inc/asistente.php`
- Modify: `wordpress/almanzora-astro/inc/estadisticas.php`:
  - `crear_tablas_estadisticas()` pasa a llamarse `crear_tablas()` y crea también la tabla de la caché;
  - `VERSION_BD` pasa a `'3'`;
  - `limpiar_estadisticas()` borra la caché de más de `DIAS_ASISTENTE = 365` días.
- Modify: `wordpress/cms/configurar.php`: llama a `crear_tablas()` e imprime `tablas del plugin al día`.
- Modify: `src/lib/asistente/cache.ts`, `src/pages/api/asistente.ts`
- Test: `scripts/probar-cms.mjs`, `scripts/probar-wordpress-servicios.mjs`

**Interfaces:**
- Produces (PHP):
  - La tabla `tabla('asistente')`, con estas columnas:
    - `llave varchar(191) NOT NULL` como clave primaria;
    - `texto mediumtext NOT NULL`;
    - `creada datetime NOT NULL`;
    - el índice `KEY creada`.
  - `function leer_asistente(string $llave): ?string`
  - `function guardar_asistente(string $llave, string $texto): bool`: inserta, o sustituye si la llave ya existe.
  - `GET almanzora/v1/asistente?llave=…` y `POST almanzora/v1/asistente {llave, texto}`, los dos con `clave_de_astro`.
    - GET responde 200 `{texto}` o 404.
    - POST responde 200 `{guardado: true}`.
    - Una llave que no cumpla `^[a-z0-9:_.%\-]{1,191}$`, o un texto vacío o de más de 20.000 caracteres, da 400.
- Produces (Astro):
  - `cache.ts`:
    - `export function huellaDe(titulo: string, texto: string): string`: los 16 primeros caracteres hexadecimales de `sha256(titulo + '\n' + texto)`.
    - `clave(tipo, slug, accion, idioma?, huella?)` añade la huella como quinto trozo. Si el resultado pasa de 191 caracteres o lleva algo fuera de `[a-z0-9:_.%-]`, la llave es `'h:' + sha256(resultado)`.
    - En modo WordPress con `gestorActivo()`:
      - `leer` hace un GET que espera 3 s como mucho; un 404 o un error dan `null`, con un aviso como mucho por minuto;
      - `guardar` hace un POST que espera 5 s como mucho; un error se registra y no rompe la respuesta.
  - `asistente.ts` pasa `huellaDe(pieza.titulo, pieza.texto)` a `clave()` en «fácil» y en «traducir».

- [ ] **Step 1: Escribir las pruebas que fallan.**

  **En `probar-cms.mjs`:**
  - `asistente: sin clave no se lee ni se escribe`: GET y POST sin clave responden 401.
  - `asistente: guarda, devuelve y rechaza lo raro`. Dentro de una transacción, con `rest_do_request`:
    ```js
    // [POST bueno, GET de la misma llave, texto devuelto, GET de llave desconocida, POST llave 'con espacios', POST texto de 20.001]
    assert.deepEqual(JSON.parse(salida), [200, 200, 'Explicado fácil', 404, 400, 400]);
    ```
    La llave buena es `'noticia:ensayo:facil::0123456789abcdef'`.

  **En `probar-wordpress-servicios.mjs`:**
  - El WordPress falso guarda la caché en un `Map` y sirve dos noticias, `ensayo` y `ensayo-corregida`, con el mismo título y textos distintos.
  - El OpenRouter falso cuenta las llamadas y responde `'Texto explicado.'`.
  - Prueba `asistente: la caché vive en el gestor y cambia si cambia la noticia`:
    ```js
    // 1.ª petición «fácil» de ensayo: deCache false, 1 llamada al modelo; el gestor recibe un POST con una llave /:facil::[a-f0-9]{16}$/
    // 2.ª igual: deCache true y sigue en 1 llamada
    // «fácil» de ensayo-corregida: otra llave (la parte de la huella es distinta) y 2 llamadas
    // con el GET del gestor respondiendo 500: la respuesta llega igual (200) y el modelo se llama otra vez
    ```

- [ ] **Step 2: Ejecutar las dos baterías.** Expected: FAIL.

- [ ] **Step 3: Implementar.**

- [ ] **Step 4: Desplegar en cms, compilar y ejecutar las dos baterías.** Expected: PASS. El despliegue imprime `tablas del plugin al día`.

- [ ] **Step 5: Commit:** `feat: la caché del asistente se guarda en el gestor y caduca al cambiar la noticia`.

### Task 4: El podcast del día dentro de cada noticia

**Files:**
- Create: `src/lib/wordpress/podcastDelDia.ts`
- Modify: `src/pages/entrada/[slug].astro`
- Test: `scripts/probar-wordpress-servicios.mjs`

**Interfaces:**
- Consumes: `recordar`, `leerWP`, `esPublico`, `fechaUTC` y `urlHttp` de `cliente.ts`; `tipoDelTitulo` de `lib/cms/episodios.ts`.
- Produces:
  - `export function diaDeMadrid(iso: string): string`: devuelve `YYYY-MM-DD` con `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' })`.
  - `export async function podcastDelDia(publicadaEn: string): Promise<{ id: number; slug: string; titulo: string } | null>`.

Cómo funciona `podcastDelDia`:
- Pide `wp/v2/podcast` con `status=publish`, `after=<día−1>T00:00:00`, `before=<día+2>T00:00:00`, `per_page=20` y los mismos `_fields` que `episodiosWP`.
- La ventana es ancha a propósito: el día se decide en Astro con `diaDeMadrid(date_gmt)`, sin depender de cómo interprete WordPress la zona.
- Se queda con los públicos que tienen `audio_file`. Gana el primero de tipo `informativo`; si no hay, cualquiera de ese día, como el snippet 5.
- Se guarda 600 s por día con `recordar`. Si falla, devuelve `null` y la noticia sale sin el recuadro.

Lo que pinta la noticia, solo en modo WordPress y dentro de `#cuerpo-lectura`, antes del cuerpo:
- un recuadro con el título enlazado a `/podcast/<slug>`;
- `<audio controls preload="none" src="/podcast-download/<id>/<slug>.mp3">`, la ruta que cuenta la escucha.

`ReproductorAudio` ya viste los audios de ese contenedor.

- [ ] **Step 1: Escribir la prueba que falla** (`podcast del día: el de su día en Madrid, con Informativo primero`). El WordPress falso sirve en `/wp/v2/podcast` estos episodios y guarda los parámetros que recibe:
  ```js
  { id: 501, slug: 'agenda-cultural', title: 'Agenda Cultural', date_gmt: '2025-01-05T08:00:00' },
  { id: 502, slug: 'informativo-05-01-2025', title: 'Informativo 05/01/2025', date_gmt: '2025-01-05T07:00:00' },
  { id: 503, slug: 'informativo-06-01-2025', title: 'Informativo 06/01/2025', date_gmt: '2025-01-05T23:30:00' }, // 00:30 en Madrid del día 6
  ```
  ```js
  assert.match(await html('/ensayo/'), /\/podcast-download\/502\/informativo-05-01-2025\.mp3/); // noticia 2025-01-05T12:00:00
  assert.match(await html('/madrugada/'), /\/podcast-download\/503\//);                      // noticia 2025-01-05T23:45:00
  assert.doesNotMatch(await html('/sin-podcast/'), /podcast-download/);                         // noticia 2025-03-01
  assert.ok(parametros.every(q => q.has('after') && q.has('before')));
  ```

- [ ] **Step 2: Compilar y ejecutar.** Expected: FAIL, porque no hay recuadro.

- [ ] **Step 3: Implementar.**

- [ ] **Step 4: Compilar y ejecutar las dos baterías de Astro.** Expected: PASS. Si la prueba antigua de `probar-wordpress.mjs` compara el HTML de la noticia `ensayo` y ahora falla por el recuadro, se ajusta esa comprobación y se apunta una «Ruling».

- [ ] **Step 5: Commit:** `feat(frente): cada noticia lleva el podcast de su día`.

### Task 5: Medios en el gestor: GPS fuera, y crédito y licencia

**Files:**
- Create: `wordpress/almanzora-astro/inc/medios.php`
- Modify: `wordpress/almanzora-astro/inc/noticia.php`: `datos_noticia()` añade `fotoCredito`.
- Modify: `src/lib/cms/types.ts` (`imagenCredito?: string | null`), `src/lib/wordpress/noticias.ts` y `src/pages/entrada/[slug].astro`
- Create: `scripts/fixtures/movil-gps.jpg`
- Test: `scripts/probar-cms.mjs`, `scripts/probar-wordpress-servicios.mjs`

**Interfaces:**
- Produces (PHP):
  - `function tiene_gps(string $ruta): bool`: `exif_read_data` encuentra alguna etiqueta `GPS*`.
  - `function limpiar_metadatos(string $ruta, string $tipo): bool`. Solo actúa con `image/jpeg` y `image/webp`, y devuelve true si reescribió el fichero. Con Imagick:
    1. aplica la orientación de la cámara;
    2. guarda el perfil `icc`;
    3. `stripImage()`;
    4. vuelve a poner el `icc`;
    5. calidad 90;
    6. `writeImage` sobre la misma ruta.

    Si algo lanza una excepción, devuelve false sin tocar el fichero.
  - Filtro `wp_handle_upload` (array `$subida`):
    - si `limpiar_metadatos` falla y `tiene_gps` es cierto, devuelve `['error' => 'No se ha podido quitar la ubicación GPS de la foto. Pásala a JPEG o vuelve a intentarlo.']` y borra el fichero;
    - si falla sin GPS, la subida sigue igual.
  - `const LICENCIAS = ['propia' => 'Propia del diario', 'agencia' => 'Agencia (EFE, Reuters…)', 'cedida' => 'Cedida', 'libre' => 'Libre / dominio público'];` (las mismas de `mediosTipos.ts`).
  - Metas de cada medio: `almanzora_credito` (texto de 120 caracteres como mucho), `almanzora_licencia` (clave de `LICENCIAS` o `''`) y `almanzora_licencia_hasta` (`Y-m-d` o `''`).
    - Se editan con `attachment_fields_to_edit` y `attachment_fields_to_save`.
    - En la lista de medios hay una columna «Licencia» que dice «caducada» si la fecha ya pasó.
  - `function credito_de(int $adjunto): ?string`
  - `datos_noticia()` añade `'fotoCredito' => credito_de((int) get_post_thumbnail_id($id))`.
- Produces (Astro): `Entrada.imagenCredito`, que sale de `almanzora.fotoCredito`. Se pinta junto al pie de la foto principal como `Foto: {crédito}`, detrás del pie si lo hay.

- [ ] **Step 1: Crear el fichero de prueba y escribir las pruebas que fallan.**
  - El fichero se crea una vez, con Pillow:
    - 40×20 píxeles;
    - EXIF `0x0112 = 6` (girar 90°);
    - IFD GPS `0x8825` con `{1: 'N', 2: (36.0, 59.0, 0.0), 3: 'W', 4: (1.0, 51.0, 0.0)}`.
  - Antes de dar la prueba por buena se comprueba con `python3 -c "from PIL import Image; …getexif().get_ifd(0x8825)"` que el GPS está dentro.

  **En `probar-cms.mjs`** (el fichero viaja en base64 dentro del `wp eval` y se escribe en `get_temp_dir()`; se borra al acabar):
  - `medios: una foto de móvil pierde el GPS y queda derecha`:
    ```js
    // [tiene_gps antes, limpiar_metadatos, tiene_gps después, ancho, alto, orientación EXIF que queda (0 si ninguna)]
    assert.deepEqual(JSON.parse(salida), [true, true, false, 20, 40, 0]);
    ```
  - `medios: una imagen dañada se sube si no lleva GPS y se rechaza si lo lleva`:
    - se pasa por `apply_filters('wp_handle_upload', ['file' => $ruta, 'url' => '', 'type' => 'image/jpeg'], 'upload')` el texto `'no es una foto'` guardado como `.jpg`, y también la foto de prueba cortada justo después de su segmento EXIF;
    - la primera no lleva `error`;
    - la segunda lleva un `error` que contiene «GPS».
  - `medios: crédito y licencia se guardan y el crédito llega a la noticia`. Dentro de una transacción, con la imagen destacada de una noticia publicada, se pasa por `attachment_fields_to_save`:
    - `['almanzora_credito' => 'EFE / Juan', 'almanzora_licencia' => 'agencia', 'almanzora_licencia_hasta' => '2027-01-31']`;
    - después, otra vez con licencia `'robada'`.
    ```js
    // [datos_noticia($noticia)['fotoCredito'], licencia guardada, licencia tras 'robada', los tres campos salen en attachment_fields_to_edit]
    assert.deepEqual(JSON.parse(salida), ['EFE / Juan', 'agencia', '', true]);
    ```

  **En `probar-wordpress-servicios.mjs`:** la noticia `completa` lleva `almanzora.fotoCredito: 'EFE / Prueba'` y su página contiene `Foto: EFE / Prueba`.

- [ ] **Step 2: Ejecutar las dos baterías.** Expected: FAIL.

- [ ] **Step 3: Implementar.**

- [ ] **Step 4: Desplegar en cms, compilar y ejecutar las dos baterías.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): las fotos se suben sin GPS y llevan crédito y licencia`.

### Task 6: Texto alternativo y transcripción desde la biblioteca de medios

**Files:**
- Create: `wordpress/almanzora-astro/inc/medios-ia.php`, `wordpress/almanzora-astro/medios-ia.js`
- Create: `src/lib/medios/describirFoto.ts`, `src/pages/api/gestor/alt.ts`
- Modify: `src/pages/api/admin/alt.ts`: usa `describirFoto`, sin cambiar lo que hace.
- Modify: `wordpress/cms/compose.yaml`: `ALMANZORA_TRANSCRIPCION_CLAVE=${ALMANZORA_TRANSCRIPCION_CLAVE}`. El cambio en Coolify es de la tarea 10.
- Modify: `WORDPRESS.md`
- Test: `scripts/probar-cms.mjs`, `scripts/probar-wordpress-servicios.mjs`

**Interfaces:**
- Consumes: `claveDeAstroValida` (tarea 2); `describirImagen`, `limpiarAlt` y `preguntarAlModelo` de Astro.
- Produces (Astro):
  - `describirFoto.ts`:
    - `export function imagenValida(valor: unknown): string | null`: un `data:image/(jpeg|png|webp);base64,` de 400.000 caracteres como mucho, o null.
    - `export async function describirFoto(imagen: string, contexto?: string): Promise<string>`: llama al modelo con temperatura 0 y 120 tokens como mucho, pasa la respuesta por `limpiarAlt` y lanza un error si queda vacía.
  - `POST /api/gestor/alt {imagen, contexto?}`:
    - 401 si `claveDeAstroValida(x-almanzora-clave)` es falso;
    - 400 si la imagen no es válida;
    - 429 si pasa de 60 por minuto (`consumir('alt:gestor', …)`);
    - 200 `{alt}`.
- Produces (PHP):
  - `function frente(): string`: `rtrim(getenv('ALMANZORA_FRENTE'), '/')`.
  - `function foto_reducida(int $id): ?string`: con `wp_get_image_editor`, a 768 px de ancho como mucho, JPEG de calidad 80 y en `data:` base64. Null si pasa de 400.000 caracteres. El fichero intermedio va a `wp_tempnam()` y se borra siempre.
  - `function limite_ia(int $usuario): bool`: 60 por minuto y usuario, con un transitorio.
  - `function sugerir_alt(int $id)`:
    - hace `wp_remote_post(frente() . '/api/gestor/alt')` con `x-almanzora-clave` y 30 s de espera;
    - como contexto lleva el título de la entrada a la que pertenece la foto, recortado a 200 caracteres;
    - guarda el resultado en `_wp_attachment_image_alt` y devuelve `['alt' => …]`;
    - si falla, devuelve un `WP_Error` 502 con un texto que se entienda.
  - `const MAX_AUDIO_BYTES = 26214400;`
  - `function transcribir_audio(int $id)`. Solo admite `audio/*`.
    - Sin `getenv('ALMANZORA_TRANSCRIPCION_CLAVE')`: 503 «Falta la clave de transcripción».
    - De más de 25 MB: 413 «El audio pesa N MB y el servicio admite 25».
    - Si no, sube el audio en multipart a `getenv('ALMANZORA_TRANSCRIPCION_URL') ?: 'https://api.groq.com/openai/v1/audio/transcriptions'` con:
      - `model = getenv('ALMANZORA_TRANSCRIPCION_MODELO') ?: 'whisper-large-v3-turbo'`;
      - `language = es`;
      - `response_format = json`;
      - `set_time_limit(300)` y 240 s de espera.
    - Guarda `text` en la descripción (`post_content`) y devuelve `['texto' => …]`.
  - `POST almanzora/v1/medios/(?P<id>\d+)/alt` y `…/transcripcion`, con `permission_callback`:
    - `current_user_can('upload_files') && current_user_can('edit_post', $id)`;
    - además, `limite_ia` (429 si se pasa).
  - En `attachment_fields_to_edit`, un campo `almanzora_ia` de tipo html:
    - en las imágenes, el botón «Sugerir texto alternativo»;
    - en los audios, el botón «Transcribir»;
    - en los dos, un `<span>` de estado.
  - `medios-ia.js`, cargado con `wp_enqueue_media` en la biblioteca y el editor:
    - delega los clics y llama con `wp.apiFetch`;
    - rellena el campo de texto alternativo o de descripción de la ficha abierta y lanza `change` para que la biblioteca lo vea;
    - en «Transcribir», si ya hay descripción, pide confirmación antes («Sustituirá la descripción actual»).

- [ ] **Step 1: Escribir las pruebas que fallan.**

  **En `probar-cms.mjs`:**
  - `medios IA: sin sesión no se pide nada`: un POST a `/wp-json/almanzora/v1/medios/1/alt` responde 401.
  - `medios IA: el texto alternativo se pide al frente con la clave y una foto pequeña`.
    - Dentro de una transacción, como el primer administrador y con `pre_http_request` guardando la petición. La foto se crea en la prueba: un JPEG de 1200×800 hecho con Imagick en `get_temp_dir()`, dado de alta con `wp_insert_attachment` y borrado al acabar. Así la prueba no depende de lo que haya en la biblioteca.
    - El falso devuelve `{"alt":"Un pastor con ovejas"}`.
    - El PHP compara la clave con `hash_equals` y solo devuelve el booleano.
    ```js
    // [estado, alt devuelto, URL llamada === frente() . '/api/gestor/alt', clave correcta, imagen empieza por data:image/jpeg;base64,, longitud <= 400000, ancho de la imagen enviada <= 768, alt guardado]
    assert.deepEqual(JSON.parse(salida), [200, 'Un pastor con ovejas', true, true, true, true, true, 'Un pastor con ovejas']);
    ```
  - `medios IA: transcribir pide la clave, rechaza lo grande y guarda el texto`.
    - Dentro de una transacción, como administrador, se dan de alta dos adjuntos `audio/mpeg` que apuntan a ficheros temporales: uno de 1 KB y otro de 26 MB hecho con `ftruncate` (no ocupa disco). Se borran al acabar.
    - Primero sin la variable de entorno; después con `putenv('ALMANZORA_TRANSCRIPCION_CLAVE=prueba')`.
    - El falso devuelve `{"text":"Hola desde el pleno"}`.
    ```js
    // [sin clave, grande, pequeño, descripción guardada, URL de Groq, Authorization === 'Bearer prueba', el cuerpo lleva whisper-large-v3-turbo]
    assert.deepEqual(JSON.parse(salida), [503, 413, 200, 'Hola desde el pleno', true, true, true]);
    ```
  - `medios IA: más de 60 peticiones por minuto se frenan`. Dentro de una transacción, `limite_ia($admin)` 61 veces da 60 veces true y la última false.

  **En `probar-wordpress-servicios.mjs`:** `gestor: texto alternativo solo con la clave`.
  - Sin cabecera, o con una mala: 401.
  - Con la clave e `imagen: 'https://example.org/a.jpg'`: 400.
  - Con la clave y un `data:image/jpeg;base64,` pequeño: 200 `{ alt: 'Un pastor con ovejas' }`, con el OpenRouter falso respondiendo `'«Foto de un pastor con ovejas.»'`. El falso recibió una parte `image_url`.

- [ ] **Step 2: Ejecutar las dos baterías.** Expected: FAIL.

- [ ] **Step 3: Implementar.** Se comprueba a mano en el escritorio de cms, con una sesión de Jorge si la presta (no se generan cookies de administrador), que los dos botones aparecen en la ficha del medio. Si no hay sesión, se deja dicho en el libro de la tarea y Jorge lo mira en la tarea 10.

- [ ] **Step 4: Desplegar en cms, compilar y ejecutar las dos baterías.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat: texto alternativo sugerido y transcripción de audios desde la biblioteca de medios`.

### Task 7: Páginas especiales en el gestor: de Elementor a bloques

**Files:**
- Create: `wordpress/almanzora-astro/inc/paginas.php`, `wordpress/almanzora-astro/inc/paginas-cli.php`
- Modify: `wordpress/almanzora-astro/almanzora-astro.php`
- Modify: `WORDPRESS.md`: la conversión entra en la lista del día D, justo después de `configurar.php`.
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: `cuadernillos()` y `flipbooks()` de `inc/ediciones.php`.
- Produces:
  - `function bloques_de_elementor(int $id): ?string`. Recorre `_elementor_data` y devuelve bloques, o null si algún widget no está en esta tabla (así nunca se pierde contenido):

    | Widget | Bloque |
    |---|---|
    | `aal_flipbook` (`book_id`) | `core/file` con el `pdf` del flipbook y su título |
    | `html` con exactamente una URL `.pdf` | `core/file` con ese PDF y el título de la página |
    | `video` con `youtube_url` | `core/embed` (`providerNameSlug: youtube`) |
    | `shortcode` que empieza por `[aa_ediciones` | `core/shortcode` igual |
    | `heading` | `core/heading` |
    | `text-editor` | `core/freeform` |

    El `id` de `core/file` es `attachment_url_to_postid($pdf)`, o se omite si es 0. El marcado de `core/file` es el que guarda el editor de bloques de WordPress 7.2: enlace con el título y botón «Abrir el PDF» que abre en otra pestaña.
  - `function convertir_pagina(int $id, bool $guardar): string`. Devuelve:
    - `'convertida'`;
    - `'ya'` si tiene `_almanzora_convertida`;
    - `'sin-elementor'` si `_elementor_edit_mode` no es `builder`;
    - `'no-convertible'`.

    Con `$guardar`:
    1. `wp_update_post` con el contenido nuevo (deja una revisión);
    2. `delete_post_meta($id, '_elementor_edit_mode')`;
    3. `update_post_meta($id, '_almanzora_convertida', current_time('mysql'))`.

    `_elementor_data` no se toca: para volver atrás basta con devolver `_elementor_edit_mode = builder`.
  - `wp almanzora paginas convertir [--guardar] [--id=<id>]`. Por defecto recorre las páginas publicadas y no guarda nada. Imprime `ID slug resultado` por página y un resumen.
  - Al atajo `[aa_ediciones]` se le quita su función (`init`, prioridad 20) y se registra `tarjetas_cuadernillos($atributos): string`. Filtra por `coleccion`, sin scripts ni estilos en línea, y pinta:
    ```html
    <div class="almanzora-cuadernillos">
      <figure class="almanzora-cuadernillo">
        <a href="{url}"><img src="{portada}" alt=""></a>
        <figcaption><a href="{url}">{titulo}</a> {tipo}</figcaption>
      </figure>
      …
    </div>
    ```
  - `GET almanzora/v1/paginas` (público, `respuesta_publica`): `[{id, slug, modificada}]` de las páginas publicadas, sin contraseña y sin `_elementor_edit_mode = builder`, que estén hechas con bloques (`_almanzora_convertida`, o `<!-- wp:` en el contenido).
    - Así quedan fuera los restos clásicos `themencode-pdf-viewer`, `themencode-pdf-viewer-sc` e `informativo-del-dia`.
    - Entran las tres legales, que `[slug].astro` ya manda a `/legal/` antes de mirar esta lista.

- [ ] **Step 1: Escribir las pruebas que fallan.**
  - `páginas: se convierten las especiales y no las secciones`. Sin guardar:
    ```js
    // [23127 trae wp:file y fiestascuevas2026.pdf, 21714 trae antas2026.pdf, 16598 trae .pdf y wp:embed de youtube,
    //  19476 trae [aa_ediciones coleccion="2026"], convertir_pagina(2393) === 'no-convertible', convertir_pagina(17957) === 'no-convertible',
    //  convertir_pagina(2085) === 'sin-elementor' (política de cookies, hecha con bloques)]
    assert.deepEqual(JSON.parse(salida), [true, true, true, true, true, true, true]);
    ```
  - `páginas: convertir guarda bloques, aparta a Elementor y no se repite`. Dentro de una transacción, `convertir_pagina(23127, true)` y otra vez después:
    ```js
    // [primera, segunda, post_content trae wp:file, _elementor_edit_mode vacío, _elementor_data sigue, sale en /paginas (rest_do_request)]
    assert.deepEqual(JSON.parse(salida), ['convertida', 'ya', true, true, true, true]);
    ```
  - `páginas: el listado público solo trae páginas de bloques`. Un GET a `/wp-json/almanzora/v1/paginas` trae `aviso-legal` y no trae `feria-de-vera-2026` (sigue en Elementor) ni `themencode-pdf-viewer` (página clásica).
  - `cuadernillos: el atajo pinta tarjetas`. `do_shortcode('[aa_ediciones coleccion="2026"]')` contiene 10 veces `class="almanzora-cuadernillo"` y ningún `<script` ni `<style`.

- [ ] **Step 2: Ejecutar.** Expected: FAIL.

- [ ] **Step 3: Implementar.** Antes se comprueba en una página de prueba que el marcado de `core/file` y de `core/embed` coincide con lo que genera `serialize_block`, para que el editor no muestre «bloque no válido». Se hace con `serialize_block(['blockName' => 'core/file', 'attrs' => …, 'innerContent' => …])` en un `wp eval`, sin guardar.

- [ ] **Step 4: Desplegar en cms y ejecutar la batería de cms.** Expected: PASS. Ejecutar también `wp.sh almanzora paginas convertir`, sin `--guardar`. Expected: 11 `convertida` (las 10 especiales y el índice) y el resto `no-convertible` o `sin-elementor`.

- [ ] **Step 5: Commit:** `feat(cms): las páginas especiales de Elementor se convierten en bloques con su PDF`.

### Task 8: Páginas especiales en Astro

**Files:**
- Create: `src/lib/wordpress/paginas.ts`, `src/pages/pagina/[slug].astro`
- Modify: `src/lib/cms/sanitize.ts`, `src/pages/[slug].astro` y `src/pages/sitemap.xml.ts`
- Test: `scripts/probar-wordpress-servicios.mjs`

**Interfaces:**
- Consumes: `GET almanzora/v1/paginas`, `GET almanzora/v1/cuadernillos` y `wp/v2/pages?slug=`; el HTML de `tarjetas_cuadernillos` (tarea 7).
- Produces:
  - `export async function paginasWP(): Promise<Map<string, number>>`: de slug a id, guardado 300 s; si falla, un mapa vacío.
  - `export async function paginaWP(slug: string): Promise<{ id: number; slug: string; titulo: string; html: string; descripcion: string; portada: string | null; modificada: string } | null>`.
    - `portada` es la del cuadernillo cuyo `url` termina en `/<slug>/`.
    - `html` va pasado por `sanitizePagina`.
  - `export function sanitizePagina(html: string): string`. Es la configuración de `sanitizeBody` más:
    - las etiquetas `div` y `span`;
    - las clases permitidas, solo estas:
      - en `div`: `wp-block-file`, `almanzora-cuadernillos` y `wp-block-embed__wrapper`;
      - en `figure`: `almanzora-cuadernillo` y `wp-block-embed`;
      - en `a`: `wp-block-file__button`.
  - **`[slug].astro`:** después de las secciones y antes de las direcciones `-aa`:
    - `informativos` e `informativo-del-dia` dan 301 a `/podcast`;
    - si `(await paginasWP()).has(slug)`, se hace `Astro.rewrite('/pagina/' + slug + Astro.url.search)`.
  - **`/pagina/[slug].astro`:**
    - 404 si `Astro.originPathname` empieza por `/pagina/`;
    - pinta `Layout` con el título y la descripción, el canónico `/<slug>/`, la cabecera, la portada (si la hay), el HTML y el pie, con los mismos huecos laterales de publicidad que la noticia;
    - estilos: `.wp-block-file` como tarjeta con botón «Abrir el PDF», y `.almanzora-cuadernillos` como rejilla de tarjetas.
  - El mapa del sitio añade `/<slug>/` por cada página de `paginasWP()`, con `lastmod` = `modificada`.

- [ ] **Step 1: Escribir la prueba que falla** (`páginas especiales: se pintan limpias y con su portada`). El WordPress falso sirve:
  - `/paginas` → `[{ id: 21873, slug: 'feria-de-vera-2026', modificada: '2026-09-23T10:00:00' }]`;
  - `/cuadernillos` → uno con `url: 'https://www.actualidadalmanzora.es/feria-de-vera-2026/'` y `portada: 'https://example.org/portada-vera.jpg'`;
  - `/wp/v2/pages?slug=feria-de-vera-2026` → este `content.rendered`:
    ```html
    <p>Programa.</p>
    <div class="wp-block-file">
      <a href="https://cms.example/u/Feria-vera2026.pdf">Feria de Vera 2026</a>
      <a href="https://cms.example/u/Feria-vera2026.pdf" class="wp-block-file__button">Abrir el PDF</a>
    </div>
    <script>alert(1)</script>
    <p class="peligro" onclick="x()">Texto</p>
    ```
  ```js
  const pagina = await html('/feria-de-vera-2026/');
  assert.match(pagina, /Feria-vera2026\.pdf/);
  assert.match(pagina, /class="wp-block-file"/);
  assert.match(pagina, /portada-vera\.jpg/);
  assert.doesNotMatch(pagina, /alert\(1\)|onclick|peligro/);
  assert.match(pagina, /<link rel="canonical" href="[^"]*\/feria-de-vera-2026\/"/);
  assert.equal((await pedir('/pagina/feria-de-vera-2026')).status, 404);
  assert.equal((await pedir('/informativos/')).headers.get('location'), '/podcast');
  assert.match(await (await pedir('/sitemap.xml')).text(), /\/feria-de-vera-2026\//);
  ```

- [ ] **Step 2: Compilar y ejecutar.** Expected: FAIL.

- [ ] **Step 3: Implementar.**

- [ ] **Step 4: Compilar y ejecutar las dos baterías de Astro, `npx tsc --noEmit` y `npx astro check`.** Expected: PASS y 0 errores.

- [ ] **Step 5: Commit:** `feat(frente): las páginas de WordPress se pintan en Astro con su PDF y su portada`.

### Task 9: Retirada de los plugins que sobran

**Files:**
- Create: `wordpress/almanzora-astro/escritorio.css`: el CSS del snippet 7, tal cual y sin las etiquetas `<style>`.
- Modify: `wordpress/almanzora-astro/almanzora-astro.php`: `admin_enqueue_scripts` lo carga en `post.php` y `post-new.php` con el nombre `almanzora-escritorio`.
- Modify: `wordpress/cms/configurar.php`
- Modify: `wordpress/almanzora-astro/inc/publicidad.php`: un aviso junto al campo de código de red.
- Modify: `WORDPRESS.md`: la tabla de plugins y D9.
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: la tarea 7 (las páginas ya no necesitan Elementor para convertirse ni para leerse).
- Produces: `configurar.php` desactiva (sin borrar) los plugins de esta lista, en este orden, y dice qué ha hecho con cada uno. Si un plugin no está instalado, avisa y sigue.
  ```php
  const RETIRADOS = [
      'elementor/elementor.php', 'pro-elements/pro-elements.php', 'anywhere-elementor/anywhere-elementor.php',
      'actualidad-post-grid-ultra/actualidad-post-grid-ultra.php', 'independent-analytics-pro/iawp.php',
      'code-snippets-pro/code-snippets.php', 'code-snippets/code-snippets.php',
      'cookie-law-info/cookie-law-info.php', 'wp-rocket/wp-rocket.php', 'gp-premium/gp-premium.php',
  ];
  ```
  Antes, en la copia del Plesk, se comprueba con `ls` cómo se llama el fichero principal de cada uno que está en la lista.

  Se quedan:
  - ACF, PublishPress Authors y Post Types Order;
  - Seriously Simple Podcasting y Seriously Simple Stats;
  - Rank Math y Rank Math Pro;
  - WP Mail SMTP Pro, Imagify y Duplicate Post;
  - los plugins de cuadernillos y flipbooks (la redacción los edita y la API los lee);
  - Solid Security Pro y `almanzora-astro`.
- Aviso en «Publicidad», junto al código de red (D9): «Si este código pone cookies (AdSense y otras redes), antes de activarlo hace falta el aviso de cookies: díselo a quien mantiene la web.»

- [ ] **Step 1: Escribir las pruebas que fallan.**
  - `plugins: solo quedan los que hacen falta`:
    ```js
    // por cada RETIRADO: is_plugin_active === false; por cada uno de los que se quedan: true
    assert.deepEqual(JSON.parse(salida), { retiradosActivos: [], quedanApagados: [] });
    ```
  - `escritorio: el CSS de ACF sigue en el editor`:
    ```js
    // set_current_screen('post'); do_action('admin_enqueue_scripts', 'post.php'); wp_style_is('almanzora-escritorio')
    assert.equal(JSON.parse(salida), true);
    ```

- [ ] **Step 2: Ejecutar.** Expected: FAIL.

- [ ] **Step 3: Implementar.**

- [ ] **Step 4: Desplegar en cms y ejecutar la batería entera de cms.** Expected: PASS. Las pruebas de las tareas 1 a 8 siguen en verde sin Elementor ni Code Snippets activos, incluida la conversión, que lee `_elementor_data` sin Elementor.

- [ ] **Step 5: Commit:** `feat(cms): fuera Elementor, Code Snippets, Post Grid y analítica; el estilo de ACF pasa al plugin`.

### Task 10: Despliegue en el frente y comprobación en vivo (con el OK de Jorge)

**Files:**
- Modify: `scripts/probar-frente.mjs`
- Modify: `WORDPRESS.md`

- [ ] **Step 1: Escribir las pruebas en vivo, que fallan contra el frente actual.**
  - `el formulario de contacto llega a «Mensajes» del gestor`:
    - POST a `FRENTE/api/contacto` con `origin`, `intencion: 'redaccion'`, `nombre: 'Prueba de humo'`, un correo de `example.org` y un mensaje de prueba;
    - responde 200 `{ok: true, id}`, y por SSH ese `id` es un `almanzora_mensaje`;
    - `t.after` lo borra con `wp_delete_post($id, true)`.
    - En la copia no se envía correo (`WPMS_DO_NOT_SEND`). La prueba se salta si `get_option('home')` no es cms, para no escribir a la redacción después del día D.
  - `el podcast del día sale en la noticia`:
    - del gestor se toma el último episodio cuyo título contiene «Informativo»;
    - se busca una noticia publicada ese mismo día en Madrid;
    - su página en el frente contiene `/podcast-download/<id>/`.
  - `las páginas especiales salen en el frente`: cada slug de `/wp-json/almanzora/v1/paginas` que era especial responde 200 en el frente y contiene `.pdf`.

- [ ] **Step 2: Pedir el OK de Jorge**, en un párrafo propio al final del mensaje, para cuatro cosas:
  1. subir la rama `wordpress-sin-cabeza` a GitHub;
  2. copiar la clave de transcripción de la app de almerianoticias24h.es (`TRANSCRIPCION_API_KEY`, solo si tiene valor) al servicio de cms como `ALMANZORA_TRANSCRIPCION_CLAVE`, añadir la línea al compose de cms en Coolify y reiniciar cms (corte de unos segundos en la copia);
  3. convertir las 11 páginas especiales en cms con `wp almanzora paginas convertir --guardar` (es reversible: Elementor se queda con sus datos);
  4. redesplegar almerianoticias24h.es.

  Junto a la petición van las listas «Rulings I made» y «Deferred minors» del libro.

- [ ] **Step 3: Con el OK:**
  1. `git push origin wordpress-sin-cabeza`;
  2. la clave se copia por la API de Coolify sin imprimirla y solo se comprueba que existe (como en la fase 2);
  3. se reinicia cms y se espera a `finished`;
  4. `desplegar.sh`;
  5. la conversión;
  6. el despliegue de la app y la espera a `finished`.

- [ ] **Step 4: Ejecutar las tres baterías** (cms, Astro y frente) **y mirar el registro de la app** por si hay líneas `[contacto]`, `[asistente]` o `[estadisticas]` con error. Expected: todo en verde y sin errores.

- [ ] **Step 5: Commit:** `test: el frente guarda contactos, pinta las páginas especiales y el podcast del día`. Después, revisión final de la rama según `superpowers:executing-plans`.
