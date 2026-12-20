# Fase 1: el gestor listo para Astro — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la copia de WordPress en `cms.actualidadalmanzora.es` sirva a Astro todo lo que pinta una noticia, el menú y las ediciones. Que la parte pública de cms redirija al frente, que la vista previa funcione en Astro y que `almerianoticias24h.es` pase a ser el frente de pruebas leyendo de cms.

**Architecture:** En WordPress hay un tema mínimo `almanzora-sin-cabeza` (redirecciones y menú) y el plugin `almanzora-astro`, ampliado en ficheros `inc/` (campo REST `almanzora`, cierre de usuarios, menú, ediciones y vista previa). Todo se despliega con `wordpress/cms/desplegar.sh`, que copia el código al volumen y aplica `configurar.php` (configuración como código). En Astro, `src/lib/wordpress/*` lee esos datos y las páginas existentes los usan. Las pruebas de WordPress son de integración contra cms (`scripts/probar-cms.mjs`). Las de Astro amplían `scripts/probar-wordpress.mjs`, que arranca el build contra un WordPress simulado.

**Tech Stack:** WordPress 7.2 (PHP 8.5, MariaDB 12.3) en Coolify; Astro 7 SSR con `@astrojs/node`; pruebas con `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-14-wordpress-sin-cabeza-design.md` (fases 1 a 4; este plan cubre la fase 1)

## Global Constraints

- **Dónde se trabaja:** solo en el worktree `~/Documentos/ActualidadAL-wordpress`, rama `wordpress-sin-cabeza`. No se toca el checkout principal `~/Documentos/ActualidadAL`: tiene cambios ajenos sin confirmar.
- **Identidad de los commits:** antes de cada commit, `export GIT_AUTHOR_NAME=Jorge GIT_AUTHOR_EMAIL=jorgellb@gmail.com GIT_COMMITTER_NAME=Jorge GIT_COMMITTER_EMAIL=jorgellb@gmail.com`. Cada mensaje termina con:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01NY2FPLKpSwhjo3RH5QV7EY
  ```
- **Cambios en cms:** solo con `wordpress/cms/desplegar.sh` y `wordpress/cms/compose.yaml`, que están en el repo. Nada a mano en el escritorio. Nunca se publica, edita ni borra contenido en cms.
- **El WordPress original del Plesk** (`ssh almanzora`) no se toca en esta fase.
- **Secretos:** nunca se imprimen (`ALMANZORA_CLAVE`, el token de Coolify ni otros). Para comprobar que tienen valor, `test -n`.
- **Estilo:** comentarios y textos de interfaz en español, como el resto del repo. El PHP va en `namespace Almanzora\Astro`, salvo el tema.
- **Antes de compilar Astro** (`npm run build`), comprobar que no corre la CI de la tienda en este PC: `cd ~/Documentos/oveja-bohemia && gh run list --branch main --status in_progress` tiene que salir vacío. Si no, esperar.
- **Pruebas de Astro:** `npm run build && npm run test:wordpress`.
- **Pruebas de cms:** `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`. `CMS_IP` hace falta mientras el DNS de este PC devuelva la IP antigua de IONOS para cms; `CMS_SSH` activa las pruebas que necesitan wp-cli.
- **Frente:** durante esta fase, `ALMANZORA_FRENTE=https://almerianoticias24h.es` (D8 del spec).
- **Hace falta el OK explícito de Jorge** para subir la rama a GitHub, cambiar la app de almerianoticias24h.es en Coolify o desplegarla (tarea 9).

## Review Focus

1. **`ALMANZORA_FRENTE` o `ALMANZORA_CLAVE` vacías en cms.** El tema no redirige a ninguna parte y sirve su página mínima con `noindex`. Los enlaces de vista previa siguen siendo los de WordPress y el endpoint de vista previa responde 403. Lo cubren las pruebas de `destino_redireccion` (tarea 1) y `enlace_vista_previa` (tarea 8).
2. **Relacionadas que apuntan a borradores o a noticias borradas.** Se omiten sin romper la ficha (prueba de la tarea 5).
3. **Vista previa con firma manipulada, caducada o de un usuario que no puede editar la noticia.** Responde 403 y nunca se guarda en caché (pruebas de la tarea 8).
4. **cms caído o sin el endpoint de menú.** Astro pinta el menú desde el código y la página sale igual (prueba de la tarea 6).
5. **Títulos con HTML o entidades** (la etiqueta de Mancomunidad, `&#8220;`) en noticias, menú y ediciones. Llegan como texto limpio (pruebas de las tareas 2 y 4).

---

### Task 1: Tema sin cabeza, despliegue y configuración como código

**Files:**
- Create: `wordpress/almanzora-sin-cabeza/style.css`, `functions.php`, `index.php`
- Create: `wordpress/cms/compose.yaml`, `wordpress/cms/wp.sh`, `wordpress/cms/desplegar.sh`, `wordpress/cms/configurar.php`
- Create: `scripts/probar-cms.mjs`
- Modify: `package.json` (script `"test:cms": "node --test scripts/probar-cms.mjs"`)

