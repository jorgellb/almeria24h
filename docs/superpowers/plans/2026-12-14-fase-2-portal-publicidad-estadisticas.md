# Fase 2: portal, publicidad y estadísticas en WordPress — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el plugin «Almanzora» de cms lleve los ajustes completos del portal, la publicidad completa de los 22 huecos y las estadísticas propias sin cookies, con sus pantallas en el escritorio. Que Astro lo lea y lo escriba desde el servidor, y que lo que hoy está configurado en Postgres pase a WordPress sin repetir trabajo.

**Architecture:** El plugin crece en módulos `inc/`:
- **`portal.php`:** ajustes y vídeos, y el endpoint `almanzora/v1/portal`.
- **`publicidad.php`:** los 22 huecos, que van dentro de ese mismo endpoint.
- **`portal-cli.php`:** `wp almanzora portal exportar|importar`.
- **`estadisticas.php`:** tablas propias y `POST almanzora/v1/estadisticas` con clave.
- **`estadisticas-panel.php`:** informes, pantalla y CSV.

Los lectores siguen hablando solo con Astro. `/api/stats/registro` guarda sus defensas, prepara cada suceso sin IP ni User-Agent y lo pone en una cola. La cola se envía a WordPress en lotes cada 2 s con `ALMANZORA_CLAVE`, para que cada visita no sea una petición PHP en galeon.

**Tech Stack:** WordPress 7.2 (PHP 8.5, MariaDB 12.3, InnoDB) en Coolify; Astro 7 SSR con `@astrojs/node`; pruebas con `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-14-wordpress-sin-cabeza-design.md`. Este plan cubre la fase 2 («Plugin, primera parte: portal y ajustes completos, publicidad y estadísticas»), los módulos 1 a 3 del plugin y las decisiones D1 y D3.

## Global Constraints

- **Dónde se trabaja:** solo en el worktree `~/Documentos/ActualidadAL-wordpress`, rama `wordpress-sin-cabeza`. Es la que está en GitHub y la que despliega almerianoticias24h.es. No se toca el checkout principal `~/Documentos/ActualidadAL`.
- **Identidad de los commits:** la misma que los commits anteriores de la rama. Antes de cada commit:
  ```
  export GIT_AUTHOR_NAME="$(git log -1 --format=%an)" GIT_AUTHOR_EMAIL="$(git log -1 --format=%ae)" GIT_COMMITTER_NAME="$(git log -1 --format=%cn)" GIT_COMMITTER_EMAIL="$(git log -1 --format=%ce)"
  ```
  Cada mensaje termina con:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01NY2FPLKpSwhjo3RH5QV7EY
  ```
- **Cambios en cms:** solo con `wordpress/cms/desplegar.sh`, `configurar.php` y los comandos de wp-cli del plugin. Esta fase escribe en cms opciones del plugin y sus tablas propias. Nunca se publica, edita ni borra contenido.
- **Pruebas de cms que escriben:** van dentro de `START TRANSACTION … ROLLBACK` en un solo `wp eval`, así que no queda ninguna fila ni opción de prueba.
  - Dentro de esas pruebas no hay DDL: MariaDB confirma la transacción en cuanto ve uno. Las tablas las crea el despliegue.
  - Las líneas `use function` van al principio del código de cada `wp eval`.
- **Secretos:** nunca se imprimen (`ALMANZORA_CLAVE`, el token de Coolify). En las pruebas, la clave se lee con `getenv()` dentro de PHP y nunca sale por la terminal.
- **Privacidad (spec, módulo 3):** sin cookies.
  - Ni la IP ni el User-Agent salen de Astro. A WordPress solo llega una huella `sha256(ip|ua)`.
  - El plugin vuelve a cifrar esa huella con una sal diaria y la recorta a 32 caracteres.
  - Retención: 400 días las visitas y las sesiones, 800 la publicidad.
- **Escritura en WordPress (spec, «Cómo escribe Astro en WordPress»):** solo desde el servidor de Astro, con la cabecera `X-Almanzora-Clave`. Se compara con `hash_equals` contra `clave_compartida()` (`inc/vista-previa.php`). Sin clave en cms, todo endpoint de escritura responde 401.
- **galeon es compartido y la tienda va primero:** como mucho un lote de estadísticas a cms cada 2 s por proceso de Astro, y la página del lector nunca espera a cms.
- **Fechas:** la zona del sitio es `Europe/Madrid`. Los días de las estadísticas y de la publicidad son días de Madrid (`wp_date`).
- **Pantallas del escritorio:** un menú «Almanzora» con cuatro subpáginas:
  - «Portada» (`almanzora-astro`) y «Estadísticas» (`almanzora-estadisticas`), con permiso `edit_others_posts`;
  - «Ajustes» (`almanzora-ajustes`) y «Publicidad» (`almanzora-publicidad`), con `manage_options`.
- **Código de redes publicitarias:** solo lo guarda quien tiene `manage_options` y `unfiltered_html`.
- **Estilo:** comentarios y textos en español. El PHP va en `namespace Almanzora\Astro`. Las opciones conservan sus nombres actuales: `aa_astro_ajustes`, `aa_astro_videos` y `aa_astro_anuncios`.
- **No se traen** las estadísticas guardadas en Postgres: 3.244 visitas desde el 7-ago, que son de almerianoticias24h.es. Según D1, se cuenta desde el día D.
- **Antes de compilar Astro**, la CI de la tienda tiene que estar parada: `cd ~/Documentos/oveja-bohemia && gh run list --branch main --status in_progress` tiene que salir vacío.
- **Pruebas:**
  - Astro: `npm run build && npm run test:wordpress`.
  - cms: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`.
  - Frente: `FRENTE=https://almerianoticias24h.es CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test scripts/probar-frente.mjs`.
- **Hace falta el OK de Jorge** para subir la rama a GitHub, añadir `ALMANZORA_CLAVE` a la app de almerianoticias24h.es en Coolify y redesplegarla (tarea 7).

## Review Focus

1. **Un lote con sucesos malformados:** sesión vacía, huella que no es hexadecimal, números negativos o en texto, tipo desconocido, `a` que no es una lista. Se descarta ese suceso o se acota su valor, el resto se guarda y la respuesta nunca es un 500. Prueba en la tarea 4.
2. **cms caído o lento cuando Astro envía un lote:**
   - `/api/stats/registro` responde 204 al momento;
   - el lote perdido deja un aviso en el registro y no se reintenta;
   - el siguiente suceso sale en un lote nuevo.

   Prueba en la tarea 6.
