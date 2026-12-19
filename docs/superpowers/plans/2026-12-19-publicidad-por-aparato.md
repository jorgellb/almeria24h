# Publicidad por aparato — plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:executing-plans (elegida: ejecución en línea, orden permanente de Jorge «hazlo todo sin preguntarme»). Los pasos llevan casillas (`- [ ]`).

**Objetivo:** en los huecos centrales, elegir por aparato cuántas imágenes pequeñas se ven a la vez, y dar a cada imagen de un hueco ancho una segunda imagen de 300×250 para el móvil. Todo se maneja desde Almanzora → Publicidad, con vista previa por aparato.

**Arquitectura:** el gestor guarda dos campos opcionales:
- `visibles`, en el hueco;
- `urlMovil`, en la pieza.

Los publica en `portal.anuncios`. La web los convierte en `AdSlot.visibles` y `AdMedia.urlMovil`. El cambio de aparato lo resuelven el CSS (consultas de medios, `cqi`) y `<picture>`, sin estado en JavaScript. La pantalla del gestor (React de WordPress) añade los controles y una vista previa con tres anchos.

**Tecnología:** PHP 8 (plugin `almanzora-astro`), React de WordPress compilado con esbuild (`wordpress/publicidad-panel/`), Astro 7 con islas de React (`src/components/AdCentral.tsx`, `AdCreative.tsx`), Tailwind con CSS global (`src/styles/global.css`).

**Diseño:** `docs/superpowers/specs/2026-12-19-publicidad-por-aparato-design.md`

## Condiciones generales

- Cortes de aparato en la web: móvil `max-width: 767px`; tableta `768px`–`1279px`; escritorio `min-width: 1280px`.
- `visibles` de fábrica `{ escritorio: 3, tableta: 3, movil: 1 }`. Rangos: escritorio 1–5, tableta 1–4, móvil 1–3. Lo que falte o no sea número toma el valor de fábrica; lo que se salga del rango se acota.
- Caja del hueco ancho en el móvil con imagen de móvil: proporción 6:5, `width: 100%`, `max-width: 360px`, centrada.
- Mensaje de error de la imagen de móvil, igual en gestor y pantalla: «La dirección de la imagen de móvil no es válida.»
- Aviso de piezas sin imagen de móvil: «En el móvil, N de M imágenes no tienen versión de móvil: saldrán con bandas.»
- `urlMovil` solo en piezas `tipo: 'image'`. Solo se publica en huecos de formato `ancho`, y con nombre neutro (`url_neutra`).
- No se escribe `aa_astro_anuncios` en producción. Las pruebas del gestor inyectan datos con el filtro `pre_option_aa_astro_anuncios`.
- Las pruebas de navegador en producción bloquean `**/api/stats/**` y `**/cloudflareinsights.com/**`.
- Antes de desplegar el plugin, ver quién edita: `ssh almanzora 'bash /root/migracion-almanzora/wp.sh eval-file -' < /tmp/claude-1000/s/010458654139/scratchpad/quien-edita.php`.
- Antes de una compilación pesada (build de Astro), `pgrep -af Runner.Worker` vacío.
- Los commits terminan con las dos líneas de atribución de la sesión.

## Qué revisar especialmente

1. **Hueco ancho mixto en el móvil.** Unas piezas tienen `urlMovil` y otras no, y van rotando: la caja no cambia de alto entre una pieza y otra. Prueba en la tarea 2: la clase de la caja depende del hueco, no de la pieza.
2. **Tira pequeña que se mueve en un aparato y no en otro.** Con 3 imágenes y `visibles` 3/3/1, la tira se queda quieta en escritorio y tableta y se mueve en el móvil. Prueba en la tarea 2: los atributos `data-quieta-*` se calculan por aparato.
3. **Huecos guardados antes de este cambio.** No tienen `visibles` ni `urlMovil`: el gestor, la web y la pantalla usan los valores de fábrica, y guardar no da errores. Pruebas en las tareas 1, 2 y 3.
4. **Un hueco ancho que pasa a pequeño.** Conserva `urlMovil` guardado, pero ni el portal ni la pantalla lo enseñan. Si vuelve a ancho, reaparece. Pruebas en las tareas 1 y 3.
5. **Movimiento reducido.** Con `prefers-reduced-motion`, la tira se desplaza a mano con los tamaños nuevos y sin la copia duplicada. Prueba en la tarea 2 (CSS).

