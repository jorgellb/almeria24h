# Publicidad moderna — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada imagen de un hueco de publicidad tenga su empresa, su enlace, sus fechas y sus cifras, con una pantalla nueva en el gestor (mapa de huecos y editor), y que la web use el enlace de cada imagen y cuente vistas y clics por imagen y por empresa.

**Architecture:**
- **Plugin `wordpress/almanzora-astro`:**
  - `inc/publicidad.php` cambia el modelo: una ficha por imagen. Pasa las campañas viejas una sola vez y publica en el portal la forma nueva y la vieja a la vez.
  - `inc/publicidad-api.php` (nuevo) da a la pantalla `GET` y `PUT almanzora/v1/publicidad`.
  - `inc/estadisticas.php` cuenta por imagen (`anuncios_piezas`, tabla nueva) y por empresa (`anuncios`, con la clave ampliada).
- **La pantalla** es una aplicación React con los componentes que trae WordPress (`wp.element`, `wp.components`, `wp.apiFetch`, `wp.media`):
  - el código fuente va en `wordpress/publicidad-panel/`;
  - esbuild la compila en `wordpress/almanzora-astro/build/`;
  - `desplegar.sh` la compila antes de copiar.
- **En Astro:**
  - `portal.ts` entiende las dos formas;
  - `AdCreative` pone un enlace por imagen;
  - un contador nuevo (`src/lib/anunciosVistos.ts`) sustituye la vigilancia de `Analitica.astro`.

**Tech Stack:** WordPress 7.2 (PHP 8.5, MariaDB) en Coolify; React 19 de WordPress en el escritorio; esbuild 0.28.2; Astro 7 SSR con React 19; pruebas con `node:test` (Node 26, que importa `.ts` sin compilar).

**Spec:** `docs/superpowers/specs/2026-12-15-publicidad-moderna-design.md` (aprobado por Jorge el 15-dic a las 10:05).

## Decisiones tomadas al preparar el plan

- **Tablas:** se guarda en dos tablas: `anuncios` por empresa, con la clave ampliada, y `anuncios_piezas` por imagen. El CSV no cambia de columnas. Ya está escrito así en el diseño (apartado «Dónde se guarda»).
- **Envío del navegador:** no se sube el tope de 40 elementos por suceso. El navegador parte el envío en trozos de 30, porque `/api/stats/registro` rechaza cuerpos de más de 4.000 caracteres; así no se pierde ninguna entrada. El diseño decía que el tope subía y ya está corregido.
- **Código de red:** el hueco conserva un campo `anunciante`. Es el nombre con el que cuentan las vistas de un hueco que solo tiene código de red, y lo que lee la web de antes. Las campañas viejas lo traen tal cual.
- **Cifras por empresa en el navegador:** el navegador no manda nombres. Cada entrada lleva `vistasEmpresa` (0 o 1), y el gestor busca la empresa en la ficha de la pieza.

## Global Constraints

- Todo el texto de pantalla en español llano. Los mensajes de error son los de este plan, al pie de la letra.
- Los 22 huecos y sus nombres no cambian: `izq-1..7`, `der-1..7` y `centro-1..8`. `centro-1` es ancho de fábrica y los demás huecos centrales, pequeños.
- Como mucho 20 piezas por hueco.
- Velocidades:
  - fundido: 2–30 s entre imágenes, 6 s de fábrica (`rotacionMs`, de 2000 a 30000);
  - carrusel: 10–120 s por vuelta, 40 s de fábrica (`vueltaS`).
- Los enlaces solo pueden ser `http` o `https` con host (`url_http()`).
- El id de una pieza cumple `/^[a-z0-9]{6,20}$/`.
- El código de red solo se cambia con `unfiltered_html`. Sin ese permiso se conserva el que había.
- La pantalla y su API son solo para administradores (`manage_options`).
- `anuncios_piezas` también se borra a los 800 días (`DIAS_ANUNCIOS`).
- Mientras la web no se redespliegue, lo que publica el portal tiene que seguir llevando lo que lee la web de ahora:
  - `anunciante`, `destino`, `apertura`, `medios`, `rotacionMs`, `activo`, `formato` y `html`;
  - en los huecos de carrusel, `rotacionMs` publicado = `vueltaS × 1000`.
- El navegador nunca manda nombres de empresa: el gestor los toma de la ficha.
- Ninguna dependencia nueva salvo `esbuild` (0.28.2, la que ya está instalada) como dependencia de desarrollo. React y los componentes los pone WordPress.
- Antes de compilar en local, la CI de la tienda tiene que estar parada. Esta orden tiene que imprimir 0:
  `cd ~/Documentos/oveja-bohemia && gh run list --branch main --status in_progress --json databaseId --jq length`
- **Permisos:**
  - Desplegar el plugin en cms (la copia de pruebas) con `wordpress/cms/desplegar.sh` está permitido, como en las fases anteriores.
  - Subir la rama, redesplegar almerianoticias24h.es y fusionar en main solo con el OK de Jorge.
- **Pruebas:**
  - cms: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`
  - Astro: `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress`, más `npx tsc --noEmit` y `npx astro check`
  - unidades: `npm run test:unidades`
- **Commits:**
  - Antes de hacerlos, toma la identidad del último commit:
    `export GIT_AUTHOR_NAME="$(git log -1 --format=%an)" GIT_AUTHOR_EMAIL="$(git log -1 --format=%ae)" GIT_COMMITTER_NAME="$(git log -1 --format=%cn)" GIT_COMMITTER_EMAIL="$(git log -1 --format=%ce)"`
  - Cada mensaje acaba con:
    `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
    `Claude-Session: https://claude.ai/code/session_01NY2FPLKpSwhjo3RH5QV7EY`

## Review Focus

1. **Hueco encendido pero sin nada que enseñar** (todas sus piezas caducadas o apagadas y sin código de red): no debe dejar una caja vacía en la web. El portal lo publica con `activo: false` y `medios: []`. Lo prueba la tarea 1.
2. **Reordenar o retocar una pieza:** conserva su id, así que sus cifras siguen sumando. Lo prueban la tarea 3 (guardar reordenando) y la tarea 1 (el paso da los mismos ids si se repite).
3. **Un administrador sin `unfiltered_html`** guarda un hueco con código de red: el código guardado no cambia. Lo prueba la tarea 3.
4. **Un hueco que solo tiene código de red** sigue contando sus vistas, con el `anunciante` del hueco. Lo prueba la tarea 2.
5. **Una pieza «Sin enlace»** junto a otras con enlace no hereda el enlace de nadie en la web. Lo prueba la tarea 7.

---

### Task 1: Ficha por imagen, paso de las campañas viejas y portal compatible

**Files:**
- Modify: `wordpress/almanzora-astro/inc/publicidad.php`. Se reescribe el modelo; el formulario viejo y su `admin_post_almanzora_publicidad` se van.
- Test: `scripts/probar-cms.mjs`.
  - La prueba «publicidad: fechas, html, medios y rotación» se sustituye por las tres de abajo: usa `normalizar_anuncio` y `anuncio_vigente`, que desaparecen.
  - Se quedan igual y tienen que seguir pasando:
    - «publicidad: el código de red avisa de las cookies»;
    - «portal: importar y exportar», que importa una campaña en forma vieja y es la prueba de que la importación sigue aceptándola;
    - «estadísticas: el anunciante sale de la campaña, no del lector», con una campaña vieja sin piezas.