3. **Publicidad con datos que no deben salir:**
   - código HTML nuevo de alguien sin `unfiltered_html`;
   - una campaña fuera de fechas (el primer y el último día cuentan como dentro);
   - un medio que no es http(s);
   - una rotación de 500 ms, que se acota a 2.000–30.000.

   Prueba en la tarea 2.
4. **Un ajuste inválido en el escritorio** (NIF en minúsculas con guion, color `red`, municipio `4013`). Se rechaza con un aviso que nombra el campo y se conserva el valor anterior. Si se vacía un campo obligatorio, vuelve el valor de fábrica de Astro. Prueba en la tarea 1.
5. **Medianoche:** una visita a las 23:30 UTC del 31 de diciembre cuenta el 1 de enero, que es el día de Madrid, y usa la sal de ese día. Prueba en la tarea 4.

---

### Task 1: Ajustes completos y pantallas del escritorio

**Files:**
- Create: `wordpress/almanzora-astro/inc/portal.php`. Lleva lo de portal que hoy está en el fichero principal, ampliado.
- Modify: `wordpress/almanzora-astro/almanzora-astro.php`. Queda la cabecera, la versión `1.2.0` y los `require_once`.
- Modify: `src/lib/wordpress/portal.ts` (`ajustesWP`).
- Test: `scripts/probar-cms.mjs`, `scripts/probar-wordpress.mjs`.

**Interfaces:**
- Produces: `Almanzora\Astro\validar_ajuste(string $clave, string $valor): ?string`.
  - Devuelve el valor saneado, o `null` si no vale o la clave no es editable.
  - Las reglas son, una a una, las de `TEXTOS_AJUSTES` en `src/lib/cms/ajustesTipos.ts`.
  - Las tres claves numéricas de `LIMITES_AJUSTES` se aceptan solo como enteros dentro de su rango, y se devuelven como texto.
- Produces: la constante `CLAVES_AJUSTES`, con las 15 claves editables. Son las 16 de `AjustesSitio` menos `portadaSlug`: en modo WordPress, la apertura de portada la decide la entrada fijada.
- Produces: `guardar_ajustes(array $entrada): array{ajustes: array, errores: string[]}`.
  - Recibe solo las claves presentes.
  - Si un valor no vale, apunta un error con la etiqueta del campo y deja el anterior.
  - Un valor vacío borra la clave, salvo en `contactoEmail` y `contactoTelefono`, donde se guarda `''`.
  - Guarda `aa_astro_ajustes` sin carga automática.
- Produces: `guardar_videos(array $filas): array`. Aplica la regla de YouTube y el tope de 40 que ya hay.
- Produces: `GET almanzora/v1/portal` → `{ajustes: {<clave>: string}, videos: [{titulo, url}], anuncios: {...}}`.
  - Los ajustes llevan solo las claves guardadas y válidas.
  - Responde con `respuesta_publica` de `inc/menu.php`.
- Produces: el menú «Almanzora» con dos subpáginas.
  - «Portada»: estilo, color y vídeos, como hoy.
  - «Ajustes»: los 13 campos restantes, en cinco grupos (Logo, Tiempo, Datos públicos, Contacto y Datos legales).
  - Cada pantalla tiene su manejador `admin_post_`, con su nonce y su permiso. Los errores vuelven como aviso de la pantalla.
  - Las tareas 2 y 5 añaden «Publicidad» y «Estadísticas».

- [ ] **Step 1: Escribir las pruebas que fallan.** En `probar-cms.mjs`:

```js
test('validar_ajuste sigue las reglas de Astro', { skip: !SSH }, () => {
  const v = (c, x) => `\\Almanzora\\Astro\\validar_ajuste('${c}', '${x}')`;
  const salida = wpcli('eval', `echo wp_json_encode([
    ${v('titularNif', 'b-04242731')}, ${v('titularNif', 'B04242731')}, ${v('portadaContrasteColor', 'red')},
    ${v('portadaContrasteColor', '#AABBCC')}, ${v('aemetMunicipio', '4013')}, ${v('aemetMunicipio', '04013')},
    ${v('logoAltoEscritorio', '500')}, ${v('logoAltoEscritorio', '80')}, ${v('contactoEmail', '')},
    ${v('legalRevision', '2026-02-30')}, ${v('portadaEstilo', 'cinta')}, ${v('portadaSlug', 'algo-valido')}]);`);
  assert.deepEqual(JSON.parse(salida), [null, 'B04242731', null, '#aabbcc', null, '04013', null, '80', '', null, 'cinta', null]);
});

test('guardar_ajustes conserva lo anterior ante un valor inválido', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    \\Almanzora\\Astro\\guardar_ajustes(['director' => 'Dirección A', 'titularNif' => 'B04242731']);
    $r = \\Almanzora\\Astro\\guardar_ajustes(['titularNif' => 'b-1', 'director' => '']);
    echo wp_json_encode([$r['ajustes'], count($r['errores'])]); $wpdb->query('ROLLBACK');`);
  const [ajustes, errores] = JSON.parse(salida);
  assert.deepEqual(ajustes, { titularNif: 'B04242731' }); // el director vacío vuelve al de fábrica
  assert.equal(errores, 1);
});
```

  En `probar-wordpress.mjs`, la portada simulada pasa a devolver estos ajustes:

```js
ajustes: { director: 'Dirección local', portadaEstilo: 'mosaico', titularNif: 'B99999999', logoAltoEscritorio: '80' }
```

  Y la prueba comprueba:

```js
assert.match(await html('/legal/aviso-legal'), /B99999999/);
assert.match(await html('/api/estilos.css'), /--logo-alto-escritorio:80px/);
```

- [ ] **Step 2: Ejecutar las dos baterías.** Expected: FAIL.
  - cms: `validar_ajuste` no existe.
  - Astro: `ajustesWP` ignora el NIF y la altura del logo.

- [ ] **Step 3: Implementar `inc/portal.php` y ampliar `ajustesWP`.**
  - `ajustesWP` lee las 16 claves.
  - Las numéricas pasan por `Number()` y `acotarAjuste`.
  - Las de texto se validan con `TEXTOS_AJUSTES[clave].validar`, como ya se hace con siete.
  - `portadaSlug` queda `''`.

- [ ] **Step 4: Desplegar en cms (`wordpress/cms/desplegar.sh`), compilar y ejecutar las dos baterías.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): ajustes completos del portal en el escritorio`.