---

### Tarea 1: el gestor guarda y publica `visibles` y `urlMovil`

**Ficheros:**
- Modificar: `wordpress/almanzora-astro/inc/publicidad.php` (`normalizar_pieza`, `validar_hueco`, `anuncios_publicos`; constantes nuevas)
- Pruebas: `scripts/probar-cms.mjs` (dos pruebas nuevas con wp-cli)

**Interfaces:**
- Produce, en `aa_astro_anuncios` y en la respuesta de `GET /almanzora/v1/publicidad`:
  - en la campaña: `visibles => ['escritorio' => int, 'tableta' => int, 'movil' => int]`, solo en huecos `centro-*`;
  - en cada pieza: `urlMovil => string`, solo si es imagen y la dirección es válida.
- Produce en `portal.anuncios[hueco]`:
  - `visibles`, solo si el formato es `pequeno`;
  - `piezas[i].urlMovil`, solo si el formato es `ancho` y la pieza lo tiene, pasado por `url_neutra`.
- Constantes nuevas en el namespace `Almanzora\Astro`: `VISIBLES_DE_FABRICA = ['escritorio' => 3, 'tableta' => 3, 'movil' => 1]` y `VISIBLES_MAXIMO = ['escritorio' => 5, 'tableta' => 4, 'movil' => 3]`, con mínimo 1.
- Función nueva `visibles_de($bruto): array`: acota cada aparato; lo que no sea número toma el valor de fábrica.

- [ ] **Paso 1: escribir las pruebas que fallan**, en `scripts/probar-cms.mjs`, tras «publicidad: el portal publica las fichas…».

```js
test('publicidad: imagen de móvil por pieza y cuántas se ven por aparato', { skip: !SSH }, () => {
  const salida = wpcli('eval', `use function Almanzora\\Astro\\validar_hueco;
    $p = fn ($x = []) => $x + ['id' => 'pabc123', 'tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/a.jpg',
      'empresa' => 'Óptica', 'destino' => 'https://optica.example/', 'apertura' => 'auto', 'activa' => true];
    $ancho = validar_hueco('centro-2', ['formato' => 'ancho', 'piezas' => [$p(['urlMovil' => 'https://cms.actualidadalmanzora.es/m.jpg']),
      $p(['id' => 'pdef456', 'urlMovil' => '']), $p(['id' => 'pghi789', 'tipo' => 'youtube', 'url' => 'https://youtu.be/dQw4w9WgXcQ', 'destino' => '', 'urlMovil' => 'https://cms.actualidadalmanzora.es/m.jpg'])]], false, [], true);
    $mala = validar_hueco('centro-2', ['formato' => 'ancho', 'piezas' => [$p(['urlMovil' => 'javascript:alert(1)'])]], false, [], true);
    $peq = validar_hueco('centro-5', ['formato' => 'pequeno', 'visibles' => ['escritorio' => 9, 'tableta' => 0, 'movil' => 'dos'], 'piezas' => [$p()]], false, [], true);
    $vieja = validar_hueco('centro-6', ['formato' => 'pequeno', 'piezas' => [$p()]], false, [], true);
    $lat = validar_hueco('izq-1', ['visibles' => ['escritorio' => 2], 'piezas' => [$p()]], false, [], true);
    echo wp_json_encode([array_map(fn ($x) => $x['urlMovil'] ?? null, $ancho['campana']['piezas']), $ancho['errores'],
      array_column($mala['errores'], 'campo'), array_column($mala['errores'], 'mensaje'),
      $peq['campana']['visibles'], $vieja['campana']['visibles'], array_key_exists('visibles', $lat['campana'])]);`);
  assert.deepEqual(JSON.parse(salida), [
    ['https://cms.actualidadalmanzora.es/m.jpg', null, null], [],
    ['urlMovil'], ['La dirección de la imagen de móvil no es válida.'],
    { escritorio: 5, tableta: 1, movil: 1 }, { escritorio: 3, tableta: 3, movil: 1 }, false]);
});

test('publicidad: el portal publica la imagen de móvil en los anchos y «visibles» en los pequeños', { skip: !SSH }, () => {
  const salida = wpcli('eval', `
    $p = fn ($x) => $x + ['tipo' => 'image', 'url' => 'https://cms.actualidadalmanzora.es/' . $x['id'] . '.jpg', 'empresa' => 'E', 'destino' => '',
      'sinEnlace' => true, 'apertura' => 'auto', 'inicio' => '', 'fin' => '', 'activa' => true];
    $c = fn ($x) => $x + ['anunciante' => '', 'activo' => true, 'html' => '', 'rotacionMs' => 6000, 'vueltaS' => 40, 'modificado' => 1];
    add_filter('pre_option_aa_astro_anuncios', fn () => [
      'centro-2' => $c(['formato' => 'ancho', 'piezas' => [$p(['id' => 'paaaaaa', 'urlMovil' => 'https://cms.actualidadalmanzora.es/movil.jpg']), $p(['id' => 'pbbbbbb'])]]),
      'centro-5' => $c(['formato' => 'pequeno', 'visibles' => ['escritorio' => 4, 'tableta' => 2, 'movil' => 2], 'piezas' => [$p(['id' => 'pcccccc', 'urlMovil' => 'https://cms.actualidadalmanzora.es/x.jpg'])]]),
      'centro-6' => $c(['formato' => 'pequeno', 'piezas' => [$p(['id' => 'pdddddd'])]]),
    ]);
    $r = \\Almanzora\\Astro\\anuncios_publicos('2026-12-19');
    echo wp_json_encode([array_map(fn ($x) => $x['urlMovil'] ?? null, $r['centro-2']['piezas']), $r['centro-2']['visibles'] ?? null,
      $r['centro-5']['visibles'], $r['centro-5']['piezas'][0]['urlMovil'] ?? null, $r['centro-6']['visibles']]);`);
  assert.deepEqual(JSON.parse(salida), [['https://cms.actualidadalmanzora.es/movil.jpg', null], null,
    { escritorio: 4, tableta: 2, movil: 2 }, null, { escritorio: 3, tableta: 3, movil: 1 }]);
});
```