**Interfaces:**
- Produces: `almanzora_frente(): string` y `almanzora_destino_redireccion(string $frente, string $uri): ?string` (funciones globales del tema). `desplegar.sh` sin argumentos. En `probar-cms.mjs`: `pedir(ruta, opciones?) → {status, headers, cuerpo}` (`node:https`, que resuelve cms a `CMS_IP` si existe) y `wpcli(...args) → string`, que hace `ssh $CMS_SSH /root/migracion-almanzora/wp.sh ...args`. Cada argumento va entre comillas simples escapadas para el shell remoto, porque `eval` lleva espacios y comillas. Sin `CMS_SSH`, las pruebas que lo usan se marcan `skip`. `FRENTE` es `process.env.FRENTE ?? 'https://almerianoticias24h.es'`.

- [ ] **Step 0: Preparar el worktree.** Ejecutar `npm ci` y comprobar la línea base: `npm run build && npm run test:wordpress` (antes, la comprobación de la CI de la tienda).
  Expected: PASS. Si falla, se apunta el fallo en el ledger antes de seguir.

- [ ] **Step 1: Escribir las pruebas que fallan en `scripts/probar-cms.mjs`.**

```js
test('la parte pública de cms redirige al frente', async () => {
  const [ultima] = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=1&_fields=slug')).cuerpo);
  for (const [ruta, destino] of [['/', FRENTE + '/'], [`/${ultima.slug}/?a=1`, `${FRENTE}/${ultima.slug}/?a=1`],
      ['/feed/podcast/', FRENTE + '/feed/podcast/']]) {
    const r = await pedir(ruta);
    assert.equal(r.status, 301, ruta);
    assert.equal(r.headers.location, destino, ruta);
  }
});
test('el escritorio, la API, los medios y las descargas no se redirigen', async () => {
  assert.equal((await pedir('/wp-login.php')).status, 200);
  assert.equal((await pedir('/wp-json/')).status, 200);
  assert.equal((await pedir('/wp-includes/images/blank.gif')).status, 200);
  const [ep] = JSON.parse((await pedir('/wp-json/wp/v2/podcast?per_page=1&_fields=download_link')).cuerpo);
  const r = await pedir(new URL(ep.download_link).pathname);
  assert.notEqual(r.status, 301);
  assert.ok(!(r.headers.location ?? '').startsWith(FRENTE));
});
test('destino_redireccion', { skip: !process.env.CMS_SSH }, () => {
  const salida = wpcli('eval', `echo wp_json_encode([almanzora_destino_redireccion('', '/x/'),
    almanzora_destino_redireccion('https://f.example', '/podcast-download/1/a.mp3'),
    almanzora_destino_redireccion('https://f.example', '/a/?b=1')]);`);
  assert.deepEqual(JSON.parse(salida), [null, null, 'https://f.example/a/?b=1']);
});
```

- [ ] **Step 2: Ejecutar las pruebas de cms.**
  Expected: FAIL. `/` responde 200 (GeneratePress sigue activo) y `almanzora_destino_redireccion` no existe.

- [ ] **Step 3: Escribir el tema `almanzora-sin-cabeza`.**
  - **`style.css`:** solo la cabecera del tema (`Theme Name: Almanzora sin cabeza`).
  - **`functions.php`:**
    - `register_nav_menus(['principal' => 'Menú principal'])`.
    - `almanzora_frente()` lee `getenv('ALMANZORA_FRENTE')`, quita la barra final y devuelve `''` si no es una URL `https://`.
    - `almanzora_destino_redireccion($frente, $uri)` devuelve `null` si `$frente` está vacío o `$uri` empieza por `/podcast-download/`; si no, `$frente . $uri`.
    - En `template_redirect` (prioridad 1): si hay destino, `wp_redirect($destino, 301)` y `exit`.
    - Cabecera `X-Robots-Tag: noindex` en todo lo que pinte el tema.
  - **`index.php`:** una página mínima, «Gestor de Actualidad Almanzora», con `noindex`.

- [ ] **Step 4: Escribir los ficheros de despliegue.**
  - **`compose.yaml`:** el compose actual del servicio cms. Está en `/tmp/claude-1000/s/472315456110/scratchpad/cms-compose.yaml` y en Coolify, servicio `v23z2qomfrwqlvvjvqm5nja0`. Al entorno de `wordpress` se le añaden `ALMANZORA_FRENTE=https://almerianoticias24h.es` y `ALMANZORA_CLAVE=$SERVICE_PASSWORD_64_ALMANZORA`.
  - **`wp.sh`:** la copia de `galeon:/root/migracion-almanzora/wp.sh`. Además de `^WORDPRESS_DB_`, pasa al contenedor de wp-cli las variables que casan con `^ALMANZORA_`.
  - **`desplegar.sh`:**
    1. Empaqueta `wordpress/almanzora-astro`, `wordpress/almanzora-sin-cabeza`, `wordpress/cms/configurar.php` y `wordpress/cms/wp.sh`, y los lleva a galeon.
    2. Instala `wp.sh` en `/root/migracion-almanzora/wp.sh`.
    3. Sustituye las dos carpetas dentro del contenedor `wordpress-v23z2qomfrwqlvvjvqm5nja0`, en `wp-content/plugins/almanzora-astro` y `wp-content/themes/almanzora-sin-cabeza`, con `chown 33:33`.
    4. Pasa `php -l` a cada `.php`. Si alguno falla, aborta antes de configurar.
    5. Ejecuta `wp.sh eval-file - < configurar.php`.
    6. Al final imprime `desplegado <git rev-parse --short HEAD>`.
  - **`configurar.php`** es idempotente e imprime una línea por cambio:
    - activa `almanzora-astro/almanzora-astro.php`;
    - activa el tema `almanzora-sin-cabeza`;
    - asigna el menú llamado «Principal» a la ubicación `principal`.