### Task 2: Publicidad completa en los 22 huecos

**Files:**
- Create: `wordpress/almanzora-astro/inc/publicidad.php`
- Modify: `wordpress/almanzora-astro/medios.js`. Añade al final del campo, una por línea, las direcciones elegidas en la biblioteca, en vez de sustituir lo que había.
- Modify: `src/lib/wordpress/portal.ts` (`anunciosWP`).
- Test: `scripts/probar-cms.mjs`, `scripts/probar-wordpress.mjs`.

**Interfaces:**
- Produces: una campaña guardada en `aa_astro_anuncios[<hueco>]` tiene esta forma:
  ```
  { anunciante: string, destino: string (URL o ''), apertura: 'auto'|'misma'|'nueva',
    formato: 'ancho'|'pequeno'|null (solo en centro-*), medios: [{tipo: 'image'|'video'|'youtube', url: string, poster?: string}],
    html: string, rotacionMs: int (2000–30000, 6000 de fábrica), activo: bool, inicio: 'AAAA-MM-DD'|'', fin: 'AAAA-MM-DD'|'' }
  ```
  `apertura` es la «nueva pestaña» del spec con los tres valores que ya entiende Astro (`AdSlot.destino`).
- Produces: `huecos(): array<string,string>`, que sustituye a `espacios()`: `izq-1..7`, `der-1..7` y `centro-1..8`, con su rótulo.
- Produces: `normalizar_anuncio(array $bruto, bool $puede_html, string $html_guardado = ''): ?array`.
  - Devuelve la forma de arriba, o `null` si no queda nada que mostrar (ni medios ni html).
  - Acepta también la forma antigua, con `medios` como lista de textos.
  - El tipo de cada medio sale de la dirección: si el host es de YouTube, `youtube`; si acaba en `.mp4`, `.webm` o `.mov`, `video`; si no, `image`.
  - Descarta las direcciones que no son http(s).
  - Si `$puede_html` es falso, el `html` es `$html_guardado`, nunca el que llega.
- Produces: `anuncio_vigente(array $a, string $hoy): bool`. Es verdad si la campaña está `activo` y `$hoy` está dentro de `inicio..fin`, con los dos días incluidos. Una fecha vacía no pone límite.
- Produces: `anuncios_publicos(string $hoy): array`. Es lo que va en `portal.anuncios`, con `activo` sustituido por `anuncio_vigente(...)`.
- Produces: `guardar_anuncios(array $entrada, bool $puede_html): string[]`. Devuelve los errores; un hueco desconocido es un error.
- Produces: la pantalla «Publicidad». Cada hueco lleva:
  - anunciante y enlace;
  - «Abrir en»: Automático, Esta pestaña o Pestaña nueva;
  - formato, solo en los huecos centrales;
  - archivos, con el botón de la biblioteca;
  - código de red, visible solo con `unfiltered_html`;
  - segundos entre piezas;
  - «Activa»;
  - «Desde» y «Hasta».
- Produces: `anunciosWP()` en Astro, que pasa cada campaña a `AdSlot`:
  - `advertiser` ← `anunciante`;
  - `href` ← `urlHttp(destino)`;
  - `destino` ← `apertura`;
  - `media` ← `medios`, con `type` ← `tipo`, `url` y `poster` (pasados por `urlHttp`);
  - `html`;
  - `rotationMs` ← `rotacionMs`;
  - `active` ← `activo`;
  - `formato`.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `probar-cms.mjs`:

```js
test('publicidad: fechas, html, medios y rotación', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{normalizar_anuncio, anuncio_vigente};
    $a = normalizar_anuncio(['anunciante' => 'A', 'medios' => ['https://cms.actualidadalmanzora.es/x.jpg', 'javascript:alert(1)', 'https://youtu.be/dQw4w9WgXcQ', 'https://e.es/v.mp4'],
      'html' => '<script>x</script>', 'rotacionMs' => 500, 'activo' => true, 'inicio' => '2026-12-10', 'fin' => '2026-12-20'], false);
    $b = normalizar_anuncio(['html' => '<ins class="adsbygoogle"></ins>'], true);
    $c = normalizar_anuncio(['html' => '<i>nuevo</i>'], false, '<i>guardado</i>');
    echo wp_json_encode([array_column($a['medios'], 'tipo'), $a['html'], $a['rotacionMs'],
      anuncio_vigente($a, '2026-12-09'), anuncio_vigente($a, '2026-12-10'), anuncio_vigente($a, '2026-12-20'), anuncio_vigente($a, '2026-12-21'),
      anuncio_vigente(['activo' => false] + $a, '2026-12-15'), $b['html'] !== '', $c['html'], normalizar_anuncio(['anunciante' => 'Sin nada'], true)]);`);
  assert.deepEqual(JSON.parse(salida), [['image', 'youtube', 'video'], '', 2000, false, true, true, false, false, true, '<i>guardado</i>', null]);
});
```

  En `probar-wordpress.mjs`, la portada simulada pasa a devolver estas campañas:

```js
anuncios: {
  'izq-1': { anunciante: 'Campaña', destino: 'https://cliente.example/', apertura: 'nueva', formato: null, html: '', rotacionMs: 8000, activo: true,
             medios: [{ tipo: 'image', url: 'https://example.org/cartel.jpg' }, { tipo: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' }] },
  'der-1': { anunciante: 'Red', destino: '', apertura: 'auto', formato: null, medios: [], html: '<ins class="red"></ins>', rotacionMs: 6000, activo: true },
  'centro-2': { anunciante: 'Apagada', destino: '', apertura: 'auto', formato: 'ancho', medios: [{ tipo: 'image', url: 'https://example.org/b.jpg' }], html: '', rotacionMs: 6000, activo: false },
},
```

  Y comprueba lo que sale por `/api/ads.json`:

```js
const { slots } = JSON.parse(await html('/api/ads.json'));
const por = Object.fromEntries(slots.map(s => [s.id, s]));
assert.deepEqual([por['izq-1'].destino, por['izq-1'].rotationMs, por['izq-1'].media.map(m => m.type)], ['nueva', 8000, ['image', 'youtube']]);
assert.equal(por['der-1'].html, '<ins class="red"></ins>');
assert.equal(por['centro-2'].active, false);
assert.equal(por['centro-2'].formato, 'ancho');
```

  La comprobación de anuncios que ya hay en esa prueba se adapta a la forma nueva.

- [ ] **Step 2: Ejecutar las dos baterías.** Expected: FAIL.
  - cms: `normalizar_anuncio` no existe.
  - Astro: `anunciosWP` espera `medios` como lista de textos y se salta `html`, `rotacionMs`, `apertura` y `activo`.

- [ ] **Step 3: Implementar `inc/publicidad.php` y `anunciosWP`.**
  - `portal.anuncios` pasa a ser `anuncios_publicos(wp_date('Y-m-d'))`.
  - La pantalla avisa de que el código de red se inyecta tal cual en la página.

- [ ] **Step 4: Desplegar en cms, compilar y ejecutar las dos baterías.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): publicidad completa con código de red, rotación, fechas y apagado`.

### Task 3: Traer de Postgres lo que ya está configurado

**Files:**
- Create: `wordpress/almanzora-astro/inc/portal-cli.php`. Se carga solo con `defined('WP_CLI') && WP_CLI`.
- Modify: `wordpress/almanzora-astro/inc/portal.php`. Añade `exportar_portal` e `importar_portal`.
- Create: `wordpress/cms/portal-desde-postgres.sql`
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: `guardar_ajustes` y `guardar_videos` (tarea 1), y `guardar_anuncios` (tarea 2).
- Produces: `exportar_portal(): array{ajustes: array, videos: array, anuncios: array}`. Es la forma guardada completa, con `activo`, `inicio` y `fin` sin evaluar.
- Produces: `importar_portal(array $datos): array{ajustes: int, videos: int, campanas: int, errores: string[]}`.
  - Pasa cada parte por `guardar_ajustes`, `guardar_videos` y `guardar_anuncios(..., true)`.
  - Cuenta lo que quedó guardado.
- Produces: dos comandos que solo envuelven esas funciones.
  - `wp almanzora portal exportar` escribe el JSON en la salida.
  - `wp almanzora portal importar <fichero|->` lee el JSON e imprime `ajustes N, vídeos N, campañas N, errores: …|ninguno`.

  Ahora sirven para traer lo de Postgres. El día D (fase 4) servirán para conservar el portal de cms si se reimporta la base.
- Produces: `portal-desde-postgres.sql`. Solo lee. Se ejecuta con `psql -At` en `vodcs07vf0l4suoriusvgjis` y devuelve una sola línea JSON con la forma de `importar_portal`.
  - **Origen:** las tablas `ajustes (clave, valor)`, `videos (youtube_id, titulo, orden, activo)` (las activas, por `orden`) y `ad_slots (id, advertiser, href, media, rotation_ms, html, active, formato, destino)` (las que tienen medios o html).
  - **Ajustes:** pasan de snake_case a camelCase con la tabla de `TEXTOS_AJUSTES` y `LIMITES_AJUSTES`. `portada_slug` no se trae.
  - **Vídeos:** cada uno pasa a `{titulo, url: 'https://www.youtube.com/watch?v=' || youtube_id}`.
  - **Huecos:**
    - `advertiser` → `anunciante`;
    - `href` → `destino`;
    - `destino` → `apertura`;
    - `media` → `medios`, con `type` → `tipo`;
    - `rotation_ms` → `rotacionMs`;
    - `active` → `activo`;
    - `inicio` y `fin` vacíos.
  - **Direcciones:** `https://www.actualidadalmanzora.es/wp-content/uploads/` pasa a `https://cms.actualidadalmanzora.es/wp-content/uploads/`. Se ha comprobado el 14-dic que esas fotos responden 200 en cms.

- [ ] **Step 1: Escribir las pruebas que fallan.**

```js
test('portal: importar y exportar', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{importar_portal, exportar_portal};
    global $wpdb; $wpdb->query('START TRANSACTION');
    $r = importar_portal(['ajustes' => ['director' => 'Dirección B', 'titularNif' => 'mal'],
      'videos' => [['titulo' => 'V', 'url' => 'https://youtu.be/dQw4w9WgXcQ']],
      'anuncios' => ['izq-2' => ['anunciante' => 'C', 'medios' => [['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/a.jpg']], 'activo' => true],
                     'falso-9' => ['anunciante' => 'X', 'html' => '<i></i>']]]);
    $e = exportar_portal(); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$r['ajustes'], $r['videos'], $r['campanas'], count($r['errores']), $e['ajustes']['director'], $e['anuncios']['izq-2']['anunciante'], isset($e['anuncios']['falso-9'])]);`);
  assert.deepEqual(JSON.parse(salida), [1, 1, 1, 2, 'Dirección B', 'C', false]);
});

test('lo de Postgres sale en la forma del portal', { skip: !SSH }, () => {
  const sql = readFileSync(new URL('../wordpress/cms/portal-desde-postgres.sql', import.meta.url), 'utf8');
  const json = execFileSync('ssh', [SSH, `docker exec -i vodcs07vf0l4suoriusvgjis sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'`],
    { input: sql, encoding: 'utf8' });
  const p = JSON.parse(json);
  assert.equal(Object.keys(p.ajustes).length, 15);
  assert.equal(p.videos.length, 11);
  assert.equal(Object.keys(p.anuncios).length, 13);
  const urls = Object.values(p.anuncios).flatMap(a => a.medios.map(m => m.url));
  assert.ok(urls.length === 19 && urls.every(u => u.startsWith('https://cms.actualidadalmanzora.es/wp-content/uploads/')));
});
```

  Las cifras son las de Postgres el 14-dic: 15 ajustes que se traen, 11 vídeos activos, 13 huecos con algo y 19 piezas. Si cambian antes de ejecutar el plan, se actualizan aquí con una consulta de solo lectura.

- [ ] **Step 2: Ejecutar las pruebas de cms.** Expected: FAIL. Las funciones y el fichero SQL no existen.

- [ ] **Step 3: Implementar las funciones, los comandos y el SQL.** El SQL usa `json_build_object` y `json_object_agg`.

- [ ] **Step 4: Desplegar en cms y ejecutar las pruebas de cms.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): exportar e importar el portal, y traerlo de Postgres`.

### Task 4: Almacén de estadísticas y endpoint de escritura