- [ ] **Paso 2: comprobar que fallan con el gestor de hoy**

Run: `CMS_SSH=almanzora node --test --test-name-pattern="imagen de móvil|publica la imagen de móvil" scripts/probar-cms.mjs`
Expected: las 2 FALLAN, porque hoy `urlMovil` se pierde y `visibles` no existe.

- [ ] **Paso 3: implementar en `publicidad.php`**
  - `normalizar_pieza`: si `$tipo === 'image'` y `trim($cruda['urlMovil'] ?? '') !== ''`, guardar `url_http(...)`. Si queda vacío, error `urlMovil` con el mensaje fijo. Las piezas que no son imagen no guardan la clave.
  - `validar_hueco`: en los `centro-*`, `'visibles' => visibles_de($bruto['visibles'] ?? null)`; en los laterales, sin la clave.
  - `anuncios_publicos`:
    - en los huecos de formato `pequeno`, añadir `'visibles' => visibles_de($campana['visibles'] ?? null)`;
    - en las piezas de formato `ancho`, pasar `urlMovil` por `url_neutra` y añadirlo a la lista que publica `piezas`;
    - en el resto de huecos, quitar `urlMovil`.
  - El comentario de cabecera dice qué son los dos campos y por qué existen.

- [ ] **Paso 4: desplegar el plugin y comprobar que pasan**
  - Ver quién edita (orden en las Condiciones generales). Si alguien guarda publicidad en ese momento, esperar.
  - `wordpress/cms/desplegar.sh`
  - Run: `CMS_SSH=almanzora node --test --test-name-pattern="publicidad" scripts/probar-cms.mjs`
  - Expected: PASAN todas las de publicidad, las nuevas y las 4 de antes.

- [ ] **Paso 5: commit** `Publicidad por aparato: el gestor guarda la imagen de móvil y cuántas se ven`

### Tarea 2: la web pinta la imagen de móvil y ajusta la tira por aparato