**Interfaces:**
- Consumes: `huecos()`, `url_http()`, `tipo_de_medio()`, `fecha_o_vacia()` y `formato_de()`, que ya existen y se quedan.
- Produces (todas en el espacio de nombres `Almanzora\Astro`):
  - **Constantes:** `ROTACION_POR_DEFECTO = 6000`, `VUELTA_POR_DEFECTO = 40`, `MEDIOS_POR_HUECO = 20`, `DIAS_AVISO_FIN = 7`.
  - **Opciones:**
    - `aa_astro_anuncios`: hueco ⇒ campaña nueva;
    - `aa_astro_anuncios_forma`: `'2'` tras el paso;
    - `aa_astro_anuncios_v1`: copia de antes del paso, sin autoload.
  - **Campaña:**
    `['anunciante' => string, 'formato' => 'ancho'|'pequeno'|null, 'activo' => bool, 'html' => string, 'rotacionMs' => int, 'vueltaS' => int, 'piezas' => list<Pieza>, 'modificado' => int]`.
  - **Pieza:**
    `['id' => string, 'tipo' => 'image'|'video'|'youtube', 'url' => string, 'poster'? => string, 'empresa' => string, 'destino' => string, 'sinEnlace' => bool, 'apertura' => 'auto'|'misma'|'nueva', 'inicio' => string, 'fin' => string, 'activa' => bool]`.
  - **Error:** `['pieza' => ?string, 'campo' => string, 'mensaje' => string]`.
  - **Funciones:**
    - `movimiento_de(string $hueco, ?string $formato): string` devuelve `'carrusel'` en un hueco central pequeño y `'fundido'` en todos los demás.
    - `validar_hueco(string $hueco, array $bruto, bool $puede_html, array $guardado, bool $estricto): array{campana: ?array, errores: list<Error>}`:
      - acepta la forma vieja y la convierte antes;
      - `campana` vale `null` si no queda ni pieza ni código.
    - `convertir_campana_vieja(string $hueco, array $vieja): array` da una campaña nueva con ids deterministas: `'m' . substr(md5("$hueco|$indice|$url"), 0, 10)`.
    - `pieza_vigente(array $pieza, string $hoy): bool`
    - `piezas_vigentes(array $campana, string $hoy): list<Pieza>`. Si el hueco está apagado, la lista sale vacía.
    - `estado_hueco(?array $campana, string $hoy): 'libre'|'parada'|'pronto'|'marcha'`
    - `nombre_de_pieza(array $pieza): string` da el nombre del fichero; en YouTube, su dirección.
    - `anuncios_publicos(string $hoy): array` da la forma nueva más los campos viejos.
    - `guardar_anuncios(array $entrada, bool $puede_html): string[]` guarda en bloque, para importar. Su firma no cambia.
    - `migrar_anuncios(): bool`, enganchada a `init` con prioridad 5.
    - `pantalla_publicidad(): void`, la carcasa de la pantalla.

- [ ] **Step 1: Escribir las pruebas**

```js
test('publicidad: piezas con su empresa, su enlace y sus fechas', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{validar_hueco, pieza_vigente, piezas_vigentes, estado_hueco};
    $p = fn ($x = []) => $x + ['id' => 'pabc123', 'tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/a.jpg',
      'empresa' => 'Óptica', 'destino' => 'https://optica.example/', 'apertura' => 'auto', 'activa' => true];
    $ok = validar_hueco('centro-5', ['formato' => 'pequeno', 'activo' => true, 'piezas' => [$p(),
      $p(['id' => 'pdef456', 'destino' => '', 'sinEnlace' => true]),
      $p(['id' => 'pghi789', 'tipo' => 'youtube', 'url' => 'https://youtu.be/dQw4w9WgXcQ', 'destino' => ''])]], false, [], true);
    $sin = validar_hueco('izq-1', ['piezas' => [$p(['destino' => ''])]], false, [], true);
    $mal = validar_hueco('izq-1', ['piezas' => [$p(['empresa' => '', 'destino' => 'javascript:alert(1)', 'inicio' => '2026-12-20', 'fin' => '2026-12-10'])]], false, [], true);
    $veintiuna = validar_hueco('izq-1', ['piezas' => array_map(fn ($i) => $p(['id' => 'p' . str_pad((string) $i, 6, '0', STR_PAD_LEFT)]), range(1, 21))], false, [], true);
    $red = validar_hueco('der-1', ['html' => '<i>nuevo</i>'], false, ['html' => '<i>guardado</i>'], true);
    $f = $p(['inicio' => '2026-12-10', 'fin' => '2026-12-20']);
    echo wp_json_encode([count($ok['errores']), array_column($ok['campana']['piezas'], 'id'), $ok['campana']['vueltaS'], $ok['campana']['rotacionMs'],
      array_column($sin['errores'], 'campo'), array_column($sin['errores'], 'mensaje'), array_column($mal['errores'], 'campo'), array_column($veintiuna['errores'], 'campo'),
      $red['campana']['html'],
      pieza_vigente($f, '2026-12-09'), pieza_vigente($f, '2026-12-10'), pieza_vigente($f, '2026-12-20'), pieza_vigente($f, '2026-12-21'),
      estado_hueco(null, '2026-12-15'), estado_hueco(['activo' => false] + $ok['campana'], '2026-12-15'),
      estado_hueco(['piezas' => [$f]] + $ok['campana'], '2026-12-15'), estado_hueco($ok['campana'], '2026-12-15'),
      count(piezas_vigentes(['activo' => false] + $ok['campana'], '2026-12-15'))]);`);
  assert.deepEqual(JSON.parse(salida), [0, ['pabc123', 'pdef456', 'pghi789'], 40, 6000,
    ['destino'], ['Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».'], ['empresa', 'destino', 'fechas'], ['piezas'],
    '<i>guardado</i>', false, true, true, false, 'libre', 'parada', 'pronto', 'marcha', 0]);
});

test('publicidad: las campañas viejas pasan a fichas sin perder nada', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\convertir_campana_vieja;
    $vieja = ['anunciante' => 'Variado', 'destino' => 'https://v.example/', 'apertura' => 'nueva', 'formato' => 'pequeno', 'html' => '', 'rotacionMs' => 6000,
      'activo' => true, 'inicio' => '2026-12-01', 'fin' => '', 'medios' => [['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/1.jpg'],
      ['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/2.jpg']]];
    $a = convertir_campana_vieja('centro-5', $vieja); $b = convertir_campana_vieja('centro-5', $vieja);
    $sin = convertir_campana_vieja('centro-1', ['anunciante' => 'Marau 9 aniv', 'destino' => '', 'medios' => ['https://cms.actualidadalmanzora.es/m.jpg']]);
    $vivas = (array) get_option('aa_astro_anuncios', []); $copia = get_option('aa_astro_anuncios_v1');
    $ids = array_merge(...array_map(fn ($c) => array_column($c['piezas'] ?? [], 'id'), array_values($vivas)));
    echo wp_json_encode([array_column($a['piezas'], 'id') === array_column($b['piezas'], 'id'), count($a['piezas']),
      array_values(array_unique(array_column($a['piezas'], 'empresa'))), $a['piezas'][0]['destino'], $a['piezas'][0]['apertura'], $a['piezas'][0]['inicio'],
      $a['vueltaS'], $a['anunciante'], $sin['piezas'][0]['sinEnlace'], $sin['vueltaS'],
      get_option('aa_astro_anuncios_forma'), is_array($copia) && count($copia) === count($vivas),
      count(array_filter($ids, fn ($id) => preg_match('/^[a-z0-9]{6,20}$/', $id))) === count($ids)]);`);
  assert.deepEqual(JSON.parse(salida), [true, 2, ['Variado'], 'https://v.example/', 'nueva', '2026-12-01', 10, 'Variado', true, 40, '2', true, true]);
});

test('publicidad: el portal publica las fichas y lo que entiende la web de antes', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $wpdb->query('START TRANSACTION');
    $p = fn ($x) => $x + ['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/' . $x['id'] . '.jpg', 'destino' => '', 'sinEnlace' => false,
      'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $c = fn ($x) => $x + ['anunciante' => '', 'formato' => null, 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 1];
    update_option('aa_astro_anuncios', [
      'centro-5' => $c(['formato' => 'pequeno', 'vueltaS' => 30, 'piezas' => [$p(['id' => 'paaaaaa', 'empresa' => 'Uno', 'destino' => 'https://uno.example/']),
        $p(['id' => 'pbbbbbb', 'empresa' => 'Dos', 'sinEnlace' => true]), $p(['id' => 'pcccccc', 'empresa' => 'Tres', 'fin' => '2020-01-01'])]]),
      'izq-2' => $c(['piezas' => [$p(['id' => 'pdddddd', 'empresa' => 'Cuatro', 'activa' => false])]]),
    ]);
    $r = \\Almanzora\\Astro\\anuncios_publicos('2026-12-15'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([array_column($r['centro-5']['piezas'], 'id'), $r['centro-5']['anunciante'], $r['centro-5']['destino'], count($r['centro-5']['medios']),
      $r['centro-5']['rotacionMs'], $r['centro-5']['vueltaS'], $r['centro-5']['activo'], $r['centro-5']['piezas'][1]['destino'], $r['izq-2']['activo'], $r['izq-2']['medios']]);`);
  assert.deepEqual(JSON.parse(salida), [['paaaaaa', 'pbbbbbb'], 'Uno', 'https://uno.example/', 2, 30000, 30, true, '', false, []]);
});
```

- [ ] **Step 2: Verlas fallar**

Run: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern='publicidad' scripts/probar-cms.mjs`
Expected: FAIL. Las tres nuevas fallan con «Call to undefined function»; la de cookies pasa.