**Files:**
- Create: `wordpress/almanzora-astro/inc/estadisticas.php`
- Modify: `wordpress/cms/configurar.php`. Llama a `crear_tablas_estadisticas()` y escribe `tablas de estadísticas al día`.
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: `huecos()` (tarea 2) y `clave_compartida()` (`inc/vista-previa.php`).
- Produces: `crear_tablas_estadisticas(): void`, con tres tablas creadas por `dbDelta` (InnoDB, utf8mb4).
  - La versión del esquema se guarda en la opción `almanzora_bd` (`1`).
  - `admin_init` vuelve a crearlas si esa opción falta o es antigua.

  Las tablas:
  - **`{prefix}almanzora_sesiones`:**
    - `id` VARCHAR(40) PK;
    - `visitante` CHAR(32);
    - `inicio` y `ultima_actividad`, DATETIME en UTC;
    - `fecha` DATE, el día de Madrid;
    - `paginas` y `segundos`, INT;
    - `referente` VARCHAR(255) y `referente_tipo` VARCHAR(20);
    - `utm_source`, `utm_medium` y `utm_campaign`, VARCHAR(80);
    - `pais` VARCHAR(8), y `region` y `ciudad`, VARCHAR(80);
    - `navegador`, `sistema` y `dispositivo`, VARCHAR(40);
    - `idioma` VARCHAR(12);
    - `ancho` SMALLINT NULL;
    - índice `(fecha)`.
  - **`{prefix}almanzora_visitas`:**
    - `id` BIGINT AUTO_INCREMENT;
    - `sesion_id` VARCHAR(40);
    - `visitante` CHAR(32);
    - `ruta` VARCHAR(300);
    - `titulo` VARCHAR(300) y `seccion` VARCHAR(60);
    - `segundos` SMALLINT y `profundidad` TINYINT;
    - `creada_en` DATETIME y `fecha` DATE;
    - índices `(fecha)` y `(sesion_id, ruta(191))`.
  - **`{prefix}almanzora_anuncios`:**
    - `fecha` DATE;
    - `hueco` VARCHAR(40);
    - `anunciante` VARCHAR(120);
    - `impresiones` y `clics`, INT;
    - PK `(fecha, hueco)`.
- Produces: `fecha_local(int $ts): string`, que es `wp_date('Y-m-d', $ts)`.
- Produces: `sal_del_dia(string $fecha): string`. Hace `add_option("almanzora_sal_$fecha", bin2hex(random_bytes(32)), '', false)` y después `get_option`. Así, dos peticiones a la vez acaban con la misma sal.
- Produces: `guardar_lote(array $sucesos, int $ahora): array{guardados: int, descartados: int}`. Procesa en orden y como mucho 500 sucesos. Cada tipo:
  - **`{t:'vista', sesion, ruta, huella, titulo?, seccion?, referente?, referenteTipo?, utmSource?, utmMedium?, utmCampaign?, pais?, region?, ciudad?, navegador?, sistema?, dispositivo?, idioma?, ancho?}`:**
    - inserta la sesión, o le suma una página si ya existe (`ON DUPLICATE KEY UPDATE`; la procedencia se queda la del principio);
    - inserta la visita;
    - `visitante = substr(hash('sha256', sal_del_dia(fecha) . '|' . huella), 0, 32)`;
    - `creada_en = gmdate(..., $ahora)` y `fecha = fecha_local($ahora)`.
  - **`{t:'salida', sesion, ruta, segundos, profundidad}`:**
    - en la última visita de esa sesión y ruta, `segundos = GREATEST(segundos, min(1800, max(0, s)))`;
    - `profundidad = GREATEST(profundidad, 0..100)`;
    - suma los segundos a la sesión.

    Un valor que no es número cuenta como 0.
  - **`{t:'anuncios', a: [{slot, anunciante?, impresiones?, clics?}]}`:**
    - suma en `(fecha, hueco)`, de 0 a 20 de cada cosa por elemento;
    - refresca el anunciante;
    - los huecos que no están en `huecos()` se ignoran.
  - **Se descarta el suceso** si:
    - el tipo es desconocido;
    - le falta la sesión o la ruta;
    - en una vista, la huella no es de 64 caracteres hexadecimales;
    - en anuncios, `a` no es una lista.

    Los textos se recortan a la longitud de su columna.
- Produces: `limpiar_estadisticas(string $hoy): void`. Borra lo que pasa de 400 días en visitas y sesiones, de 800 en anuncios, y las sales de más de 7 días. Se llama desde el endpoint en 1 de cada 200 lotes.
- Produces: `POST almanzora/v1/estadisticas`, con cuerpo `{sucesos: [...]}`.
  - Responde `{guardados, descartados}`.
  - Sin la cabecera `X-Almanzora-Clave` correcta, o sin clave en cms, responde 401.
  - Con un cuerpo de más de 256 KB, o sin `sucesos` como lista, responde 400.

- [ ] **Step 1: Escribir las pruebas que fallan.**

```js
test('estadísticas: sin clave no se escribe', async () => {
  for (const cabeceras of [{}, { 'x-almanzora-clave': 'mala' }]) {
    const r = await pedir('/wp-json/almanzora/v1/estadisticas', { metodo: 'POST', cabeceras });
    assert.equal(r.status, 401);
  }
});

test('estadísticas: un lote se guarda y lo malformado se descarta', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    $h = str_repeat('a', 64); $ahora = time();
    $r = new WP_REST_Request('POST', '/almanzora/v1/estadisticas');
    $r->set_header('X-Almanzora-Clave', getenv('ALMANZORA_CLAVE')); $r->set_header('Content-Type', 'application/json');
    $r->set_body(wp_json_encode(['sucesos' => [
      ['t' => 'vista', 'sesion' => 'prueba-1', 'ruta' => '/ensayo/', 'huella' => $h, 'titulo' => 'T', 'referenteTipo' => 'Buscador'],
      ['t' => 'vista', 'sesion' => '', 'ruta' => '/x/', 'huella' => $h],
      ['t' => 'vista', 'sesion' => 'prueba-2', 'ruta' => '/y/', 'huella' => 'corta'],
      ['t' => 'salida', 'sesion' => 'prueba-1', 'ruta' => '/ensayo/', 'segundos' => -5, 'profundidad' => 'mucho'],
      ['t' => 'salida', 'sesion' => 'prueba-1', 'ruta' => '/ensayo/', 'segundos' => 4000, 'profundidad' => 250],
      ['t' => 'anuncios', 'a' => [['slot' => 'izq-1', 'anunciante' => 'M', 'impresiones' => 99, 'clics' => 1], ['slot' => 'falso-9', 'impresiones' => 1]]],
      ['t' => 'anuncios', 'a' => 'no'], ['t' => 'otro'],
    ]]));
    $res = rest_do_request($r); $p = $wpdb->prefix;
    $v = $wpdb->get_row("select segundos, profundidad, visitante from {$p}almanzora_visitas where sesion_id = 'prueba-1'", ARRAY_A);
    $a = $wpdb->get_row("select impresiones, clics from {$p}almanzora_anuncios where hueco = 'izq-1' and fecha = '" . \\Almanzora\\Astro\\fecha_local($ahora) . "'", ARRAY_A);
    $falso = (int) $wpdb->get_var("select count(*) from {$p}almanzora_anuncios where hueco = 'falso-9'");
    $wpdb->query('ROLLBACK');
    echo wp_json_encode([$res->get_status(), $res->get_data(), $v, $a, $falso]);`);
  const [status, datos, visita, anuncio, falso] = JSON.parse(salida);
  assert.equal(status, 200);
  assert.deepEqual(datos, { guardados: 4, descartados: 4 });
  assert.equal(Number(visita.segundos), 1800);
  assert.equal(Number(visita.profundidad), 100);
  assert.match(visita.visitante, /^[a-f0-9]{32}$/);
  assert.deepEqual([Number(anuncio.impresiones), Number(anuncio.clics)], [20, 1]);
  assert.equal(falso, 0);
});