**Ficheros:**
- Modificar: `src/data/ads.ts`:
  - `AdMedia.urlMovil?: string`;
  - `AdSlot.visibles?: Visibles`;
  - `type Visibles = { escritorio: number; tableta: number; movil: number }`;
  - `VISIBLES_DE_FABRICA`, `VISIBLES_MAXIMO` y `visiblesDe(v?: Partial<Record<keyof Visibles, unknown>>): Visibles`, con las mismas reglas que el gestor.
- Modificar: `src/lib/wordpress/portal.ts`:
  - `huecoDePiezas` lee `pieza.urlMovil`, con `urlHttp`, solo si `tipo === 'image'` y el hueco es `ancho`;
  - lee `anuncio.visibles` con `visiblesDe` si el hueco es `pequeno`.
- Modificar: `src/components/AdCreative.tsx`, en `Piece`. Si hay `urlMovil`, antes de las fuentes de escritorio van `<source media="(max-width: 767px)" type="image/webp" srcSet={webp de urlMovil}>`, si `fotoATamanoPropio` lo da, y `<source media="(max-width: 767px)" srcSet={urlMovil}>`. El `picture` se pinta aunque no haya WebP de escritorio.
- Modificar: `src/components/AdCentral.tsx`:
  - exportar `BannerAncho` y `Marquesina`;
  - `BannerAncho` añade la clase `banner-ancho--con-movil` a la caja cuando alguna pieza tiene `urlMovil`;
  - `Marquesina` pone en la tira `--v-escritorio`, `--v-tableta` y `--v-movil`, y `data-quieta-escritorio`, `data-quieta-tableta` y `data-quieta-movil` cuando `piezas.length <= n` de ese aparato;
  - cada pieza lleva la clase `marquesina__pieza`, en lugar del ancho y el alto en línea.
- Modificar: `src/styles/global.css`, junto a `.marquesina`:
  - la tira es su propio contenedor (`container-type: inline-size`);
  - `--visibles` se elige por consulta de medios entre las tres variables;
  - `.marquesina__pieza { width: 300px; width: calc((100cqi - (var(--visibles) - 1) * 1.5rem) / var(--visibles)); aspect-ratio: 6 / 5; }`;
  - las reglas de tira quieta se activan por aparato según los `data-quieta-*`;
  - `@media (max-width: 767px) { .banner-ancho--con-movil { aspect-ratio: 6 / 5; max-width: 360px; margin-inline: auto; } }`;
  - el ancho de la pieza no puede depender del `padding-right` del grupo.
- Pruebas:
  - `scripts/probar-anuncios-web.mjs`: pintado con React en el servidor y lectura del CSS;
  - `scripts/probar-wordpress.mjs`: correspondencia del portal, con el WordPress simulado y el build.

**Interfaces:**
- Consume: los campos del portal de la tarea 1.
- Produce: `visiblesDe` y `VISIBLES_DE_FABRICA` en `src/data/ads.ts`, que repite la tarea 3 en `logica.js`, con las mismas reglas; y las exportaciones `BannerAncho({ slot })` y `Marquesina({ slot })`.

- [ ] **Paso 1: escribir las pruebas que fallan** en `scripts/probar-anuncios-web.mjs`. Hay que compilar también `src/components/AdCentral.tsx`, igual que `AdCreative`.