- [ ] **Step 5: Aplicar el compose en Coolify.**
  1. Abrir el túnel: `ssh -f -N -M -S /tmp/claude-1000/s/472315456110/scratchpad/coolify.sock -o ExitOnForwardFailure=yes -L 18000:127.0.0.1:8000 galeon`.
  2. `PATCH http://127.0.0.1:18000/api/v1/services/v23z2qomfrwqlvvjvqm5nja0` con `{"docker_compose_raw": "<compose.yaml en base64>"}`. El token se pasa con `-H @<(printf 'Authorization: Bearer %s\n' "$(cat ~/Documentos/servidores/vps-galeon/coolify.token)")`.
  3. `POST .../services/v23z2qomfrwqlvvjvqm5nja0/restart`.
  4. Cerrar el túnel: `ssh -S <sock> -O exit galeon`.
  5. Comprobar: `ssh galeon 'docker exec wordpress-v23z2qomfrwqlvvjvqm5nja0 sh -c "test -n \"\$ALMANZORA_CLAVE\" && test -n \"\$ALMANZORA_FRENTE\" && echo ok"'`.
  Expected: `ok`, y el servicio sano.

- [ ] **Step 6: Desplegar y ejecutar las pruebas de cms.** `wordpress/cms/desplegar.sh` y después las pruebas de cms.
  Expected: PASS (3 pruebas).

- [ ] **Step 7: Commit:** `feat(cms): tema sin cabeza, despliegue y configuración como código`.

### Task 2: La noticia completa en REST (campo `almanzora`)

**Files:**
- Create: `wordpress/almanzora-astro/inc/noticia.php`
- Modify: `wordpress/almanzora-astro/almanzora-astro.php` (carga `inc/*.php` y pasa a `Requires PHP: 8.1`)
- Modify: `wordpress/cms/configurar.php` (desactiva el snippet 11, «Css php Mancomunidad»: se localiza por id y nombre en la tabla `{prefix}snippets`)
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Produces: un campo REST `almanzora` en el tipo `post`, solo de lectura, con esta forma:
  ```
  { entradilla: string|null, firma: string|null, entrevistado: string|null,
    relacionadas: number[], seo: { titulo: string|null, descripcion: string|null, noindex: boolean } }
  ```
  - `entradilla`: el meta `entradilla_noticia`; si está vacío, `entradilla_portada`.
  - `firma`: `autor_de_la_noticia`; si está vacío, `autor`.
  - `relacionadas`: los IDs de `posts_relacionados` en su orden, enteros > 0, como mucho 12.
  - `seo`: viene de `rank_math_title`, `rank_math_description` y `rank_math_robots`. Si el texto lleva `%`, sus variables se resuelven con `\RankMath\Helper::replace_vars` (cuando existe).
  - Los textos van sin etiquetas y con las entidades decodificadas; si quedan vacíos, `null`.
- Produces: `Almanzora\Astro\datos_noticia(int $id): array`.

- [ ] **Step 1: Escribir las pruebas que fallan.**

```js
test('cada noticia lleva el campo almanzora', async () => {
  const filas = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=100&_fields=id,almanzora')).cuerpo);
  for (const { almanzora: a } of filas) {
    assert.deepEqual(Object.keys(a).sort(), ['entradilla', 'entrevistado', 'firma', 'relacionadas', 'seo']);
    assert.ok(a.relacionadas.every(Number.isInteger) && a.relacionadas.length <= 12);
    assert.equal(typeof a.seo.noindex, 'boolean');
  }
  assert.ok(filas.some(f => f.almanzora.relacionadas.length > 0));
});
test('el SEO de Rank Math llega resuelto', { skip: !process.env.CMS_SSH }, async () => {
  const id = wpcli('eval', `global $wpdb; echo $wpdb->get_var("select m.post_id from {$wpdb->postmeta} m join {$wpdb->posts} p on p.ID = m.post_id where p.post_type = 'post' and p.post_status = 'publish' and m.meta_key = 'rank_math_title' and m.meta_value != '' limit 1");`).trim();
  const [p] = JSON.parse((await pedir(`/wp-json/wp/v2/posts?include=${id}&_fields=almanzora`)).cuerpo);
  assert.ok(p.almanzora.seo.titulo && !p.almanzora.seo.titulo.includes('%'));
});
test('los títulos de Mancomunidad llegan sin HTML', async () => {
  const [cat] = JSON.parse((await pedir('/wp-json/wp/v2/categories?slug=mancomunidad-cat')).cuerpo);
  const filas = JSON.parse((await pedir(`/wp-json/wp/v2/posts?categories=${cat.id}&per_page=5&_fields=title`)).cuerpo);
  for (const f of filas) assert.doesNotMatch(f.title.rendered, /</);
});
```