test('estadísticas: medianoche de Madrid y sal diaria', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{fecha_local, sal_del_dia};
    global $wpdb; $wpdb->query('START TRANSACTION');
    $noche = gmmktime(23, 30, 0, 12, 31, 2026);
    $r = [fecha_local($noche), sal_del_dia('2027-01-01') === sal_del_dia('2027-01-01'), sal_del_dia('2027-01-01') !== sal_del_dia('2027-01-02')];
    $wpdb->query('ROLLBACK'); echo wp_json_encode($r);`);
  assert.deepEqual(JSON.parse(salida), ['2027-01-01', true, true]);
});
```

  En el lote de prueba:
  - **Se guardan 4:** la vista buena, las dos salidas (acotadas) y el primer suceso de anuncios. Dentro de ese suceso, el hueco `falso-9` se ignora.
  - **Se descartan 4:** la vista sin sesión, la de la huella corta, el de anuncios con `a: 'no'` y el de tipo `otro`.

- [ ] **Step 2: Ejecutar las pruebas de cms.** Expected: FAIL. La ruta no existe (404) y las funciones tampoco.

- [ ] **Step 3: Implementar `inc/estadisticas.php` y la línea nueva de `configurar.php`.** Todas las consultas van con `$wpdb->prepare`.

- [ ] **Step 4: Desplegar en cms y ejecutar las pruebas de cms.** Expected:
  - PASS;
  - la salida de `desplegar.sh` incluye `tablas de estadísticas al día`.

- [ ] **Step 5: Commit:** `feat(cms): estadísticas sin cookies en tablas propias, escritas solo con clave`.

### Task 5: Informes y pantalla de estadísticas

**Files:**
- Create: `wordpress/almanzora-astro/inc/estadisticas-panel.php`
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: las tablas, `guardar_lote` y `fecha_local` de la tarea 4.
- Produces: `informe_estadisticas(int $dias, string $hoy): array`. `$dias` es 7, 30, 90 o 365; con otro valor se usan 30. Lleva:
  - **`resumen`:** `{visitas, visitantes, sesiones, segundosMedia, paginasPorSesion, rebote}`. El rebote es la proporción de sesiones de una sola página, de 0 a 1.
  - **`serie`:** `[{fecha, visitas, visitantes, sesiones}]`, una fila por día del rango, aunque ese día no haya visitas.
  - **`paginas`:** las 25 más vistas, `[{ruta, titulo, visitas, segundosMedia, profundidadMedia}]`. El título es el más reciente, y las medias no cuentan los ceros.
  - **`procedencias`:** `[{etiqueta, valor}]`, de `referente_tipo` de las sesiones, como mucho 8.
  - **`referentes`:** igual, de `referente`, como mucho 15.
  - **`anunciantes`:** `[{anunciante, impresiones, clics, ctr}]`, con `ctr = round(clics / impresiones, 4)`.
  - **`huecos`:** `[{hueco, anunciante, impresiones, clics, ctr}]`.
- Produces: `csv_publicidad(string $desde, string $hasta): string`.
  - Empieza con la marca UTF-8 y usa `;` como separador, que es lo que abre bien Excel en español.
  - La primera línea es `fecha;hueco;anunciante;impresiones;clics`, y después va una fila por día y hueco, ordenadas por fecha.
  - Escribe con `fputcsv`.
- Produces: la pantalla «Estadísticas».
  - Un selector de 7, 30, 90 o 365 días.
  - El resumen.
  - La serie, en una tabla con barras de CSS y sin librerías.
  - Lo más leído, la procedencia, y la publicidad por anunciante y por hueco.
  - El formulario «Descargar CSV de publicidad», con desde y hasta. Va a `admin_post_almanzora_csv_publicidad` (nonce y `edit_others_posts`), que responde `text/csv; charset=utf-8` con `Content-Disposition: attachment`.

- [ ] **Step 1: Escribir la prueba que falla.**

```js
test('informe y CSV de estadísticas', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, informe_estadisticas, csv_publicidad, fecha_local};
    global $wpdb; $wpdb->query('START TRANSACTION');
    $ahora = time(); $hoy = fecha_local($ahora); $h = str_repeat('b', 64);
    guardar_lote([
      ['t' => 'vista', 'sesion' => 'inf-1', 'ruta' => '/una/', 'huella' => $h, 'titulo' => 'Una', 'referenteTipo' => 'Redes', 'referente' => 'facebook.com'],
      ['t' => 'vista', 'sesion' => 'inf-1', 'ruta' => '/dos/', 'huella' => $h, 'titulo' => 'Dos'],
      ['t' => 'salida', 'sesion' => 'inf-1', 'ruta' => '/una/', 'segundos' => 30, 'profundidad' => 50],
      ['t' => 'anuncios', 'a' => [['slot' => 'der-2', 'anunciante' => 'Anunciante "uno"; S.L.', 'impresiones' => 10, 'clics' => 1]]],
    ], $ahora);
    $i = informe_estadisticas(7, $hoy); $csv = csv_publicidad($hoy, $hoy); $wpdb->query('ROLLBACK');
    $u = array_values(array_filter($i['paginas'], fn ($p) => $p['ruta'] === '/una/'))[0];
    $an = array_values(array_filter($i['anunciantes'], fn ($a) => str_starts_with($a['anunciante'], 'Anunciante')))[0];
    echo wp_json_encode([count($i['serie']), end($i['serie'])['fecha'] === $hoy, $u['segundosMedia'], $an['ctr'],
      in_array('Redes', array_column($i['procedencias'], 'etiqueta'), true), substr($csv, 0, 3) === "\\xEF\\xBB\\xBF", explode("\\n", substr($csv, 3))[0],
      str_contains($csv, '"Anunciante ""uno""; S.L."')]);`);
  assert.deepEqual(JSON.parse(salida), [7, true, 30, 0.1, true, true, 'fecha;hueco;anunciante;impresiones;clics', true]);
});
```

- [ ] **Step 2: Ejecutar las pruebas de cms.** Expected: FAIL, porque `informe_estadisticas` no existe.

- [ ] **Step 3: Implementar `inc/estadisticas-panel.php`.**

- [ ] **Step 4: Desplegar en cms y ejecutar las pruebas de cms.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat(cms): pantalla de estadísticas y CSV de publicidad`.