```js
test('una pieza con imagen de móvil la ofrece por debajo de 768 px, antes que la de escritorio', () => {
  const slot = { ...hueco, media: [{ ...hueco.media[0], urlMovil: 'https://example.org/uno-movil.jpg' }] };
  const html = renderToStaticMarkup(React.createElement(AdCreative, { slot }));
  const movil = html.indexOf('<source media="(max-width: 767px)" srcSet="https://example.org/uno-movil.jpg"');
  assert.ok(movil >= 0, 'falta la fuente de móvil');
  assert.ok(movil < html.indexOf('<img'), 'la de móvil va antes que la imagen de escritorio');
});

test('la caja del banner ancho pasa a 6:5 en el móvil si alguna pieza del hueco tiene imagen de móvil, y no cambia al rotar', () => {
  const mixto = { ...hueco, media: [{ ...hueco.media[0], urlMovil: 'https://example.org/m.jpg' }, hueco.media[1]] };
  assert.match(renderToStaticMarkup(React.createElement(BannerAncho, { slot: mixto })), /banner-ancho--con-movil/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(BannerAncho, { slot: hueco })), /banner-ancho--con-movil/);
});

test('la tira dice cuántas se ven en cada aparato y dónde se queda quieta', () => {
  const tres = { ...hueco, formato: 'pequeno', marquesinaS: 10, visibles: { escritorio: 3, tableta: 3, movil: 1 },
    media: [hueco.media[0], hueco.media[1], { ...hueco.media[1], id: 'pcccccc' }] };
  const html = renderToStaticMarkup(React.createElement(Marquesina, { slot: tres }));
  assert.match(html, /--v-escritorio:3;--v-tableta:3;--v-movil:1/);
  assert.match(html, /data-quieta-escritorio="true"/);
  assert.match(html, /data-quieta-tableta="true"/);
  assert.doesNotMatch(html, /data-quieta-movil/);
  assert.equal(html.match(/class="marquesina__pieza/g)?.length, 6, 'la tira va dos veces');
  const deFabrica = renderToStaticMarkup(React.createElement(Marquesina, { slot: { ...tres, visibles: undefined } }));
  assert.match(deFabrica, /--v-escritorio:3;--v-tableta:3;--v-movil:1/);
});

test('el CSS elige el número por aparato, mide con cqi y respeta el movimiento reducido', () => {
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  assert.match(css, /\.marquesina\s*\{[^}]*container-type:\s*inline-size/);
  assert.match(css, /@media \(max-width: 767px\)[^{]*\{[^@]*--visibles:\s*var\(--v-movil/);
  assert.match(css, /@media \(min-width: 768px\) and \(max-width: 1279px\)[^{]*\{[^@]*--visibles:\s*var\(--v-tableta/);
  assert.match(css, /@media \(min-width: 1280px\)[^{]*\{[^@]*--visibles:\s*var\(--v-escritorio/);
  assert.match(css, /\.marquesina__pieza\s*\{[^}]*width:\s*300px;[^}]*width:\s*calc\(\(100cqi/);
  assert.match(css, /\.banner-ancho--con-movil\s*\{[^}]*aspect-ratio:\s*6 \/ 5;[^}]*max-width:\s*360px/);
  assert.match(css, /prefers-reduced-motion[\s\S]*\.marquesina__grupo:last-child\s*\{\s*display:\s*none/);
});
```

En `scripts/probar-wordpress.mjs`:
- en el portal simulado, la primera pieza de `centro-1` lleva `urlMovil: 'https://example.org/marau-movil.jpg'`;
- `centro-5` lleva `visibles: { escritorio: 4, tableta: 9, movil: 'x' }`;
- se añaden las aserciones:

```js
  assert.deepEqual(por['centro-1'].media.map(m => m.urlMovil), ['https://example.org/marau-movil.jpg', undefined]);
  assert.deepEqual(c5.visibles, { escritorio: 4, tableta: 4, movil: 1 });
  assert.equal(por['centro-1'].visibles, undefined);
```

- [ ] **Paso 2: comprobar que fallan**

Run: `node --test scripts/probar-anuncios-web.mjs`
Expected: las 4 nuevas FALLAN (`BannerAncho` no se exporta y no hay `<source media=…>`).

Run, solo si `pgrep -af Runner.Worker` sale vacío: `npm run -s test:wordpress`
Expected: FALLA en `urlMovil` y `visibles`.

- [ ] **Paso 3: implementar** lo descrito en «Ficheros».

- [ ] **Paso 4: comprobar que pasan**
  - Run: `node --test scripts/probar-anuncios-web.mjs && npm run -s test:wordpress && npm run -s test:unidades && npx astro check`
  - Expected: todo pasa y `astro check` da 0 errores.
  - Después, en el navegador con el WordPress simulado (portal con un hueco ancho mixto y uno pequeño de 3 imágenes), estadísticas bloqueadas:
    - a 390 px, la caja del ancho mide 6:5 y no cambia de alto en dos rotaciones;
    - a 390 px, la tira se mueve;
    - a 820 px y a 1.440 px, la tira está quieta y cada imagen mide `(columna − 48) / 3`;
    - a 390 px no hay desbordamiento.