- [ ] **Step 2: Ejecutar las pruebas de cms.**
  Expected: FAIL. El campo `almanzora` no existe y los títulos de Mancomunidad traen `<span`.

- [ ] **Step 3: Escribir `inc/noticia.php`.** Contiene `datos_noticia()` y `register_rest_field('post', 'almanzora', ['get_callback' => …, 'schema' => …])`. Ampliar también `configurar.php`.

- [ ] **Step 4: Desplegar y ejecutar las pruebas de cms.**
  Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): campo almanzora con entradilla, firma, relacionadas y SEO`.

### Task 3: Cerrar los usuarios a quien no tiene sesión

**Files:**
- Create: `wordpress/almanzora-astro/inc/seguridad.php`
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Produces:
  - Sin sesión, las rutas `/wp/v2/users*` no existen.
  - Sin sesión, cada elemento de `authors` (PublishPress) en una noticia lleva solo `{ display_name }`.
  - Con sesión, todo sigue igual.

- [ ] **Step 1: Escribir las pruebas que fallan.**

```js
test('sin sesión no se listan usuarios', async () => {
  for (const ruta of ['/wp-json/wp/v2/users', '/wp-json/wp/v2/users/1']) {
    assert.ok([401, 404].includes((await pedir(ruta)).status), ruta);
  }
  const filas = JSON.parse((await pedir('/wp-json/wp/v2/posts?per_page=10&_fields=authors')).cuerpo);
  for (const f of filas) for (const a of f.authors ?? []) assert.deepEqual(Object.keys(a), ['display_name']);
});
test('con sesión de administrador sí se listan', { skip: !process.env.CMS_SSH }, () => {
  const admin = wpcli('user', 'list', '--role=administrator', '--field=ID', '--number=1').trim();
  assert.equal(wpcli(`--user=${admin}`, 'eval', 'echo rest_do_request("/wp/v2/users")->get_status();').trim(), '200');
});
```

- [ ] **Step 2: Ejecutar las pruebas de cms.**
  Expected: FAIL, porque `/wp/v2/users` devuelve 200.

- [ ] **Step 3: Escribir `inc/seguridad.php`.**
  - **Filtro `rest_endpoints`:** si `!is_user_logged_in()`, quita las claves que empiezan por `/wp/v2/users`.
  - **Filtro `rest_prepare_post`** (prioridad 20): sin sesión, reduce `authors` a `display_name`.

- [ ] **Step 4: Desplegar y ejecutar las pruebas de cms.**
  Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): usuarios cerrados a quien no tiene sesión`.

### Task 4: Menú, cuadernillos y flipbooks en REST

**Files:**
- Create: `wordpress/almanzora-astro/inc/menu.php`, `wordpress/almanzora-astro/inc/ediciones.php`
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Produces: `GET /wp-json/almanzora/v1/menu`, público y con `Cache-Control: public, max-age=60`.
  - Devuelve `{ elementos: [{ titulo: string, tipo: 'page'|'category'|'custom', objetoId: number, slug: string|null, url: string }] }`.
  - Sale del menú asignado a la ubicación `principal`, solo con los elementos de primer nivel y en el orden del menú.
  - `slug` es el de la página o la categoría, y `null` en los enlaces libres. `titulo` va como texto limpio.
  - Sin menú asignado, `elementos` es `[]`.
- Produces: `GET /wp-json/almanzora/v1/cuadernillos`.
  - Devuelve `[{ id, titulo, url, tipo, cta, nuevaPestana: boolean, portada: string|null, colecciones: string[], orden: number }]`.
  - Solo `aa_edicion` publicados, ordenados por `menu_order` y luego por fecha descendente.
  - Los campos salen de los meta `_aae_url`, `_aae_tipo`, `_aae_cta` y `_aae_nueva_pestana`. `portada` es la imagen destacada en tamaño `large`. `colecciones` son los slugs de `aa_coleccion`.
- Produces: `GET /wp-json/almanzora/v1/flipbooks`.
  - Devuelve `[{ id, titulo, slug, pdf: string|null, enlace: string|null }]`, con `pdf_url` y `share_url` de `_aalfb_settings`.
  - Solo los publicados.

- [ ] **Step 1: Escribir las pruebas que fallan.**

```js
test('menú principal', async () => {
  const { elementos } = JSON.parse((await pedir('/wp-json/almanzora/v1/menu')).cuerpo);
  assert.ok(elementos.some(e => e.slug === 'noticias'));
  for (const e of elementos) {
    assert.ok(['page', 'category', 'custom'].includes(e.tipo));
    assert.doesNotMatch(e.titulo, /[<&]/);
  }
});
test('cuadernillos y flipbooks', async () => {
  const cuadernillos = JSON.parse((await pedir('/wp-json/almanzora/v1/cuadernillos')).cuerpo);
  assert.ok(cuadernillos.length >= 1 && cuadernillos.some(c => c.colecciones.includes('2026')));
  for (const c of cuadernillos) {
    assert.match(c.url, /^https:\/\//);
    assert.equal(typeof c.nuevaPestana, 'boolean');
    assert.doesNotMatch(c.titulo, /[<]/);
  }
  const flipbooks = JSON.parse((await pedir('/wp-json/almanzora/v1/flipbooks')).cuerpo);
  assert.ok(flipbooks.length >= 1 && flipbooks.every(f => f.pdf === null || /\.pdf$/i.test(f.pdf)));
});
```