### Task 6: Astro envía las estadísticas a WordPress

**Files:**
- Create: `src/lib/stats/preparar.ts`
- Create: `src/lib/wordpress/estadisticas.ts`
- Modify: `src/pages/api/stats/registro.ts`. En modo WordPress prepara el suceso y lo pone en la cola; nunca toca Postgres.
- Modify: `src/middleware.ts`. Se quita la línea que en modo WordPress contesta 204 a `/api/stats/registro`.
- Modify: `src/layouts/Layout.astro`. `<Analitica />` se pinta si `!wordpress || estadisticasWPActivas()`, y nunca cuando `Astro.originPathname` empieza por `/vista-previa`.
- Test: `scripts/probar-wordpress.mjs`

**Interfaces:**
- Consumes: el formato de suceso de la tarea 4.
- Produces: `prepararSuceso(datos: Record<string, unknown>, cabeceras: Headers, propioHost: string): SucesoWP | null`, en `src/lib/stats/preparar.ts`.
  - Devuelve `null` si le falta la sesión o la ruta. Los robots ya los para `registro.ts`.
  - `t: 'salida'` pasa `sec` → `segundos` y `p` → `profundidad`.
  - `t: 'anuncios'` pasa `a` tal cual.
  - En una vista:
    - `huella = sha256(origenDe(cabeceras) + '|' + ua)` en hexadecimal;
    - la procedencia sale de `leerProcedencia(rf, us, propioHost)`;
    - navegador, sistema y dispositivo salen de `leerAgente`;
    - `pais`, `region` y `ciudad`, de las mismas cabeceras que lee hoy `registrar.ts`;
    - `ti` → `titulo`, `se` → `seccion`, `la` → `idioma`, `an` → `ancho`, y los `utm`;
    - los textos se recortan como en `registrar.ts`.

    Nunca lleva la IP ni el User-Agent.
- Produces: `src/lib/wordpress/estadisticas.ts`:
  - **`type SucesoWP`.**
  - **`estadisticasWPActivas(): boolean`.** Es verdad con `wordpress !== ''`, `WORDPRESS_PORTAL === '1'` y `ALMANZORA_CLAVE` con valor (`envSecreto`).
  - **`encolarSuceso(s: SucesoWP): void`.**
    - El primer suceso de la cola programa el envío a los `LOTE_MS = 2000` ms.
    - Si la cola llega a `LOTE_MAXIMO = 200`, se envía en el momento.
    - Pasados `COLA_MAXIMA = 2000` en cola, los nuevos se descartan, con un aviso como mucho una vez por minuto.
  - **El envío** es `POST {wordpress}/wp-json/almanzora/v1/estadisticas` con `X-Almanzora-Clave`, `{sucesos}` y `AbortSignal.timeout(10_000)`. Si falla, el lote se pierde con un `console.warn('[estadisticas] …')` y no se reintenta. La petición del lector nunca espera a este envío.
- Produces: en modo WordPress, `registro.ts` responde 204 sin hacer nada cuando `estadisticasWPActivas()` es falso.

- [ ] **Step 1: Escribir la prueba que falla.**
  - El WordPress simulado guarda cada `POST /wp-json/almanzora/v1/estadisticas` en `lotes`, como `{clave, cuerpo}`: la cabecera `x-almanzora-clave` y el cuerpo leído de `req`. Lo guarda también cuando responde mal.
  - Con `lotesRotos = true` responde 500.
  - Antes de importar el build se pone `process.env.ALMANZORA_CLAVE = 'clave-de-prueba'`.

```js
const navegador = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' };
const enviar = (cuerpo, cabeceras = navegador) => fetch(origen + '/api/stats/registro', { method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo) });
const esperarA = async (condicion) => { const hasta = Date.now() + 5000; while (!condicion() && Date.now() < hasta) await new Promise(r => setTimeout(r, 100)); };
assert.match(await html('/ensayo/'), /\/api\/stats\/registro/); // la analítica se pinta en modo WordPress
assert.doesNotMatch(await html('/vista-previa/?id=11&u=3&exp=9999999999&firma=' + 'a'.repeat(64)), /\/api\/stats\/registro/);
assert.equal((await enviar({ s: 'ses-1', r: '/ensayo/', ti: 'Mar y sol', rf: 'https://www.google.com/' })).status, 204);
await enviar({ t: 'salida', s: 'ses-1', r: '/ensayo/', sec: 42, p: 80 });
await enviar({ t: 'anuncios', s: 'ses-1', r: '/ensayo/', a: [{ slot: 'izq-1', anunciante: 'Campaña', impresiones: 1 }] });
await enviar({ s: 'bot-1', r: '/ensayo/' }, { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' });
await esperarA(() => lotes.length > 0);
assert.equal(lotes.length, 1, 'un solo lote para los tres sucesos');
assert.equal(lotes[0].clave, 'clave-de-prueba');
const { sucesos } = JSON.parse(lotes[0].cuerpo);
assert.deepEqual(sucesos.map(s => s.t), ['vista', 'salida', 'anuncios']);
assert.match(sucesos[0].huella, /^[a-f0-9]{64}$/);
assert.equal(sucesos[0].referenteTipo, 'Buscador');
assert.deepEqual([sucesos[1].segundos, sucesos[1].profundidad], [42, 80]);
assert.doesNotMatch(lotes[0].cuerpo, /Chrome\/140|Mozilla|127\.0\.0\.1|::1/);
// Con cms caído, el lector no espera, el lote no se reintenta y la cola no se atasca.
lotesRotos = true;
const antes = Date.now();
assert.equal((await enviar({ s: 'ses-2', r: '/ensayo/' })).status, 204);
assert.ok(Date.now() - antes < 1000);
await esperarA(() => lotes.length === 2);
await new Promise(r => setTimeout(r, 2500));
assert.equal(lotes.length, 2, 'un lote fallido no se reintenta');
lotesRotos = false;
await enviar({ s: 'ses-3', r: '/ensayo/' });
await esperarA(() => lotes.length === 3);
assert.deepEqual(JSON.parse(lotes[2].cuerpo).sucesos.map(s => s.sesion), ['ses-3']);
```