- [ ] **Paso 5: commit** `Publicidad por aparato: la web pinta la imagen de móvil y ajusta la tira a cada pantalla`

### Tarea 3: la pantalla Almanzora → Publicidad

**Ficheros:**
- Modificar: `wordpress/publicidad-panel/logica.js`:
  - `VISIBLES_DE_FABRICA`, `VISIBLES_MAXIMO` y `visiblesDe(v)`, con las mismas reglas que la tarea 2;
  - `validarPieza` añade el aviso `urlMovil` si la pieza es imagen, tiene `urlMovil` y no es http(s);
  - `piezasSinMovil(campana, hoy)` devuelve `{ sin, total }` sobre `piezasQueSeVen`, contando solo las imágenes, y `null` si ninguna tiene `urlMovil`;
  - `APARATOS = [['escritorio', 'Escritorio', 970], ['tableta', 'Tableta', 736], ['movil', 'Móvil', 358]]`.
- Modificar: `wordpress/publicidad-panel/EditorHueco.jsx`:
  - en un hueco pequeño, tres casillas numéricas «Imágenes a la vez — Escritorio / Tableta / Móvil», con `min="1"` y el `max` de `VISIBLES_MAXIMO`;
  - aviso de hueco con el texto de las Condiciones generales cuando `piezasSinMovil` da `sin > 0`.
- Modificar: `wordpress/publicidad-panel/FichaPieza.jsx`. En un hueco `ancho` y una pieza imagen, el apartado «Imagen para el móvil (300 × 250)»:
  - miniatura;
  - botón «Elegir imagen», que abre `wp.media({ title: 'Imagen para el móvil', library: { type: 'image' }, multiple: false })` y guarda `source_url`;
  - botón «Quitar», que borra `urlMovil`;
  - aviso de proporción con `proporcionEncaja(ancho, alto, 'centro', 'pequeno')`.
- Modificar: `wordpress/publicidad-panel/VistaPrevia.jsx`:
  - botones de aparato (`aria-pressed`) a partir de `APARATOS`, con escritorio de inicio;
  - la caja mide el ancho del aparato;
  - hueco ancho en el móvil con alguna `urlMovil`: caja 6:5 de hasta 360 y, en cada pieza, `urlMovil` si la tiene;
  - carrusel: cada imagen mide `(ancho − 24·(n−1)) / n`, con `n` de `visiblesDe(campana.visibles)[aparato]`, y la tira se queda quieta si hay `n` imágenes o menos.
- Modificar: `wordpress/publicidad-panel/estilos.css`, para los botones de aparato y el apartado de móvil.
- Pruebas: `scripts/probar-publicidad-panel.mjs`.

**Interfaces:**
- Consume: los campos de la tarea 1, que llegan tal cual en `hueco.campana`.
- Produce: nada que lea otra tarea.

- [ ] **Paso 1: escribir las pruebas que fallan** en `scripts/probar-publicidad-panel.mjs`. Hay que importar además `VISIBLES_DE_FABRICA`, `visiblesDe`, `piezasSinMovil` y `APARATOS`.