- [ ] **Step 3: Reescribir el modelo en `inc/publicidad.php`**

Las firmas son las del bloque Interfaces. Reglas que no se deducen de ellas:
- **`validar_hueco`:**
  - **Errores por pieza**, en este orden y con estos mensajes:
    - `empresa`: «Falta el nombre de la empresa.»
    - `url`: «La dirección de la imagen no es válida.»
    - `destino`, cuando falta: «Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».»
    - `destino`, cuando no es http(s): «El enlace tiene que empezar por https:// o http://.»
    - `fechas`: «La fecha final es anterior a la inicial.»
    - Las piezas de YouTube no piden enlace.
  - **Error de hueco** (`pieza` null), cuando hay más de 20: `piezas`, «Como mucho 20 imágenes por hueco.»
  - **Ids:** un id que no cumple el patrón o que ya está en el hueco se sustituye por `'p' . bin2hex(random_bytes(5))`.
  - **Modo no estricto** (importar): las piezas con error se quitan y los errores se devuelven igual.
  - **Velocidades:** `rotacionMs` se acota a 2000–30000 y `vueltaS` a 10–120.
  - **Código de red:** sin `$puede_html` se usa `$guardado['html']`.
- **`convertir_campana_vieja`:**
  - Acepta `medios` como lista de objetos `{tipo, url, poster}` o como lista de direcciones sueltas, igual que hoy.
  - Cada medio pasa a pieza con:
    - `empresa` = `anunciante`, o «Sin nombre» si venía vacío;
    - `destino` y `sinEnlace = destino === ''`;
    - `apertura`, `inicio` y `fin` de la campaña;
    - `activa = true`.
  - El `activo` de la campaña pasa al hueco. `anunciante` y `html` se quedan en el hueco, y `modificado = 1`.
  - `vueltaS`:
    - en carrusel, `min(120, max(10, round(rotacionMs / 1000)))`, que es la velocidad que hoy da la web;
    - si no, 40.
- **`estado_hueco`:**
  - `libre`: sin campaña, o sin piezas ni código;
  - `parada`: hueco apagado, o sin piezas vigentes ni código;
  - `pronto`: alguna pieza vigente acaba en `DIAS_AVISO_FIN` días o menos;
  - `marcha`: en los demás casos.
- **`anuncios_publicos`:**
  - Por hueco publica:
    - la campaña sin `modificado`;
    - `piezas` = solo las vigentes, cada una con `id`, `tipo`, `url`, `poster`, `empresa`, `destino` (`''` si `sinEnlace`) y `apertura`.
  - Además, los campos para la web vieja:
    - `medios` = `[{tipo, url, poster}]` de las piezas vigentes;
    - `anunciante`, `destino` y `apertura` de la primera pieza vigente; si no hay ninguna, el `anunciante` del hueco;
    - `activo` = hueco encendido y (alguna pieza vigente o código);
    - `rotacionMs` = en carrusel, `vueltaS × 1000`; si no, `rotacionMs`;
    - `formato` = `formato_de()`.
- **`migrar_anuncios`:**
  - Si `aa_astro_anuncios_forma !== '2'`:
    1. `add_option('aa_astro_anuncios_v1', <tal cual>, '', false)`. No pisa una copia anterior.
    2. Convierte con `convertir_campana_vieja` cada hueco que no tenga `piezas`.
    3. `update_option('aa_astro_anuncios', …, false)`.
    4. Pone la forma a `'2'`.
  - Devuelve si convirtió algo.
- **`pantalla_publicidad`** pinta:
  - `<div class="wrap"><h1>Publicidad</h1>`;
  - el párrafo «Pincha un hueco del mapa para ver y cambiar sus imágenes. Cada imagen lleva su empresa, su enlace y sus fechas.»;
  - con `unfiltered_html`: `<p class="description"><strong>Código de red.</strong> Si este código pone cookies (AdSense y otras redes), antes de activarlo hace falta el aviso de cookies: díselo a quien mantiene la web.</p>`;
  - `<div id="almanzora-publicidad">Cargando la publicidad…</div>`.

  El `add_submenu_page` sigue igual; la carga del script llega en la tarea 4.

- [ ] **Step 4: Anotar lo que hay antes de desplegar (solo lectura)**

Run: `ssh galeon '/root/migracion-almanzora/wp.sh eval "echo count((array) get_option(\"aa_astro_anuncios\"));"'`
Expected: un número (el 15-dic, 13). Anótalo: la copia tiene que tener los mismos huecos.

- [ ] **Step 5: Desplegar en cms y ver las pruebas en verde**

Run:
- `wordpress/cms/desplegar.sh`
- `CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern='publicidad' scripts/probar-cms.mjs`

Expected:
- `desplegado <commit>+cambios`. El primer `wp.sh` hace el paso en `init`.
- Las 4 de publicidad en PASS.

- [ ] **Step 6: Comprobar que la web de ahora sigue pintando los huecos**

Run: `FRENTE=https://almerianoticias24h.es CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern='publicidad del gestor' scripts/probar-frente.mjs`
Expected: PASS (al menos 10 huecos llenos). Hay que esperar los 30 s de caché del portal.

- [ ] **Step 7: Batería de cms completa y commit**