- [ ] **Step 2: Ejecutar las pruebas de cms.**
  Expected: FAIL, con 404 en las tres rutas.

- [ ] **Step 3: Escribir `inc/menu.php` e `inc/ediciones.php`.** Las rutas se registran en `rest_api_init` con `permission_callback => '__return_true'`.

- [ ] **Step 4: Desplegar y ejecutar las pruebas de cms.**
  Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): menú, cuadernillos y flipbooks en la API`.

### Task 5: Astro pinta la entradilla, la firma, las relacionadas y el SEO de WordPress

**Files:**
- Modify: `src/lib/wordpress/noticias.ts`
- Modify: `src/lib/cms/types.ts` (`Entrada.relacionadasIds?: number[]`, solo WordPress)
- Modify: `src/lib/cms/entradas.ts:144-148` (`obtenerEntradaPorSlug`)
- Test: `scripts/probar-wordpress.mjs`

**Interfaces:**
- Consumes: el campo `almanzora` de la tarea 2.
- Produces:
  - `aEntrada(p: Post, prioridad: Map<number, number>, sinCuerpo: boolean): Entrada`, exportada. Sale del `transformar` actual de `entradasWP`, y le añade:
    - `entradilla = almanzora.entradilla ?? <la del extracto>`;
    - `autor = almanzora.firma ?? <PublishPress>`;
    - `metaTitulo`, `metaDescripcion` y `noindex` desde `almanzora.seo`;
    - `relacionadasIds = almanzora.relacionadas`.
  - `Consulta.ids?: number[]`, que envía `include` y `orderby=include`.
  - `relacionadasWP(ids: number[]): Promise<Relacionada[]>`, con `tipo: 'entrada'`, `slug`, `titulo`, `imagen` y `fecha`, solo de las públicas y en el orden de `ids`.
- Cambios en `entradasWP`: `_fields` incluye `almanzora`, y `_embed` pasa a ser solo `wp:featuredmedia` (los usuarios ya no se leen).
- `obtenerEntradaPorSlug`, en modo WordPress, rellena `relacionadas` con `relacionadasWP(entrada.relacionadasIds ?? [])`.

- [ ] **Step 1: Escribir las pruebas que fallan en `scripts/probar-wordpress.mjs`.**
  1. Añadir la noticia `completa` (`{ ...noticia, id: 10, slug: 'completa' }`). El simulador de `/posts` solo la devuelve cuando se pide por `slug` o por `include`; así no cambian las cuentas de los listados y del buscador que ya se comprueban. Lleva:
     ```js
     almanzora: { entradilla: 'Entradilla ACF', firma: 'Firma ACF', entrevistado: null, relacionadas: [9, 99, 1234],
       seo: { titulo: 'Título SEO propio', descripcion: 'Descripción SEO', noindex: true } }
     ```
  2. Añadir a `ocultas` la entrada `{ ...noticia, id: 99, slug: 'borrador-relacionado', status: 'draft' }`.
  3. El simulador de `/posts` atiende `include` filtrando por id y en ese orden.
  4. Las comprobaciones:

```js
const completa = await html('/completa/');
assert.match(completa, /<title>Título SEO propio<\/title>/);
assert.match(completa, /<meta name="description" content="Descripción SEO"/);
assert.match(completa, /<meta name="robots" content="noindex, follow"/);
assert.match(completa, /Firma ACF/);
assert.doesNotMatch(completa, /Firma de prueba/);
assert.match(completa, /Entradilla ACF/);
assert.match(completa, /href="\/fijada\/"/);
assert.doesNotMatch(completa, /borrador-relacionado/);
assert.match(await html('/ensayo/'), /Firma de prueba/); // sin campo almanzora sigue el respaldo
```

- [ ] **Step 2: Compilar y ejecutar las pruebas de Astro.**
  Expected: FAIL en `Título SEO propio`.

- [ ] **Step 3: Implementar** `aEntrada`, `ids`, `relacionadasWP`, `relacionadasIds` y el cambio en `obtenerEntradaPorSlug`.

- [ ] **Step 4: Compilar y ejecutar las pruebas de Astro.**
  Expected: PASS, con las comprobaciones anteriores intactas.

- [ ] **Step 5: Commit:** `feat(wordpress): entradilla, firma, relacionadas y SEO desde el gestor`.

### Task 6: El menú sale de WordPress

**Files:**
- Create: `src/lib/wordpress/menu.ts`
- Modify: `src/lib/cms/menu.ts` (`armarMenu`)
- Test: `scripts/probar-wordpress.mjs`

**Interfaces:**
- Consumes: `GET almanzora/v1/menu` (tarea 4), y `categoriasWP()` y `CATEGORIAS` del código actual.
- Produces:
  - `type ElementoMenuWP = { titulo: string; tipo: 'page' | 'category' | 'custom'; objetoId: number; slug: string | null; url: string }`, la forma de `elementos` de la tarea 4.
  - `menuWP(): Promise<ElementoMenuWP[]>`. Solo con `WORDPRESS_PORTAL=1`; si no, `[]`. Lee con `recordar('menu', 60, …)`, y el cargador lanza el error si falla, para que el fallo no se quede en caché.
  - `seccionesDelMenu(elementos: ElementoMenuWP[], categorias: Array<Categoria & { slugWP: string }>): EntradaDeMenu[]`:
    - Un elemento `category` busca su categoría por `objetoId` y usa el `slug` de Astro.
    - Uno `page` usa su `slug`.
    - Si ese slug es una sección de `CATEGORIAS`, sale `{ id: slug, label: titulo.toUpperCase(), href: '/seccion/' + slug }`.
    - Los `custom` y los que no casan con ninguna sección se omiten.
- `armarMenu()`, en modo WordPress: si `menuWP()` da secciones, devuelve `[...secciones, ...ENLACES_FIJOS]`. Si falla o sale vacío, usa el menú de categorías de siempre.

- [ ] **Step 1: Escribir las pruebas que fallan.**
  1. El simulador sirve `/wp-json/almanzora/v1/menu` con estos elementos, salvo cuando `menuRoto` es `true` (entonces responde 500):
     ```js
     { elementos: [
       { titulo: 'Turismo', tipo: 'page', objetoId: 2397, slug: 'turismo', url: '' },
       { titulo: 'Noticias', tipo: 'category', objetoId: 25, slug: 'noticias-cat', url: '' },
       { titulo: 'Fuera', tipo: 'custom', objetoId: 0, slug: null, url: 'https://otro.example/' },
     ] }
     ```
  2. Al principio de la prueba, `menuRoto = true`; la portada debe traer el menú de categorías. Después, `menuRoto = false`:

```js
assert.match(portada, /href="\/seccion\/noticias"/); // con menuRoto: respaldo desde el código
menuRoto = false;
const conMenu = await html('/ensayo/');
assert.ok(conMenu.indexOf('/seccion/turismo') < conMenu.indexOf('/seccion/noticias'));
assert.doesNotMatch(conMenu, /otro\.example/);
assert.match(conMenu, /AGENDA/);
```

- [ ] **Step 2: Compilar y ejecutar las pruebas de Astro.**
  Expected: FAIL. El orden sigue el de `CATEGORIAS` (Noticias antes que Turismo).

- [ ] **Step 3: Implementar** `menu.ts` y el cambio en `armarMenu`.

- [ ] **Step 4: Compilar y ejecutar las pruebas de Astro.**
  Expected: PASS.

- [ ] **Step 5: Commit:** `feat(wordpress): el menú principal se edita en WordPress`.

### Task 7: Rutas antiguas, descargas contadas y frente sin indexar

**Files:**
- Modify: `src/pages/[slug].astro`
- Modify: `src/pages/podcast-download/[id]/[nombre].ts:41`, y donde `obtenerEpisodio` lea WordPress (`src/lib/cms/episodios.ts`, alrededor de la línea 294): hay que leer también `download_link`
- Modify: `src/middleware.ts`
- Test: `scripts/probar-wordpress.mjs`

**Interfaces:**
- Consumes: `Consulta.ids` (tarea 5) y el campo REST `download_link` de los episodios de Seriously Simple Podcasting.
- Produces:
  - **`[slug].astro`:** si el slug casa con `/^(.+)-aa(\d+)$/` y la noticia con ese ID existe y es pública con otro slug, devuelve 301 a `/<slugActual>/`. Si no existe, sigue el camino normal, que termina en 404.
  - **Descarga:** redirige con 307 a `episodio.descarga ?? episodio.ruta`. `descarga` es el `download_link` de WordPress, una URL `http(s)` válida.
  - **Middleware:** con `SIN_INDEXAR=1` (se lee en cada petición), toda respuesta lleva `X-Robots-Tag: noindex, nofollow`. Eso incluye el camino de WordPress, que hoy devuelve `next()` antes, y las redirecciones. Las cabeceras se copian, como ya se hace con la CSP.

- [ ] **Step 1: Escribir las pruebas que fallan.**
  - El episodio simulado lleva `download_link: wp + '/podcast-download/8/episodio.mp3'`.
  - Se sustituye la comprobación actual de la descarga (`location === 'https://example.org/episodio.mp3'`) por:

```js
assert.equal((await pedir(podcast.episodios[0].audio)).headers.get('location'), wp + '/podcast-download/8/episodio.mp3');
assert.equal((await pedir('/entrada/titulo-viejo-aa8')).headers.get('location'), '/titulo-viejo-aa8/');
assert.equal((await pedir('/titulo-viejo-aa8/')).headers.get('location'), '/ensayo/');
assert.equal((await pedir('/nada-aa999/')).status, 404);
process.env.SIN_INDEXAR = '1';
assert.equal((await pedir('/')).headers.get('x-robots-tag'), 'noindex, nofollow');
delete process.env.SIN_INDEXAR;
assert.equal((await pedir('/')).headers.get('x-robots-tag'), null);
```

- [ ] **Step 2: Compilar y ejecutar las pruebas de Astro.**
  Expected: FAIL en la primera comprobación.

- [ ] **Step 3: Implementar** los tres cambios.

- [ ] **Step 4: Compilar y ejecutar las pruebas de Astro.**
  Expected: PASS.

- [ ] **Step 5: Commit:** `feat(wordpress): rutas -aa, descargas contadas y frente sin indexar`.

### Task 8: Vista previa en Astro

**Files:**
- Create: `wordpress/almanzora-astro/inc/vista-previa.php`
- Create: `src/pages/vista-previa.astro`
- Modify: `src/lib/wordpress/noticias.ts`, `src/lib/cms/entradas.ts`, `src/pages/entrada/[slug].astro`
- Test: `scripts/probar-cms.mjs`, `scripts/probar-wordpress.mjs`

**Interfaces:**
- **PHP:**
  - `firma_vista_previa(int $id, int $usuario, int $caduca): string` devuelve `hash_hmac('sha256', "$id|$usuario|$caduca", getenv('ALMANZORA_CLAVE'))`.
  - `enlace_vista_previa(int $id, int $usuario): ?string` devuelve `null` si falta la clave o el frente. Si no, devuelve `{frente}/vista-previa/?id=&u=&exp=&firma=`, con `exp = time() + 3600`.
  - El filtro `preview_post_link`, solo para el tipo `post`, usa `enlace_vista_previa` con el usuario actual cuando no es `null`.
  - `GET /wp-json/almanzora/v1/vista-previa/(?P<id>\d+)?u=&exp=&firma=` responde 403 si:
    - falta la clave;
    - la firma no casa (`hash_equals`);
    - `exp < time()` o `exp > time() + 3660`;
    - el usuario no existe o `!user_can($u, 'edit_post', $id)`.

    Si no es una noticia, 404.
  - Si todo es válido:
    - hace `wp_set_current_user($u)`;
    - si el autoguardado de `$u` es más reciente que la noticia, toma de él el título, el contenido y el extracto;
    - prepara la respuesta con `WP_REST_Posts_Controller('post')` en contexto `view` y la pasa por `rest_get_server()->response_to_data($respuesta, true)`, con la foto incrustada;
    - lleva la cabecera `Cache-Control: private, no-store`;
    - al terminar, vuelve a `wp_set_current_user(0)`.
- **Astro:**
  - `vistaPreviaWP(q: URLSearchParams): Promise<Entrada | null>` en `noticias.ts`:
    - exige `id`, `u` y `exp` como dígitos, y `firma` como `/^[a-f0-9]{64}$/`;
    - llama a `leerWP` sin caché;
    - si hay error, devuelve `null`;
    - mapea con `aEntrada` sin exigir que la noticia sea pública.
  - `obtenerVistaPrevia(q: URLSearchParams): Promise<Entrada | null>` en `entradas.ts` resuelve también las relacionadas.
  - `src/pages/vista-previa.astro`: en modo WordPress, `Astro.rewrite('/entrada/__vista-previa' + Astro.url.search)`; si no, 404.
  - En `entrada/[slug].astro`, con `slug === '__vista-previa'`:
    - `entrada = await obtenerVistaPrevia(Astro.url.searchParams)`;
    - se salta la comprobación de publicada;
    - fuerza `noindex`;
    - `Cache-Control: private, no-store`;
    - si `entrada` es `null`, 404.

- [ ] **Step 1: Escribir las pruebas que fallan en cms.**

```js
test('la vista previa exige firma válida', async () => {
  const caduca = Math.floor(Date.now() / 1000) + 600;
  assert.equal((await pedir(`/wp-json/almanzora/v1/vista-previa/1?u=1&exp=${caduca}&firma=${'0'.repeat(64)}`)).status, 403);
});
test('vista previa firmada', { skip: !process.env.CMS_SSH }, async () => {
  const admin = wpcli('user', 'list', '--role=administrator', '--field=ID', '--number=1').trim();
  const id = wpcli('post', 'list', '--post_type=post', '--field=ID', '--posts_per_page=1').trim();
  const enlace = new URL(wpcli(`--user=${admin}`, 'eval', `echo get_preview_post_link(${id});`).trim());
  assert.equal(enlace.origin + enlace.pathname, FRENTE + '/vista-previa/');
  const q = enlace.searchParams;
  const ok = await pedir(`/wp-json/almanzora/v1/vista-previa/${id}?u=${q.get('u')}&exp=${q.get('exp')}&firma=${q.get('firma')}`);
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.cuerpo).id, Number(id));
  assert.match(ok.headers['cache-control'], /no-store/);
  const caducada = Math.floor(Date.now() / 1000) - 10;
  const firmaVieja = wpcli('eval', `echo \\Almanzora\\Astro\\firma_vista_previa(${id}, ${admin}, ${caducada});`).trim();
  assert.equal((await pedir(`/wp-json/almanzora/v1/vista-previa/${id}?u=${admin}&exp=${caducada}&firma=${firmaVieja}`)).status, 403);
  assert.equal(wpcli('eval', `putenv('ALMANZORA_CLAVE='); var_export(\\Almanzora\\Astro\\enlace_vista_previa(${id}, ${admin}));`).trim(), 'NULL');
  const sinPermiso = Math.floor(Date.now() / 1000) + 600;
  const firmaAjena = wpcli('eval', `echo \\Almanzora\\Astro\\firma_vista_previa(${id}, 999999, ${sinPermiso});`).trim();
  assert.equal((await pedir(`/wp-json/almanzora/v1/vista-previa/${id}?u=999999&exp=${sinPermiso}&firma=${firmaAjena}`)).status, 403);
});
```

- [ ] **Step 2: Escribir las pruebas que fallan en Astro.** El simulador sirve `/wp-json/almanzora/v1/vista-previa/11`:
  - Si `firma === 'a'.repeat(64)`, devuelve `{ ...noticia, id: 11, slug: '', status: 'draft', title: { rendered: 'Borrador en preparación' } }`.
  - Si no, 403.

```js
const previa = await pedir('/vista-previa/?id=11&u=3&exp=9999999999&firma=' + 'a'.repeat(64));
assert.equal(previa.status, 200);
assert.match(previa.headers.get('cache-control'), /no-store/);
const cuerpoPrevia = await previa.text();
assert.match(cuerpoPrevia, /Borrador en preparación/);
assert.match(cuerpoPrevia, /<meta name="robots" content="noindex/);
assert.equal((await pedir('/vista-previa/?id=11&u=3&exp=9999999999&firma=' + 'b'.repeat(64))).status, 404);
assert.equal((await pedir('/__vista-previa/')).status, 404);
```

- [ ] **Step 3: Ejecutar las dos suites.**
  Expected: FAIL. En cms, la ruta da 404 y no 403. En Astro, `/vista-previa/` da 404.

- [ ] **Step 4: Implementar** `inc/vista-previa.php`, `vistaPreviaWP`, `obtenerVistaPrevia`, `vista-previa.astro` y el cambio en la ficha.

- [ ] **Step 5: Desplegar en cms y ejecutar las dos suites.**
  Expected: PASS.

- [ ] **Step 6: Commit:** `feat: vista previa de borradores con el diseño de Astro`.

### Task 9: Frente de pruebas en almerianoticias24h.es

**Files:**
- Create: `scripts/probar-frente.mjs`, una prueba de humo con `FRENTE` y `CMS` como variables
- Modify: `WORDPRESS.md` (sección «Frente de pruebas y despliegue de cms»: cómo usar `desplegar.sh` y las pruebas)

**Interfaces:**
- Consumes: todo lo anterior.

- [ ] **Step 1: Pedir a Jorge el OK** para subir la rama `wordpress-sin-cabeza` a GitHub y para pasar la app de almerianoticias24h.es (`uxjn9gl4tnhh1ftbykqkgybf`) a esa rama, leyendo de cms. Sin ese OK no se sigue.

- [ ] **Step 2: Escribir `scripts/probar-frente.mjs`.** Comprueba:
  - `/` da 200 con `x-robots-tag: noindex, nofollow` y el HTML trae `/seccion/noticias`;
  - la última noticia de cms se abre en `FRENTE/<slug>/` y lleva su título;
  - una ruta `/entrada/<x>-aa<id>` de la época Postgres acaba, tras las redirecciones, en el slug actual. La ruta sale de `ssh galeon` contra la base `vodcs07vf0l4suoriusvgjis`, tabla `entradas`, con una consulta de solo lectura;
  - `/podcast-download/<id>/<nombre>` del último episodio responde 307 hacia `CMS/podcast-download/`;
  - `/api/ads.json` da 200.

  Ejecutarlo contra el frente actual.
  Expected: FAIL, porque hoy no hay `x-robots-tag`.

- [ ] **Step 3: Cambiar la app y desplegar.**
  1. `git push -u origin wordpress-sin-cabeza`.
  2. Por la API de Coolify, con el túnel de la tarea 1:
     - `PATCH /api/v1/applications/uxjn9gl4tnhh1ftbykqkgybf` con `{"git_branch": "wordpress-sin-cabeza"}`;
     - variables `WORDPRESS_URL=https://cms.actualidadalmanzora.es`, `WORDPRESS_PORTAL=1` y `SIN_INDEXAR=1`, en tiempo de construcción y de ejecución;
     - `POST /api/v1/deploy?uuid=uxjn9gl4tnhh1ftbykqkgybf`;
     - esperar a que `GET /api/v1/deployments/{id}` diga `finished`.

- [ ] **Step 4: Ejecutar `FRENTE=https://almerianoticias24h.es CMS=https://cms.actualidadalmanzora.es node --test scripts/probar-frente.mjs`** y revisar el registro de la app.
  Expected: PASS, sin errores en el registro.

- [ ] **Step 5: Pedir a Jorge** que entre en `https://cms.actualidadalmanzora.es/wp-admin/` y pulse «Vista previa» en un borrador. Debe abrirse en almerianoticias24h.es con el diseño de Astro.

- [ ] **Step 6: Commit:** `test: prueba de humo del frente de pruebas`. Se sube con `git push`, con el mismo OK del paso 1.