```js
test('cuántas se ven por aparato: de fábrica, acotado y con lo que falte', () => {
  assert.deepEqual(VISIBLES_DE_FABRICA, { escritorio: 3, tableta: 3, movil: 1 });
  assert.deepEqual(visiblesDe(undefined), { escritorio: 3, tableta: 3, movil: 1 });
  assert.deepEqual(visiblesDe({ escritorio: 9, tableta: 0, movil: 'dos' }), { escritorio: 5, tableta: 1, movil: 1 });
  assert.deepEqual(APARATOS.map(([id, , ancho]) => [id, ancho]), [['escritorio', 970], ['tableta', 736], ['movil', 358]]);
});

test('la imagen de móvil se valida como en el gestor y se cuentan las que faltan', () => {
  const base = { ...piezaNueva({ tipo: 'image', url: 'https://cms.example/a.jpg' }), empresa: 'E', sinEnlace: true };
  assert.deepEqual(validarPieza({ ...base, urlMovil: 'javascript:alert(1)' }).map((a) => [a.campo, a.mensaje]),
    [['urlMovil', 'La dirección de la imagen de móvil no es válida.']]);
  assert.deepEqual(validarPieza({ ...base, urlMovil: '' }), []);
  const hoy = '2026-12-19';
  assert.equal(piezasSinMovil({ piezas: [base, { ...base, id: 'p2' }] }, hoy), null);
  assert.deepEqual(piezasSinMovil({ piezas: [{ ...base, urlMovil: 'https://cms.example/m.jpg' }, { ...base, id: 'p2' }] }, hoy), { sin: 1, total: 2 });
});

test('el editor de un hueco pequeño pide cuántas se ven en cada aparato', async () => {
  // Hueco pequeño sin `visibles` guardado: las casillas salen con 3, 3 y 1.
  // Se pinta con el mismo apaño que «el editor enseña una ficha por imagen…».
  // Se comprueban «Imágenes a la vez», los tres rótulos y value="3" dos veces y value="1" una vez en los number de visibles.
});

test('la ficha de una imagen en un hueco ancho ofrece la imagen de móvil; en uno pequeño, no', async () => {
  // Con formato «ancho»: «Imagen para el móvil (300 × 250)» y «Elegir imagen».
  // Con formato «pequeno» y la misma pieza con urlMovil: no sale ninguno de los dos textos.
});

test('la vista previa cambia de aparato y aplica las reglas de la web', async () => {
  // Botones Escritorio, Tableta y Móvil, con aria-pressed="true" en Escritorio al abrir.
  // Pintado inicial de un carrusel de 3 imágenes con visibles 3/3/1: caja de 970 y tira quieta (aa-vp-quieta).
});
```

Los tres últimos cuerpos siguen el mismo patrón de `componente()` y `renderToStaticMarkup` que ya usa el fichero, con las aserciones descritas en sus comentarios. El paso de aparato con clic no se prueba con React en el servidor: se comprueba en el paso 4 con el navegador.

- [ ] **Paso 2: comprobar que fallan**

Run: `node --test scripts/probar-publicidad-panel.mjs`
Expected: las 5 nuevas FALLAN (no existen las exportaciones ni los textos).

- [ ] **Paso 3: implementar** lo descrito en «Ficheros».

- [ ] **Paso 4: comprobar que pasan y ver la pantalla**
  - Run: `node --test scripts/probar-publicidad-panel.mjs && npm run -s build:publicidad && npm run -s test:unidades`
  - Expected: todo pasa.
  - Vista en el navegador: una página local que carga `build/publicidad.js` con `wp` simulado (React del proyecto y `apiFetch` que devuelve dos huecos de prueba). Se cambia de aparato en la vista previa y se comprueba que la caja y la tira cambian. No se usa el gestor de verdad.

- [ ] **Paso 5: desplegar el plugin** (ver quién edita antes; `wordpress/cms/desplegar.sh`).
  - Run: `CMS_SSH=almanzora node --test --test-name-pattern="publicidad" scripts/probar-cms.mjs`
  - Expected: PASA.

- [ ] **Paso 6: commit** `Publicidad por aparato: la pantalla del gestor, con vista previa por aparato`

### Tarea 4: subir, desplegar la web y comprobar en producción

- [ ] **Paso 1:** subir la rama a `wordpress-sin-cabeza` y a `main`, y comprobar con `git ls-remote origin refs/heads/main`.
- [ ] **Paso 2:** desplegar la web con la API de Coolify (`deploy?uuid=p3u1fywclwef9h8pgj98yhtu&force=false`), esperar a `finished` con el commit nuevo y comprobar que el registro de la web no tiene errores.
- [ ] **Paso 3:** comprobación en producción, con estadísticas y analítica bloqueadas, en portada y en una noticia a 390, 820, 1.280 y 1.920 px:
  - huecos anchos como hoy, porque aún ninguna pieza tiene imagen de móvil;
  - centro-5 se mueve en todos los aparatos (8 imágenes);
  - centro-6 y centro-7, quietos a 820 y 1.280 y en movimiento a 390;
  - cada imagen mide `(columna − 48) / 3` en escritorio y tableta y la columna entera en el móvil;
  - sin desbordamiento ni errores de JavaScript.
- [ ] **Paso 4:** `graphify update .` y nota en la memoria del proyecto.