Run: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`
Expected: todas en PASS.

```bash
git add wordpress/almanzora-astro/inc/publicidad.php scripts/probar-cms.mjs
git commit -m "feat(cms): la publicidad pasa a una ficha por imagen, con paso de las campañas y portal compatible"
```

### Task 2: Cifras por imagen y por empresa en el gestor

**Files:**
- Modify: `wordpress/almanzora-astro/inc/estadisticas.php`, `wordpress/almanzora-astro/inc/estadisticas-panel.php`
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes (de la tarea 1): `piezas_vigentes()` y `nombre_de_pieza()`, y la forma de la campaña.
- Produces:
  - **`VERSION_BD = '4'`.**
  - **Tabla `anuncios_piezas`:**
    `fecha date, hueco varchar(40), pieza varchar(20), empresa varchar(120), imagen varchar(255), impresiones int unsigned, clics int unsigned`,
    con `PRIMARY KEY (fecha,hueco,pieza)` y `KEY hueco_pieza (hueco,pieza)`.
  - **Clave de `anuncios`:** `(fecha, hueco, anunciante)`.
  - **Entrada de un suceso `anuncios`:** `{slot, pieza?, impresiones, clics, vistasEmpresa?}`.
  - **`cifras_de_hueco(string $hueco, string $hoy): array`**: de pieza a `['mes' => ['impresiones' => int, 'clics' => int], 'total' => [...]]`. «mes» cuenta desde el día 1 del mes de `$hoy`.

- [ ] **Step 1: Escribir las pruebas**

```js
test('estadísticas: cada imagen y cada empresa suman lo suyo', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\{guardar_lote, cifras_de_hueco};
    global $wpdb; $wpdb->query('START TRANSACTION'); $dia = gmmktime(10, 0, 0, 6, 15, 2030);
    $p = fn ($id, $empresa, $fichero) => ['id' => $id, 'tipo' => 'image', 'url' => "https://cms.actualidadalmanzora.es/$fichero", 'empresa' => $empresa,
      'destino' => 'https://e.example/', 'sinEnlace' => false, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $c = fn ($x) => $x + ['anunciante' => '', 'formato' => null, 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 1, 'piezas' => []];
    update_option('aa_astro_anuncios', ['centro-5' => $c(['formato' => 'pequeno', 'piezas' => [$p('paaaaaa', 'Uno', 'uno.jpg'), $p('pbbbbbb', 'Dos', 'dos.jpg'), $p('pcccccc', 'Uno', 'uno-b.jpg')]]),
      'der-1' => $c(['anunciante' => 'Red', 'html' => '<ins></ins>'])]);
    guardar_lote([['t' => 'anuncios', 'a' => [
      ['slot' => 'centro-5', 'pieza' => 'paaaaaa', 'impresiones' => 1, 'clics' => 1, 'vistasEmpresa' => 1],
      ['slot' => 'centro-5', 'pieza' => 'pcccccc', 'impresiones' => 1, 'clics' => 0, 'vistasEmpresa' => 0],
      ['slot' => 'centro-5', 'pieza' => 'pbbbbbb', 'impresiones' => 1, 'clics' => 2, 'vistasEmpresa' => 1],
      ['slot' => 'centro-5', 'pieza' => 'pzzzzzz', 'impresiones' => 5, 'clics' => 5, 'vistasEmpresa' => 1],
      ['slot' => 'der-1', 'impresiones' => 3, 'clics' => 1],
    ]]], $dia);
    $t = $wpdb->prefix . 'almanzora_';
    $piezas = $wpdb->get_results("select pieza, empresa, imagen, impresiones, clics from {$t}anuncios_piezas where fecha = '2030-06-15' order by pieza", ARRAY_N);
    $empresas = $wpdb->get_results("select hueco, anunciante, impresiones, clics from {$t}anuncios where fecha = '2030-06-15' order by hueco, anunciante", ARRAY_N);
    $cifras = cifras_de_hueco('centro-5', '2030-06-15'); $wpdb->query('ROLLBACK');
    echo wp_json_encode([$piezas, $empresas, $cifras['paaaaaa']]);`);
  assert.deepEqual(JSON.parse(salida), [
    [['paaaaaa', 'Uno', 'uno.jpg', '1', '1'], ['pbbbbbb', 'Dos', 'dos.jpg', '1', '2'], ['pcccccc', 'Uno', 'uno-b.jpg', '1', '0']],
    [['centro-5', 'Dos', '1', '2'], ['centro-5', 'Uno', '1', '1'], ['der-1', 'Red', '3', '1']],
    { mes: { impresiones: 1, clics: 1 }, total: { impresiones: 1, clics: 1 } },
  ]);
});

test('estadísticas: el panel lista cada empresa de cada hueco', { skip: !SSH }, () => {
  // Mismo montaje que la anterior (centro-5 con Uno y Dos, un lote con una vista de empresa para cada una).
  // Se lee informe_estadisticas(7, '2030-06-15') antes del ROLLBACK.
  // assert: las filas de $i['huecos'] con hueco centro-5, como [hueco, anunciante, (int) impresiones],
  // son [['centro-5', 'Dos', 1], ['centro-5', 'Uno', 1]].
});

test('estadísticas: la tabla de empresas admite varias por hueco', { skip: !SSH }, () => {
  const salida = wpcli('eval', `global $wpdb; $t = $wpdb->prefix . 'almanzora_';
    echo wp_json_encode([$wpdb->get_col("show keys from {$t}anuncios where Key_name = 'PRIMARY'", 4),
      (bool) $wpdb->get_var("show tables like '{$t}anuncios_piezas'"), get_option('almanzora_bd')]);`);
  assert.deepEqual(JSON.parse(salida), [['fecha', 'hueco', 'anunciante'], true, '4']);
});
```

Las pruebas que ya había («informe y CSV de estadísticas» y «el anunciante sale de la campaña, no del lector») no se tocan. Usan campañas en forma vieja, sin `piezas`, y tienen que seguir pasando: una entrada sin `pieza` cuenta con el `anunciante` del hueco.

- [ ] **Step 2: Verlas fallar**

Run: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern='estadísticas' scripts/probar-cms.mjs`
Expected:
- FAIL en las tres nuevas: falta la tabla `anuncios_piezas`, falta `cifras_de_hueco` y la clave tiene dos columnas;
- las demás de estadísticas, en PASS.

- [ ] **Step 3: Implementar en `estadisticas.php` y `estadisticas-panel.php`**

- **`crear_tablas()`:**
  - añade `anuncios_piezas` y declara la clave nueva de `anuncios`;
  - después de `dbDelta`, `poner_clave_anuncios(): void` mira la clave primaria con `SHOW KEYS`. Si es `(fecha,hueco)`, ejecuta `ALTER TABLE … DROP PRIMARY KEY, ADD PRIMARY KEY (fecha, hueco, anunciante)`.
- **`guardar_anuncios_vistos()`:**
  - **Con `pieza`:**
    - la pieza tiene que estar en `piezas` de la campaña del hueco; si no, se descarta;
    - suma `impresiones` y `clics` en `anuncios_piezas`, con `empresa` y `imagen = nombre_de_pieza()` copiadas al contar;
    - suma `vistasEmpresa` (0–20) como impresiones y `clics` en `anuncios`, con `anunciante` = empresa de la ficha.
  - **Sin `pieza`:** suma en `anuncios` como hoy. El anunciante es la empresa de la primera pieza vigente o, si no hay ninguna, el `anunciante` del hueco.
- **`limpiar_estadisticas()`:** borra también `anuncios_piezas` pasados los `DIAS_ANUNCIOS`.
- **`informe_estadisticas()`:** `'huecos'` agrupa por `hueco, anunciante`, ordenado por hueco y anunciante, sin el `SUBSTRING_INDEX`.
- **La tabla «Publicidad por hueco»:** pinta una fila por empresa.
- **`csv_publicidad()`:** no cambia.

- [ ] **Step 4: Contar filas, desplegar y volver a contar (solo lectura antes y después)**

Run: `ssh galeon '/root/migracion-almanzora/wp.sh eval "global \$wpdb; echo \$wpdb->get_var(\"select count(*) from {\$wpdb->prefix}almanzora_anuncios\");"'`. Después, `wordpress/cms/desplegar.sh` y la misma cuenta otra vez.
Expected:
- el despliegue acaba en `desplegado …` (`configurar.php` llama a `crear_tablas()`);
- la segunda cuenta es mayor o igual que la primera: siguen entrando impresiones, pero ninguna fila se pierde.

- [ ] **Step 5: Pruebas en verde, batería completa y commit**

Run: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`
Expected: todas en PASS.

```bash
git add wordpress/almanzora-astro/inc/estadisticas.php wordpress/almanzora-astro/inc/estadisticas-panel.php scripts/probar-cms.mjs
git commit -m "feat(cms): la publicidad cuenta por imagen y por empresa, sin perder lo contado"
```

### Task 3: API de la pantalla de publicidad

**Files:**
- Create: `wordpress/almanzora-astro/inc/publicidad-api.php`
- Modify: `wordpress/almanzora-astro/almanzora-astro.php` (lo incluye después de `publicidad.php`)
- Test: `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: `validar_hueco()`, `estado_hueco()` y `movimiento_de()` (de la tarea 1), y `cifras_de_hueco()` (de la tarea 2).
- Produces:
  - **`GET almanzora/v1/publicidad`** devuelve `{hoy: 'Y-m-d', puedeHtml: bool, huecos: HuecoPantalla[22]}`.
  - **`PUT almanzora/v1/publicidad/(?P<hueco>[a-z]+-\d)`** recibe el cuerpo `{campana: Campaña|null, modificado: int}` y responde:
    - 200 con `HuecoPantalla`;
    - 400 `almanzora_publicidad_invalida`, con `data.errores: Error[]` y el mensaje «Revisa los avisos de las imágenes antes de guardar.»;
    - 409 `almanzora_publicidad_conflicto`, con el mensaje «Otra persona ha guardado este hueco mientras lo tenías abierto. Recárgalo para ver sus cambios antes de guardar los tuyos.»;
    - 404 `almanzora_publicidad_hueco`, con el mensaje «Ese hueco de publicidad no existe.»
    - `campana: null` deja el hueco libre.
  - **`HuecoPantalla`** = `{id, nombre, grupo: 'izq'|'der'|'centro', formato, movimiento, estado, campana: Campaña|null, cifras: {[pieza]: {mes, total}}}`, montado por `hueco_para_pantalla(string $hueco, ?array $campana, string $hoy): array`.
  - **Permisos:** `permission_callback` = `current_user_can('manage_options')`.
  - **`modificado`:** guardar pone `(int) round(microtime(true) * 1000)`. Si el `modificado` recibido no coincide con el guardado (0 para un hueco libre), la respuesta es 409.

- [ ] **Step 1: Escribir las pruebas**

```js
test('publicidad: la API da los 22 huecos con su estado y sus cifras', { skip: !SSH }, () => {
  // START TRANSACTION, COMO_ADMIN y la opción con centro-5 en carrusel con dos piezas (montaje de la tarea 2).
  // GET /almanzora/v1/publicidad con rest_do_request.
  // Después, con un usuario editor, el mismo GET. ROLLBACK.
  // assert: [status, count(huecos), centro-5.movimiento, centro-5.estado, array_keys(centro-5.cifras), izq-7.estado, status del editor]
  //   === [200, 22, 'carrusel', 'marcha', ['paaaaaa', 'pbbbbbb'], 'libre', 403]
});

test('publicidad: guardar un hueco valida, conserva los ids y no pisa a otro', { skip: !SSH }, () => {
  // START TRANSACTION, COMO_ADMIN y centro-5 con modificado = 111 y piezas [paaaaaa, pbbbbbb].
  // Cada PUT lleva cuerpo JSON (set_header content-type y set_body).
  //  1. [pbbbbbb, paaaaaa] con modificado 111 → 200; ids en ese orden; campana.modificado > 111.
  //  2. Lo mismo otra vez con modificado 111 → 409.
  //  3. Con el modificado nuevo, una pieza 'pzzzzzz' sin destino y sin sinEnlace → 400;
  //     data.errores[0] = {pieza: 'pzzzzzz', campo: 'destino'}.
  //  4. Con add_filter('map_meta_cap') dando do_not_allow a unfiltered_html, guardar der-1 con html '<i>nuevo</i>'
  //     sobre '<i>guardado</i>' → 200 y html '<i>guardado</i>'.
  //  5. PUT a centro-9 → 404.  6. Con un usuario editor → 403.  ROLLBACK.
  // assert: [200, ['pbbbbbb','paaaaaa'], true, 409, 400, 'pzzzzzz', 'destino', 200, '<i>guardado</i>', 404, 403]
});
```

- [ ] **Step 2: Verlas fallar**

Run: `CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern='la API da|guardar un hueco' scripts/probar-cms.mjs`
Expected: FAIL con estado 404 (`rest_no_route`).

- [ ] **Step 3: Implementar `inc/publicidad-api.php` e incluirlo**

El guardado llama a `validar_hueco(…, $estricto = true)`. Con errores, responde 400 y no guarda nada. Sin errores:
- con campaña, escribe el hueco con un `modificado` nuevo;
- sin campaña, borra el hueco;
- `update_option('aa_astro_anuncios', …, false)`.

- [ ] **Step 4: Desplegar, pruebas en verde, batería completa y commit**

Run:
- `wordpress/cms/desplegar.sh`
- `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`

Expected: `desplegado …` y todas en PASS.

```bash
git add wordpress/almanzora-astro/inc/publicidad-api.php wordpress/almanzora-astro/almanzora-astro.php scripts/probar-cms.mjs
git commit -m "feat(cms): API de la pantalla de publicidad, hueco a hueco y sin pisar cambios ajenos"
```

### Task 4: Compilación y mapa de huecos

**Files:**
- Create:
  - `wordpress/publicidad-panel/index.jsx`: monta `<App>` en `#almanzora-publicidad` y pide los datos con `wp.apiFetch`.
  - `wordpress/publicidad-panel/App.jsx`
  - `wordpress/publicidad-panel/Mapa.jsx`
  - `wordpress/publicidad-panel/logica.js`
  - `wordpress/publicidad-panel/estilos.css`
  - `scripts/compilar-publicidad.mjs`
  - `scripts/probar-publicidad-panel.mjs`
- Modify:
  - `package.json`: devDependency `"esbuild": "0.28.2"`; scripts `"build:publicidad": "node scripts/compilar-publicidad.mjs"` y `"test:unidades": "node --test scripts/probar-publicidad-panel.mjs scripts/probar-anuncios-vistos.mjs scripts/probar-anuncios-web.mjs"` (las dos últimas llegan en las tareas 7 y 8; hasta entonces el script lista solo las que existan).
  - `.gitignore`: `wordpress/almanzora-astro/build/`.
  - `tsconfig.json`: añade `"wordpress"` a `exclude`.
  - `wordpress/cms/desplegar.sh`: corre `npm run build:publicidad` antes del `tar` y falla si falla.
  - `wordpress/almanzora-astro/inc/publicidad.php`: carga el script.
- Delete: `wordpress/almanzora-astro/medios.js`, el selector de la pantalla vieja, que solo cargaba Publicidad.
- Test: `scripts/probar-publicidad-panel.mjs`, `scripts/probar-cms.mjs`

**Interfaces:**
- Consumes: `GET almanzora/v1/publicidad` (de la tarea 3).
- Produces:
  - **`scripts/compilar-publicidad.mjs`** compila `index.jsx` en `wordpress/almanzora-astro/build/publicidad.js` y `publicidad.css`:
    - `bundle`, formato `iife` y `target: 'es2020'`;
    - `jsxFactory: 'wp.element.createElement'` y `jsxFragment: 'wp.element.Fragment'`;
    - minificado.
  - **`registrar_pantalla_publicidad(): void`**, llamada en el `load-` de la página:
    - `wp_enqueue_media()`;
    - el script `almanzora-publicidad`, con dependencias `['wp-element','wp-components','wp-api-fetch']` y versión `filemtime`;
    - el estilo `almanzora-publicidad`, que depende de `wp-components`.
    - Si falta el fichero compilado, enseña el aviso de escritorio «Falta compilar la pantalla de publicidad (npm run build:publicidad).»
  - **`App({datosIniciales?})`:**
    - si recibe `datosIniciales`, no pide nada; así se puede pintar en las pruebas;
    - guarda el hueco elegido en `useState`.
  - **`Mapa({huecos, elegido, alElegir})`.**
  - **En `logica.js`:**
    - `TEXTOS_ESTADO = {marcha: 'En marcha', pronto: 'Acaba en 7 días o menos', parada: 'Parada o caducada', libre: 'Libre'}`;
    - `resumenEmpresas(campana): string` devuelve `''`, el nombre de la única empresa, `'N empresas'` o, si solo hay código de red, `campana.anunciante || 'Código de red'`;
    - `disposicion(huecos): {izq, centro, der}`, ordenados por número.

- [ ] **Step 1: Escribir las pruebas**

`scripts/probar-publicidad-panel.mjs` tiene dos partes:
- **Unidades de `logica.js`:**
  - `resumenEmpresas` con 0 piezas → `''`, con 3 piezas de la misma empresa → `'Uno'` y con dos empresas → `'2 empresas'`;
  - solo con código de red y `anunciante: 'Red'` → `'Red'`;
  - `disposicion` de los 22 → `[7, 8, 7]`.
- **Pintado del mapa:**
  - compila `App.jsx` con esbuild en memoria (`write: false`, formato `esm`);
  - pone `globalThis.wp = {element: React, components: <sustitutos que pintan etiquetas HTML>, apiFetch: () => { throw new Error('no se pide en la prueba'); }}`;
  - pinta con `renderToStaticMarkup(App({datosIniciales}))`, con datos de 22 huecos donde `centro-5` tiene 3 empresas;
  - assert: el HTML contiene 22 `data-hueco=`, «Centro 5», «3 empresas» y las 4 leyendas de `TEXTOS_ESTADO`.

En `probar-cms.mjs`, la prueba «publicidad: la pantalla carga su script compilado»:
- como administrador, `registrar_pantalla_publicidad()` y después `wp_scripts()->registered['almanzora-publicidad']`;
- assert: `src` acaba en `/build/publicidad.js`, `ver` = `(string) filemtime(…)`, las dependencias contienen las tres de arriba y el fichero existe.

- [ ] **Step 2: Verlas fallar**

Run: `node --test scripts/probar-publicidad-panel.mjs`. Después, la de cms con `--test-name-pattern='carga su script'`.
Expected:
- FAIL por «Cannot find module …/logica.js»;
- la de cms, FAIL por «Call to undefined function».

- [ ] **Step 3: Implementar la compilación, la carga y el mapa**

El mapa sigue el boceto A (`.superpowers/brainstorm/*/content/publicidad-pantalla.html`):
- tres columnas, con el centro arriba en ancho y debajo los 7 pequeños;
- cada hueco es un `<button data-hueco="…">` con su nombre, `resumenEmpresas()` y su color;
- la leyenda va arriba;
- al pinchar se elige el hueco, y debajo sale el título «Editor del hueco · <nombre>» (el editor llega en la tarea 5).

Colores:
- marcha `#d9f2e0`;
- pronto `#fdeccc`;
- parada `#f8d7d7`;
- libre, gris con borde discontinuo.

- [ ] **Step 4: Ver las pruebas en verde**

Run:
- `cd ~/Documentos/oveja-bohemia && gh run list --branch main --status in_progress --json databaseId --jq length`. Tiene que dar 0.
- Después, `npm install` (solo apunta `esbuild` en `package-lock.json`).
- `npm run test:unidades`
- `wordpress/cms/desplegar.sh`
- La de cms.

Expected: PASS. El despliegue compila y acaba en `desplegado …`.

- [ ] **Step 5: Que Astro siga compilando, batería de cms y commit**

Run:
- `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress`
- `npx tsc --noEmit`
- `npx astro check`
- `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`

Expected: todo en verde; 0 errores en las comprobaciones de tipos.

```bash
git rm wordpress/almanzora-astro/medios.js
git add wordpress/publicidad-panel scripts/compilar-publicidad.mjs scripts/probar-publicidad-panel.mjs package.json package-lock.json .gitignore tsconfig.json wordpress/cms/desplegar.sh wordpress/almanzora-astro/inc/publicidad.php scripts/probar-cms.mjs
git commit -m "feat(cms): pantalla nueva de publicidad con el mapa de los 22 huecos"
```

### Task 5: Editor del hueco

**Files:**
- Create: `wordpress/publicidad-panel/EditorHueco.jsx`, `FichaPieza.jsx`, `AnadirPiezas.jsx`
- Modify: `wordpress/publicidad-panel/App.jsx`, `logica.js`, `estilos.css`
- Test: `scripts/probar-publicidad-panel.mjs`

**Interfaces:**
- Consumes:
  - `PUT almanzora/v1/publicidad/<hueco>` y sus errores (de la tarea 3);
  - `HuecoPantalla`.
- Produces, en `logica.js`:
  - `validarPieza(pieza): {campo, mensaje}[]`, con las mismas reglas, el mismo orden y los mismos mensajes que `validar_hueco` (tarea 1);
  - `proporcionEncaja(ancho, alto, grupo, formato): boolean`:
    - la proporción del hueco es 300/600 en los laterales, 970/330 en el centro ancho y 300/250 en el centro pequeño;
    - encaja si `|(ancho/alto) / proporción − 1| ≤ 0.15`;
  - `diasHasta(fecha, hoy): number|null`;
  - `moverPieza(piezas, desde, hasta): Pieza[]` devuelve una copia;
  - `tipoDeMedio(url): 'youtube'|'video'|'image'`, con la misma regla que `tipo_de_medio()`;
  - `piezaNueva({tipo, url}): Pieza`:
    - `id` = `'p' +` 10 caracteres hexadecimales de `crypto.getRandomValues`;
    - `empresa: ''`, `destino: ''`, `sinEnlace: false`, `apertura: 'auto'`, `inicio: ''`, `fin: ''` y `activa: true`;
  - `hayCambios(a, b): boolean`, comparando por JSON.

- [ ] **Step 1: Escribir las pruebas**

Unidades:
- **`validarPieza`:**
  - una pieza sin empresa y con `destino: 'javascript:x'` → campos `['empresa','destino']`;
  - YouTube sin destino → `[]`;
  - `sinEnlace` → `[]`.
- **`proporcionEncaja`:**
  - `(300, 250, 'centro', 'pequeno')` → true;
  - `(728, 90, 'centro', 'pequeno')` → false;
  - `(1160, 400, 'centro', 'ancho')` → true (2,90 frente a 2,94);
  - `(300, 600, 'izq', null)` → true.
- **`diasHasta`:** `('2026-12-20', '2026-12-15')` → 5 y `('', …)` → null.
- **`moverPieza`:** `([a,b,c], 2, 0)` → `[c,a,b]`, sin tocar la lista original.
- **`tipoDeMedio`:** `'https://youtu.be/x'` → youtube y `'https://e.es/v.mp4'` → video.
- **`piezaNueva`:** su `id` cumple `/^p[a-f0-9]{10}$/`.

Pintado: `App` con `datosIniciales`, con `centro-5` elegido y 3 piezas (la segunda sin enlace y de 728×90 ya medida) contiene:
- «Falta el enlace. Pon la dirección de la empresa o marca «Sin enlace».»;
- tres campos «Empresa»;
- «Este mes: »;
- el botón «Guardar»;
- «Añadir imágenes».

- [ ] **Step 2: Verlas fallar**

Run: `node --test scripts/probar-publicidad-panel.mjs`
Expected: FAIL. `validarPieza` y las demás no están exportadas, y el HTML no contiene «Falta el enlace…».

- [ ] **Step 3: Implementar el editor**

Sigue el boceto A.
- **Arriba:**
  - «Formato» (solo en el centro);
  - según el movimiento, «Segundos entre imágenes» (2–30) o «Segundos por vuelta del carrusel» (10–120);
  - «Hueco activo».
- **Fichas, una por pieza:**
  - asa de arrastrar y botones «Subir» y «Bajar»;
  - miniatura (imagen, o el icono de vídeo o de YouTube);
  - las medidas leídas con `new Image()`;
  - campos: Empresa, Enlace, «Sin enlace» (casilla; oculta en YouTube), «Abrir en» (Automático / Esta pestaña / Pestaña nueva), Desde, Hasta (`type="date"`), «Activa» y «Quitar»;
  - cifras: «Este mes: N vistas · N clics · Desde que se puso: N · N».
- **Avisos en la ficha:**
  - los de `validarPieza`;
  - cuando `proporcionEncaja` da false: «La imagen mide A×B y el hueco es C×D: se verá con bandas.»;
  - con `diasHasta` entre 0 y 7: «Acaba en N días.»
- **Añadir:**
  - **«Elegir de la biblioteca»** abre `wp.media({multiple: 'add', library: {type: ['image','video']}})`.
  - **Arrastrar ficheros a la zona** los sube uno a uno con `wp.apiFetch({path: '/wp/v2/media', method: 'POST', body: FormData})`. Si el gestor rechaza uno (por ejemplo, por el GPS), se enseña su `message` y no se añade.
  - **«Pegar enlace de YouTube o vídeo»**, con su botón «Añadir».
- **Código de red:** plegado y solo si `puedeHtml`, con el campo «Nombre para las estadísticas» (`anunciante`).
- **Guardar:**
  - hace PUT con `modificado`;
  - con 400, reparte `errores` por ficha;
  - con 409, enseña el `Notice` con el mensaje del servidor y el botón «Recargar este hueco»;
  - con 200, sustituye el hueco en el mapa.
- **Cambios sin guardar:** con `hayCambios`, avisa con `window.confirm('Hay cambios sin guardar en <hueco>. ¿Quieres descartarlos?')` antes de cambiar de hueco, y con `beforeunload` al salir.

- [ ] **Step 4: Pruebas en verde, desplegar y batería de cms**

Run:
- comprobación de la CI (tiene que dar 0);
- `npm run test:unidades`
- `wordpress/cms/desplegar.sh`
- `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`

Expected: todo en PASS.

- [ ] **Step 5: Commit**

```bash
git add wordpress/publicidad-panel scripts/probar-publicidad-panel.mjs
git commit -m "feat(cms): editor del hueco con una ficha por imagen, avisos y guardado sin pisar cambios"
```

### Task 6: Vista previa del hueco

**Files:**
- Create: `wordpress/publicidad-panel/VistaPrevia.jsx`
- Modify: `EditorHueco.jsx`, `logica.js`, `estilos.css`
- Test: `scripts/probar-publicidad-panel.mjs`

**Interfaces:**
- Consumes: el estado del editor (de la tarea 5), aunque no esté guardado.
- Produces:
  - **`medidasHueco(grupo, formato): {ancho, alto}`**: 300×600, 970×330 o 300×250.
  - **`piezasQueSeVen(campana, hoy): Pieza[]`**: hueco activo, pieza activa y dentro de sus fechas.

- [ ] **Step 1: Escribir las pruebas**

Unidades:
- `medidasHueco('centro','ancho')` → `{ancho: 970, alto: 330}`;
- `piezasQueSeVen` quita una pieza apagada y otra con `fin` anterior a hoy, y con el hueco apagado devuelve `[]`.

Pintado: `<VistaPrevia>` de un hueco de carrusel con 3 piezas y `vueltaS: 30` contiene:
- `animation-duration:30s`;
- 3 imágenes.

En fundido, con 2 piezas, contiene `data-fundido="6000"`. Sin piezas que se vean, contiene «Ahora mismo este hueco no enseña nada.»

- [ ] **Step 2: Verlas fallar**

Run: `node --test scripts/probar-publicidad-panel.mjs`
Expected: FAIL. `medidasHueco` no está exportada.

- [ ] **Step 3: Implementar la vista previa**

- **Botón:** «Vista previa» abre un `Modal` con el hueco a su medida, a escala para que quepa.
- **Fundido:** alterna con `opacity` cada `rotacionMs`.
- **Carrusel:** una tira con las piezas, que se mueve con una animación CSS de `vueltaS` segundos; con una sola pieza, quieta.
- **Pie del modal:** «Aproximación: en la web puede variar el recorte según la pantalla.»

- [ ] **Step 4: Pruebas en verde, desplegar y commit**

Run: comprobación de la CI, `npm run test:unidades` y `wordpress/cms/desplegar.sh`.
Expected: PASS y `desplegado …`.

```bash
git add wordpress/publicidad-panel scripts/probar-publicidad-panel.mjs
git commit -m "feat(cms): vista previa del hueco con fundido o carrusel"
```

### Task 7: La web usa el enlace y la empresa de cada imagen

**Files:**
- Modify:
  - `src/data/ads.ts`: `AdMedia` gana `id?`, `href?`, `destino?` y `advertiser?`; `AdSlot` gana `marquesinaS?`.
  - `src/lib/wordpress/portal.ts`
  - `src/components/AdCreative.tsx`
  - `src/components/AdCentral.tsx`
- Create: `scripts/probar-anuncios-web.mjs`
- Test: `scripts/probar-wordpress.mjs`, `scripts/probar-anuncios-web.mjs`

**Interfaces:**
- Consumes: el portal de la tarea 1 (`piezas`, `vueltaS` y los campos viejos).
- Produces:
  - **`anunciosWP()`:**
    - si el hueco trae `piezas`, cada una pasa a `AdMedia` con `id`, `href` = `urlHttp(destino)` (o nada), `destino` (la apertura) y `advertiser` = empresa;
    - `slot.href` queda sin definir, `slot.advertiser` es la empresa de la primera pieza y `slot.marquesinaS` = `vueltaS`;
    - si no trae `piezas`, se traduce como hoy.
  - **`AdCreative`:**
    - cada pieza va en su propio `<a>` cuando tiene `piece.href ?? slot.href`, con las reglas de hoy (`seAbreAqui`, `rel`, «Publicidad: <empresa>»);
    - lleva `data-ad-pieza={piece.id}`;
    - las piezas que no se ven llevan `inert` y `pointer-events-none`.
  - **`AdCentral`:** la marquesina dura `marquesinaSegundos(slot.marquesinaS ?? round(rotationMs/1000))`.

- [ ] **Step 1: Escribir las pruebas**

En `probar-wordpress.mjs`, el portal simulado gana `'centro-5'` en la forma nueva:
- `formato: 'pequeno'` y `vueltaS: 30`;
- dos piezas: `paaaaaa`, empresa «Uno», destino `https://uno.example/`; y `pbbbbbb`, empresa «Dos», destino `''`;
- y sus campos viejos.

Después de leer `/api/ads.json`:

```js
const c5 = por['centro-5'];
assert.equal(c5.href, undefined);
assert.deepEqual(c5.media.map(m => [m.id, m.href, m.advertiser]), [['paaaaaa', 'https://uno.example/', 'Uno'], ['pbbbbbb', undefined, 'Dos']]);
assert.equal(c5.marquesinaS, 30);
assert.equal(por['izq-1'].href, 'https://cliente.example/'); // la forma vieja sigue igual
```

`scripts/probar-anuncios-web.mjs`:
- compila `src/components/AdCreative.tsx` con esbuild en memoria (`bundle`, `react` y `react-dom` fuera);
- pinta con `renderToStaticMarkup` un hueco de fundido con esas dos piezas;
- assert:
  - hay un solo `href="https://uno.example/"`;
  - ningún `href` en la pieza de «Dos»;
  - `data-ad-pieza="paaaaaa"` y `data-ad-pieza="pbbbbbb"`;
  - la segunda pieza lleva `inert`.

- [ ] **Step 2: Verlas fallar**

Run: comprobación de la CI, `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress` y `node --test scripts/probar-anuncios-web.mjs`
Expected:
- FAIL en `c5.href`: hoy vale `''` o el de la primera pieza, según la forma;
- FAIL en `media[].id`;
- FAIL en los `data-ad-pieza`.

- [ ] **Step 3: Implementar en `ads.ts`, `portal.ts`, `AdCreative.tsx` y `AdCentral.tsx`**

- [ ] **Step 4: Pruebas en verde y comprobaciones de tipos**

Run:
- `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress`
- `npm run test:unidades`
- `npx tsc --noEmit`
- `npx astro check`

Expected: todo en PASS; 0 errores, 0 avisos y 0 sugerencias.

- [ ] **Step 5: Commit**

```bash
git add src/data/ads.ts src/lib/wordpress/portal.ts src/components/AdCreative.tsx src/components/AdCentral.tsx scripts/probar-wordpress.mjs scripts/probar-anuncios-web.mjs
git commit -m "feat(frente): cada imagen de publicidad lleva su enlace y su empresa"
```

### Task 8: Contador de vistas y clics por imagen y por empresa

**Files:**
- Create:
  - `src/lib/anunciosVistos.ts`: puro, sin `import`.
  - `src/lib/contadorAnuncios.ts`: el contador único del navegador.
  - `scripts/probar-anuncios-vistos.mjs`
- Modify:
  - `src/components/AdCreative.tsx`: anota vistas y clics.
  - `src/components/Analitica.astro`: quita `vigilarAnuncios`, su observador, el `setTimeout(vigilarAnuncios, 2500)` y el oyente de clics de anuncios; envía lo del contador.
  - `src/lib/stats/preparar.ts`
  - `src/lib/wordpress/estadisticas.ts`: el tipo de la entrada.
- Test: `scripts/probar-anuncios-vistos.mjs`, `scripts/probar-wordpress.mjs`

**Interfaces:**
- Consumes: `data-ad-pieza` y los `AdMedia` con `id` y `advertiser` (de la tarea 7); los lotes con `pieza` y `vistasEmpresa` (de la tarea 2).
- Produces:
  ```ts
  export interface VistaAnuncio { slot: string; pieza?: string; empresa?: string }
  export interface EntradaAnuncio { slot: string; pieza?: string; impresiones: number; clics: number; vistasEmpresa?: number }
  export function crearContador(trozo?: number /* 30 */): {
    vista(v: VistaAnuncio): void;  // una vez por slot|pieza y página vista; la primera de cada slot|empresa lleva vistasEmpresa 1
    clic(v: VistaAnuncio): void;   // clics += 1
    tomar(): EntradaAnuncio[][];   // lo pendiente en trozos de como mucho `trozo`, y lo deja vacío
    reiniciar(): void;             // página nueva: olvida lo visto y lo pendiente
  }
  ```
  - **Entradas sin `pieza`:** salen como `{slot, impresiones, clics}`, sin `vistasEmpresa`, para Postgres y para la web de antes.
  - **`contadorAnuncios.ts`:** exporta `contador = crearContador()` y lo cuelga en `window.almanzoraAnuncios`.
  - **`Analitica.astro`, cada vez que envía lo de la página:** `(window.almanzoraAnuncios?.tomar() ?? []).forEach(a => enviar({t: 'anuncios', s, r, a}))`.
  - **`Analitica.astro`, en `marcarVista`:** `window.almanzoraAnuncios?.reiniciar()`.
  - **Cuándo anota `AdCreative` una vista:**
    - **Fundido:** cuando el hueco está a la vista al menos a la mitad (`IntersectionObserver`, `threshold: 0.5`) y la pieza es la activa. Al cambiar de pieza con el hueco a la vista, anota la nueva.
    - **Marquesina:** cada pieza es su propio `AdCreative` con una sola pieza, así que se anota al verse a la mitad. Las copias tienen el mismo id y no suman.
    - **Código de red:** `{slot}` cuando se ve a la mitad.
    - **Clics:** `onClick` en el enlace de la pieza llama a `clic({slot, pieza, empresa})`; en código de red, `onClickCapture` del contenedor llama a `clic({slot})`.
  - **`preparar.ts`:**
    - acepta `pieza` si cumple `/^[a-z0-9]{6,20}$/`; con un id que no lo cumple, la entrada se descarta;
    - no repite el mismo `slot|pieza`;
    - `vistasEmpresa` solo pasa si hay `pieza`;
    - como mucho 40 entradas.

- [ ] **Step 1: Escribir las pruebas**

`scripts/probar-anuncios-vistos.mjs`, que importa `../src/lib/anunciosVistos.ts`:
- **dos vistas de `centro-5|paaaaaa`:** `tomar()` → `[[{slot:'centro-5', pieza:'paaaaaa', impresiones:1, clics:0, vistasEmpresa:1}]]`;
- **A(Uno), C(Uno) y B(Dos):** las `vistasEmpresa` son A 1, C 0 y B 1;
- **sin pieza:** `{slot:'der-1'}` → `{slot:'der-1', impresiones:1, clics:0}`, sin la clave `vistasEmpresa`;
- **clic** sobre A ya visto → `clics: 1` e `impresiones: 0` en el siguiente `tomar()`;
- **página vista:**
  - después de `tomar()`, otra vista de A no cuenta;
  - después de `reiniciar()`, sí;
- **trozos:** 65 piezas distintas → `tomar()` da trozos de 30, 30 y 5.

En `probar-wordpress.mjs`, el envío de `t: 'anuncios'` gana:
- `{slot:'centro-5', pieza:'paaaaaa', impresiones:1, clics:0, vistasEmpresa:1}`;
- la misma repetida;
- `{slot:'centro-5', pieza:'NO VALE', impresiones:1}`.

```js
assert.deepEqual(sucesos[2].a, [{ slot: 'izq-1', impresiones: 1, clics: 0 },
  { slot: 'centro-5', pieza: 'paaaaaa', impresiones: 1, clics: 0, vistasEmpresa: 1 }]);
```

- [ ] **Step 2: Verlas fallar**

Run: comprobación de la CI, `node --test scripts/probar-anuncios-vistos.mjs` y `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress`
Expected:
- FAIL: no existe `anunciosVistos.ts`;
- FAIL: `preparar.ts` descarta la entrada con `pieza` (no repite `slot`) y no deja pasar ni `pieza` ni `vistasEmpresa`.

- [ ] **Step 3: Implementar el contador, su uso en `AdCreative`, el envío en `Analitica.astro` y la preparación**

- [ ] **Step 4: Pruebas en verde y comprobaciones**

Run:
- `npm run test:unidades`
- `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress` (el build pasa también por `comprobar-csp.mjs`)
- `npx tsc --noEmit`
- `npx astro check`

Expected: todo en PASS; 0 errores.

- [ ] **Step 5: Commit**

```bash
git add src/lib/anunciosVistos.ts src/lib/contadorAnuncios.ts src/components/AdCreative.tsx src/components/Analitica.astro src/lib/stats/preparar.ts src/lib/wordpress/estadisticas.ts scripts/probar-anuncios-vistos.mjs scripts/probar-wordpress.mjs package.json
git commit -m "feat(frente): vistas y clics por imagen y por empresa, contados una vez por página"
```

### Task 9: Documentación, subida y comprobación en la web publicada

**Files:**
- Modify:
  - `WORDPRESS.md`: el paso 3 de la línea 32 y la fila «Publicidad» de la tabla de pantallas pasan a describir el mapa, las fichas por imagen y las cifras por imagen.
  - `scripts/probar-frente.mjs`
- Test: `scripts/probar-frente.mjs`

**Interfaces:**
- Consumes: todo lo anterior desplegado en cms.

- [ ] **Step 1: Escribir la prueba de la web publicada**

```js
test('cada imagen de la publicidad lleva su ficha', async () => {
  const { slots } = JSON.parse((await pedir(FRENTE + '/api/ads.json')).cuerpo);
  const media = slots.filter(s => s.active !== false).flatMap(s => s.media);
  assert.ok(media.length >= 10);
  assert.ok(media.every(m => /^[a-z0-9]{6,20}$/.test(m.id ?? '')), 'alguna imagen sin id');
  assert.ok(media.some(m => m.href), 'ninguna imagen lleva su enlace');
});
```

- [ ] **Step 2: Verla fallar contra la web de ahora**

Run: `FRENTE=https://almerianoticias24h.es CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern='su ficha' scripts/probar-frente.mjs`
Expected: FAIL con «alguna imagen sin id». La web aún no está redesplegada.

- [ ] **Step 3: Actualizar `WORDPRESS.md`, pasar las baterías completas y hacer commit**

Run:
- `npm run test:unidades`
- `env -u DATABASE_URL -u WORDPRESS_URL npm run build && npm run test:wordpress`
- `npx tsc --noEmit`
- `npx astro check`
- `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`

Expected: todo en verde.

```bash
git add WORDPRESS.md scripts/probar-frente.mjs
git commit -m "docs: la publicidad nueva en WORDPRESS.md y su prueba en la web publicada"
```

- [ ] **Step 4: PARAR y pedir el OK a Jorge**

Antes de subir la rama `wordpress-sin-cabeza` a GitHub y de redesplegar almerianoticias24h.es, pide el OK a Jorge. La pregunta va en su propio párrafo y nombra las dos acciones.

- [ ] **Step 5: Con el OK, subir, redesplegar y comprobar**

Run:
- `git push origin wordpress-sin-cabeza`
- Con el túnel a Coolify, `python3 /tmp/claude-1000/s/472315456110/scratchpad/coolify_deploy.py` (POST `/deploy`).
- `FRENTE=https://almerianoticias24h.es CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test scripts/probar-frente.mjs`
- El registro de la aplicación de los últimos 10 minutos, buscando errores.

Si el guion del túnel ya no está en el borrador, rehazlo como en la fase 3: token desde `~/Documentos/servidores/vps-galeon/coolify.token`, sin imprimirlo nunca.

Expected:
- despliegue `finished` con el commit nuevo;
- todas las pruebas de la web en PASS, incluida «cada imagen de la publicidad lleva su ficha»;
- 0 líneas de error.

- [ ] **Step 6: Lo que mira Jorge a mano**

En cms, en Publicidad:
1. Se ve el mapa con los colores.
2. Al pinchar «Centro 5» salen sus fichas.
3. Arrastrando una imagen desde el ordenador, entra con su miniatura.
4. «Elegir de la biblioteca» deja elegir varias a la vez.
5. Al cambiar el orden y guardar, la web lo enseña en un minuto.
6. La vista previa se mueve.
7. Pon la empresa y el enlace reales de las imágenes de «Variado» y «Variado 3».

Para fusionar en main, espera a su palabra.