- [ ] **Step 2: Compilar y ejecutar la prueba de Astro.** Expected: FAIL. En modo WordPress la página no pinta la analítica y el middleware contesta 204 sin enviar nada.

- [ ] **Step 3: Implementar los dos módulos y los cambios en `registro.ts`, `middleware.ts` y `Layout.astro`.** El camino de Postgres, sin modo WordPress, no cambia.

- [ ] **Step 4: Compilar y ejecutar la prueba de Astro.** Expected: PASS, y `npx tsc --noEmit` limpio.

- [ ] **Step 5: Commit:** `feat(wordpress): las estadísticas van a WordPress en lotes`.

### Task 7: Despliegue en cms y en el frente de pruebas

**Files:**
- Modify: `scripts/probar-frente.mjs`
- Modify: `WORDPRESS.md`. La sección «Frente de pruebas y despliegue de cms» se amplía con:
  - las cuatro pantallas del menú «Almanzora»;
  - `wp almanzora portal exportar|importar` y `portal-desde-postgres.sql`;
  - que Astro necesita ya `ALMANZORA_CLAVE`, en la tabla de variables del frente.

**Interfaces:**
- Consumes: todo lo anterior.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `probar-frente.mjs`:

```js
test('la publicidad del gestor sale en el frente', async () => {
  const { slots } = JSON.parse(await (await fetch(FRENTE + '/api/ads.json')).text());
  assert.ok(slots.filter(s => s.active !== false && (s.html || s.media.length)).length >= 10);
});

test('una visita al frente llega a las estadísticas del gestor', { skip: !SSH }, async () => {
  const contar = () => Number(execFileSync('ssh', [SSH, '/root/migracion-almanzora/wp.sh', 'eval',
    `'global $wpdb; echo $wpdb->get_var("select count(*) from {$wpdb->prefix}almanzora_visitas where sesion_id = \\"humo-frente\\"");'`], { encoding: 'utf8' }).trim());
  const antes = contar();
  await fetch(FRENTE + '/api/stats/registro', { method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' },
    body: JSON.stringify({ s: 'humo-frente', r: '/prueba-de-humo/', ti: 'Prueba de humo' }) });
  const hasta = Date.now() + 15_000;
  while (contar() === antes && Date.now() < hasta) await new Promise(r => setTimeout(r, 1000));
  assert.equal(contar(), antes + 1);
});
```

  Si `probar-frente.mjs` ya tiene una función para wp-cli, se usa esa en vez de la llamada a `ssh`. Esta prueba deja una visita real de la sesión `humo-frente`, que el paso 7 borra.

- [ ] **Step 2: Ejecutar la prueba del frente.** Expected: FAIL. El gestor no tiene campañas y el registro no envía nada.

- [ ] **Step 3: Commit:** `test: el frente lee la publicidad y escribe estadísticas en el gestor`. Incluye `WORDPRESS.md`.

- [ ] **Step 4: Desplegar en cms y traer lo de Postgres.** Esto escribe solo opciones del plugin en cms.
  1. `wordpress/cms/desplegar.sh`.
  2. Traer lo de Postgres:
     ```
     ssh galeon 'docker exec -i vodcs07vf0l4suoriusvgjis sh -c '\''psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'\''' < wordpress/cms/portal-desde-postgres.sql \
       | ssh galeon '/root/migracion-almanzora/wp.sh almanzora portal importar -'
     ```
  Expected: `ajustes 15, vídeos 11, campañas 13, errores: ninguno`.

- [ ] **Step 5: Pedir a Jorge el OK** para tres cosas:
  - subir la rama a GitHub;
  - añadir `ALMANZORA_CLAVE` a la app `uxjn9gl4tnhh1ftbykqkgybf`;
  - redesplegarla.

  Sin ese OK no se sigue.

- [ ] **Step 6: Con el OK, hacerlo.**
  1. `git push origin wordpress-sin-cabeza`.
  2. Copiar la clave por la API de Coolify, con el túnel, en una sola tubería y sin imprimirla.
     - Origen: `GET /api/v1/services/v23z2qomfrwqlvvjvqm5nja0/envs`, la variable `SERVICE_PASSWORD_64_ALMANZORA`.
     - Destino: `POST /api/v1/applications/uxjn9gl4tnhh1ftbykqkgybf/envs` con `{key: 'ALMANZORA_CLAVE', value, is_preview: false, is_literal: true}`.

     Después solo se comprueba que existe.
  3. `POST /api/v1/deploy?uuid=uxjn9gl4tnhh1ftbykqkgybf`, y esperar a que `GET /api/v1/deployments/{id}` dé `finished`.

- [ ] **Step 7: Ejecutar las tres baterías (cms, Astro y frente), mirar el registro de la app y borrar la visita de humo.** El borrado es `delete … where sesion_id = 'humo-frente'` en visitas y en sesiones. Expected:
  - todo PASS;
  - ningún `[estadisticas]` ni `[portal]` con error en el registro;
  - las campañas, los vídeos y los datos legales de Postgres se ven en almerianoticias24h.es.

- [ ] **Step 8: Pedir a Jorge que mire las cuatro pantallas del menú «Almanzora» en cms.** En «Estadísticas» tienen que salir las visitas del día en la web de pruebas.
