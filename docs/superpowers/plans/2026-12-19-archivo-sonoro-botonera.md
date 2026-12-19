# El archivo sonoro: la botonera de la cabina — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rehacer `/podcast` como una cabina de radio con un dial de meses y una botonera de lunes a viernes donde cada día se encuentra y se escucha sin salir de la página, con cada programa en su día de emisión.

**Architecture:** Una función pura (`src/lib/podcast/calendario.ts`) coloca cada emisión en su día y arma los meses; el servidor pinta todas las botoneras con enlaces de verdad (sin JavaScript funcionan por `:target`); un script (`cabina.ts`) enseña un mes, pone el día en la cabina y hace sonar los cartuchos con un único `<audio>`. La ficha usa la misma fecha y recoge el segundo por el que iba el archivo.

**Tech Stack:** Astro 7 SSR, TypeScript, CSS en el `<style>` de cada componente, Web Audio (`AnalyserNode`), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-18-archivo-sonoro-botonera-design.md`

## Global Constraints

- Nada de librerías nuevas ni imágenes: CSS, SVG y un script pequeño.
- El audio se pide siempre por `/podcast-download/<id>/<slug>.mp3` (cuenta la escucha).
- El directo y una emisión nunca suenan a la vez: `radioSuena`, `setRadioState`, `alCambiarLaRadio` de `src/lib/radioStore.ts`.
- ClientRouter: arrancar en `astro:page-load`, limpiar en `astro:before-swap`; un `<audio>` traído por el router llega inerte.
- Publicidad intacta: `<div class="con-bandas">` con `<AdRail side="left" client:load />` y `<AdRail side="right" client:load />` antes de la columna, y `<AdInlineTodos client:idle />` debajo.
- Cabecera de caché sin cambios: `public, max-age=0, s-maxage=60, stale-while-revalidate=600`.
- Letras: Playfair Display (títulos), Inter hasta 800 (cifras de las teclas), IBM Plex Mono (rótulos), Merriweather (cuerpo).
- Colores: LED del informativo `#ff3d2e`, de la agenda `#ffb020`; espuma `#1b222c`, `#10151c`, `#161c25`.
- Todas las fechas en hora de `Europe/Madrid`. Solo fechas, nunca «Hace X».
- Fuera: el feed, el mapa del sitio, las URL de las fichas, `tituloDePodcast`, el `datePublished` del JSON-LD, `src/lib/wordpress/podcastDelDia.ts` y el gestor.
- Las pruebas nunca siguen `/podcast-download` hasta cms y bloquean `/api/stats/**` y `cloudflareinsights.com`.
- Commits con el pie de la sesión (Co-Authored-By y Claude-Session).

## Review Focus

1. Ir del archivo a una ficha y volver con el ClientRouter mientras suena algo: el audio se calla, no quedan escuchas dobles y pulsar un día o un cartucho hace una sola cosa (comprobación del navegador, Task 4).
2. Poner el directo de la barra mientras suena un programa del archivo: el programa se pausa; y al revés, el directo se calla (comprobación del navegador, Task 4).
3. Un MP3 servido sin permiso CORS: suena igual, los vúmetros se quedan quietos (comprobación del navegador, Task 4).
4. Un móvil de 360 px: cinco teclas por fila sin desbordar la página y el dial se desliza por dentro (comprobación del navegador, Tasks 3 y 4).
5. Días raros: el 2-dic-2026 con tres programas enseña tres cartuchos; el 16-dic-2026, solo con agenda, enseña el cartucho del informativo desactivado con «ese día no hubo» (pruebas de `cartuchosDelDia`, Task 1, y del navegador, Task 4).

---

### Task 1: La fecha de emisión y el armado de los meses

**Files:**
- Create: `src/lib/podcast/calendario.ts`
- Create: `scripts/probar-archivo-sonoro.mjs`
- Create: `scripts/datos/podcast-2026-12-19.json` (pares `[titulo, publicadoEn]` de los 695 con audio, sacados del gestor en solo lectura)
- Modify: `package.json` (añadir `scripts/probar-archivo-sonoro.mjs` al final de `test:unidades`)

**Interfaces:**
- Produces (sin importaciones, para que Node lo lea con `node --test`):

```ts
export type Dia = string; // 'AAAA-MM-DD'
export type TipoPrograma = 'informativo' | 'agenda' | 'otro';
export interface EpisodioDelArchivo { id: number; slug: string; titulo: string; tipo: TipoPrograma; duracionS: number | null; publicadoEn: string | null }
export interface ProgramaDelDia extends EpisodioDelArchivo { dia: Dia }
export type Cartucho = ProgramaDelDia | { tipo: 'informativo' | 'agenda'; vacio: true };
export type EstadoTecla = 'encendida' | 'apagada' | 'plana' | 'fuera';
export interface Tecla { dia: Dia; numero: number; diaSemana: number /* 1 lunes … 7 domingo */; estado: EstadoTecla; programas: ProgramaDelDia[]; ultimo: boolean }
export interface MesDelArchivo { clave: string /* '2026-12' */; anio: number; mes: number /* 1-12 */; columnas: number[]; semanas: Tecla[][]; diasConEmision: number; emisiones: number; vacio: boolean; programas: ProgramaDelDia[] }
export interface ArchivoSonoro { meses: MesDelArchivo[]; mesInicial: string; primerDia: Dia | null; ultimoDia: Dia | null; total: number; horas: number; maxCartuchos: number }
export type Ancla = { mes: string; dia: Dia | null } | { anio: number } | null;

export function fechaDelTitulo(titulo: string): Dia | null;
export function diaDeEmision(titulo: string, publicadoEn: string | null): Dia | null;
export function ordenarDelDia(programas: ProgramaDelDia[]): ProgramaDelDia[];
export function cartuchosDelDia(programas: ProgramaDelDia[]): Cartucho[];
export function armarArchivo(episodios: EpisodioDelArchivo[]): ArchivoSonoro;
export function cuentaDelMes(mes: Pick<MesDelArchivo, 'diasConEmision' | 'emisiones' | 'vacio'>): string;
export function rotuloDelReloj(dia: Dia): string;
export function fechaDeEmisionLarga(dia: Dia): string;
export function nombreDelMes(mes: number): string; // 1 → 'enero'
export function audioDe(e: { id: number; slug: string }): string;
export function leerAncla(hash: string): Ancla;
```

- [ ] **Step 1: Sacar los datos reales y escribir las pruebas que fallan**

Fichero de datos: del volcado del gestor (`WP_Query` de `podcast` publicados, solo los que tienen `audio_file`), un JSON con `[titulo, fecha_gmt en ISO con Z]`, ordenado como sale.

Pruebas en `scripts/probar-archivo-sonoro.mjs` (importa `../src/lib/podcast/calendario.ts`):

```js
test('la fecha del título: dd/mm/aaaa válida y nada más', () => {
  assert.equal(fechaDelTitulo('Informativo 01/12/2026'), '2026-12-01');
  assert.equal(fechaDelTitulo('Agenda Cultural 2/3/2026'), '2026-03-02');
  for (const t of ['Informativo 14-05-2025', 'Informativo 22/12-/2025', 'Informativo 15/05/25',
                   'Agenda Cultural 13/10/026', 'Agenda Cultural', 'Informativo 31/02/2026'])
    assert.equal(fechaDelTitulo(t), null, t);
});

test('el día de emisión: el del título si cae entre 7 días antes y el día de publicación (Madrid)', () => {
  assert.equal(diaDeEmision('Informativo 01/12/2026', '2026-12-02T08:45:00Z'), '2026-12-01');
  assert.equal(diaDeEmision('Agenda Cultural 23/10/2026', '2026-10-24T09:00:00Z'), '2026-10-23');
  assert.equal(diaDeEmision('Informativo 31/03/2025', '2025-04-01T09:30:48Z'), '2025-03-31');
  // errata lejana: se queda el día de publicación
  assert.equal(diaDeEmision('Informativo 14/11/2026', '2026-12-14T19:00:00Z'), '2026-12-14');
  assert.equal(diaDeEmision('Informativo 19/02/2025', '2025-05-20T18:00:00Z'), '2025-05-20');
  assert.equal(diaDeEmision('Informativo 24/06/2026', '2026-02-24T18:00:00Z'), '2026-02-24'); // título futuro
  // sin fecha legible
  assert.equal(diaDeEmision('Informativo 14-05-2025', '2025-05-14T18:00:00Z'), '2025-05-14');
  // la medianoche de Madrid: 23:30 UTC del 1-dic ya es día 2 aquí
  assert.equal(diaDeEmision('Agenda Cultural', '2026-12-01T23:30:00Z'), '2026-12-02');
  assert.equal(diaDeEmision('Informativo 18/12/2026', null), null);
});

test('el archivo real: 360 días, ninguno en fin de semana, empieza el 31-mar-2025', () => {
  // datos: scripts/datos/podcast-2026-12-19.json → episodios con id, slug y tipo inventados
  const a = armarArchivo(episodios);
  assert.equal(a.total, 695);
  assert.equal(a.primerDia, '2025-03-31');
  assert.equal(a.meses[0].clave, '2025-03');
  assert.equal(a.mesInicial, '2026-12');
  const dias = a.meses.flatMap((m) => m.semanas.flat()).filter((t) => t.estado === 'encendida');
  assert.equal(dias.length, 360);
  assert.ok(dias.every((t) => t.diaSemana <= 5));
  assert.ok(a.meses.every((m) => m.columnas.join() === '1,2,3,4,5'));
  assert.deepEqual(a.meses.filter((m) => m.vacio).map((m) => m.clave), ['2025-08', '2026-08']);
  assert.equal(a.meses.length, 22);
});

test('las teclas de diciembre de 2026', () => {
  // con episodios de prueba: informativo+agenda el 2, 9, 18; solo agenda el 16; tres el 2 (2 agendas)
  // semanas de lunes a viernes: la primera empieza el lunes 30-nov (fuera)
  // estados: 30-nov fuera; 1-dic apagada; 2-dic encendida con 3 programas; 18-dic encendida y último; 21-dic plana
  // en una tecla fuera no se repite el día del mes vecino como «encendida»
});

test('un programa en sábado añade la columna S solo en ese mes', () => {
  // un programa con título y publicación del sábado 5-dic-2026 → columnas [1,2,3,4,5,6] en 2026-12 y [1..5] en 2026-11
});

test('el orden de un día y sus cartuchos', () => {
  // ordenarDelDia: informativo, agenda, otro; empate por hora de publicación
  // cartuchosDelDia([agenda]) → [{tipo:'informativo',vacio:true}, agenda]
  // cartuchosDelDia([informativo, agenda, agenda]) → los tres, sin huecos
  // cartuchosDelDia([otro]) → [{informativo vacío}, {agenda vacía}, otro]
});

test('rótulos', () => {
  assert.equal(rotuloDelReloj('2026-12-18'), 'VIE 18 DIC 2026');
  assert.equal(rotuloDelReloj('2026-12-01'), 'MAR 01 DIC 2026');
  assert.equal(fechaDeEmisionLarga('2026-12-01'), 'martes, 1 de diciembre de 2026');
  assert.equal(cuentaDelMes({ diasConEmision: 11, emisiones: 21, vacio: false }), '11 días · 21 emisiones');
  assert.equal(cuentaDelMes({ diasConEmision: 1, emisiones: 1, vacio: false }), '1 día · 1 emisión');
  assert.equal(cuentaDelMes({ diasConEmision: 0, emisiones: 0, vacio: true }), 'sin emisión');
  assert.equal(audioDe({ id: 24144, slug: 'informativo-18-12-2026' }), '/podcast-download/24144/informativo-18-12-2026.mp3');
});

test('las anclas', () => {
  assert.deepEqual(leerAncla('#2026-12-16'), { mes: '2026-12', dia: '2026-12-16' });
  assert.deepEqual(leerAncla('#2026-12'), { mes: '2026-12', dia: null });
  assert.deepEqual(leerAncla('#mes-2025-04'), { mes: '2025-04', dia: null });
  assert.deepEqual(leerAncla('#anio-2025'), { anio: 2025 });
  for (const h of ['', '#', '#2026-13', '#2026-02-30', '#seguir', '#anio-20x5']) assert.equal(leerAncla(h), null, h);
});
```

Escribir los cuerpos marcados con comentarios como aserciones de verdad sobre episodios de prueba.

- [ ] **Step 2: Ver que fallan**

Run: `node --test scripts/probar-archivo-sonoro.mjs`
Expected: FAIL, no encuentra `src/lib/podcast/calendario.ts`.

- [ ] **Step 3: Escribir `calendario.ts`**

- Día de publicación en Madrid: `toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' })`.
- `fechaDelTitulo`: `/(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/`, y la fecha tiene que existir.
- Ventana: `0 ≤ publicación − título ≤ 7` días; si no, el día de publicación.
- Los días de la semana y los rótulos con `Date.UTC` y listas propias (`LUN MAR MIÉ JUE VIE SÁB DOM`, `ENE … DIC`); la fecha larga con `Intl` en `timeZone: 'UTC'`.
- `armarArchivo`: meses del primer al último día con emisión, todos (también los vacíos). Semanas de lunes a domingo; se quedan las columnas 1-5 más 6 o 7 si ese mes tiene un programa en sábado o domingo; fuera las semanas sin ningún día del mes en esas columnas. Estado: fuera del mes → `fuera`; antes de `primerDia` o después de `ultimoDia` → `plana`; con programas → `encendida`; si no → `apagada`. `horas = Math.round(Σ duracionS / 3600)`. `maxCartuchos = max(2, máximo de cartuchosDelDia por día)`. Un episodio sin día se salta.

- [ ] **Step 4: Ver que pasan**

Run: `node --test scripts/probar-archivo-sonoro.mjs && npm run -s test:unidades 2>&1 | tail -3`
Expected: todas pasan; la suite completa sin fallos.

- [ ] **Step 5: Commit**

```bash
git add src/lib/podcast/calendario.ts scripts/probar-archivo-sonoro.mjs scripts/datos/podcast-2026-12-19.json package.json
git commit -m "Archivo sonoro: cada emisión en su día de emisión y los meses armados"
```

### Task 2: La ficha dice el mismo día y recoge el segundo

**Files:**
- Create: `src/lib/podcast/relevo.ts`
- Modify: `src/pages/podcast/[slug].astro` (fecha visible, «Del mismo día», migas)
- Modify: `src/components/podcast/EstudioEmision.astro` (prop `id` → `data-id` en `[data-estudio]`)
- Modify: `src/components/podcast/estudio.ts` (leer el relevo)
- Test: `scripts/probar-archivo-sonoro.mjs`

**Interfaces:**
- Consumes: `diaDeEmision`, `fechaDeEmisionLarga` (Task 1).
- Produces:

```ts
export const CLAVE_RELEVO = 'archivo-sonoro:relevo';
export function crearRelevo(id: number, t: number, sonando: boolean, ahora: number): string; // JSON con hasta = ahora + 60_000
export function leerRelevo(texto: string | null, id: number, ahora: number): { t: number; sonando: boolean } | null;
```

- [ ] **Step 1: Pruebas que fallan**

```js
test('el relevo del archivo a la ficha', () => {
  const r = crearRelevo(24144, 760.4, true, 1000);
  assert.deepEqual(leerRelevo(r, 24144, 2000), { t: 760.4, sonando: true });
  assert.equal(leerRelevo(r, 24143, 2000), null, 'otro programa');
  assert.equal(leerRelevo(r, 24144, 61_001), null, 'caducado');
  for (const malo of [null, '', '{', '{"id":24144,"t":-1,"sonando":true,"hasta":9e15}', '{"id":24144,"t":"x","hasta":9e15}'])
    assert.equal(leerRelevo(malo, 24144, 0), null, String(malo));
});

test('la ficha usa el día de emisión y lleva al día en el archivo', () => {
  const ficha = leer('src/pages/podcast/[slug].astro');
  assert.match(ficha, /diaDeEmision\(/);
  assert.match(ficha, /fechaDeEmisionLarga\(/);
  assert.match(ficha, /href=\{`\/podcast#\$\{/);
  assert.doesNotMatch(ficha, /toLocaleDateString\('es-ES', \{ weekday: 'long'/, 'la fecha larga sin zona horaria');
  assert.match(leer('src/components/podcast/EstudioEmision.astro'), /data-id=\{id\}/);
  assert.match(leer('src/components/podcast/estudio.ts'), /leerRelevo\(/);
});
```

- [ ] **Step 2: Ver que fallan** — Run: `node --test scripts/probar-archivo-sonoro.mjs` — Expected: FAIL en las dos pruebas nuevas.

- [ ] **Step 3: Escribir `relevo.ts` y cambiar la ficha**

- `[slug].astro`: `const diaEmision = diaDeEmision(episodio.titulo, episodio.publicadoEn)`; `fechaLarga = diaEmision ? fechaDeEmisionLarga(diaEmision) : ''`; `mismoDia` compara `diaDeEmision` de los dos; migas `href={`/podcast#${diaEmision ?? ''}`}` (sin día, `/podcast`); `<EstudioEmision id={episodio.id} …/>`.
- `estudio.ts`, en `iniciar`: leer y borrar `sessionStorage[CLAVE_RELEVO]` dentro de `try`; si vale para `estudio.dataset.id`, poner `currentTime = t` en cuanto haya metadatos (`loadedmetadata`, una vez), pintar ese tiempo y, si `sonando`, llamar a `sonar()`. Si el navegador no deja sonar, se queda preparada en ese segundo. Nada más cambia en la ficha.

- [ ] **Step 4: Ver que pasan** — Run: `node --test scripts/probar-archivo-sonoro.mjs && npm run -s test:unidades 2>&1 | tail -3 && npx astro check 2>&1 | tail -2` — Expected: todo en verde, 0 errores.

- [ ] **Step 5: Commit** — `git commit -m "Ficha del podcast: la fecha del día de emisión y sigue por el segundo del archivo"`

### Task 3: La página del archivo (lo que pinta el servidor)

**Files:**
- Create: `src/components/podcast/Botonera.astro` (un mes)
- Create: `src/components/podcast/Cabina.astro` (reloj, vúmetros, piloto, cartuchos, cinta, dial y las botoneras)
- Modify: `src/pages/podcast/index.astro` (reescrita)
- Test: `scripts/probar-archivo-sonoro.mjs`; comprobación en el navegador con un WordPress de mentira (fuera del repositorio, en el scratchpad)

**Interfaces:**
- Consumes: `armarArchivo`, `cartuchosDelDia`, `cuentaDelMes`, `rotuloDelReloj`, `fechaDeEmisionLarga`, `nombreDelMes`, `audioDe` (Task 1).
- Produces — el contrato del HTML que lee `cabina.ts` (Task 4):
  - Raíz `<section class="cabina" data-cabina data-dia-inicial="2026-12-18" data-mes-inicial="2026-12">`; el script le pone `data-viva` y `data-estado="sonando|parado"`.
  - `[data-reloj-fecha]` (texto `VIE 18 DIC 2026`), `[data-aviso]` (zona `aria-live="polite"` oculta a la vista), `[data-piloto]`.
  - `[data-vu="0"]` y `[data-vu="1"]`, cada uno con 12 `<i data-led>`.
  - `[data-cartuchos]` con `maxCartuchos` huecos `<a class="cart" data-cartucho>`: dentro `[data-cart-nombre]`, `[data-cart-tiempo]`. Un hueco con programa lleva `href` a la ficha, `data-id`, `data-tipo`, `data-audio`, `data-titulo`, `data-duracion`; uno vacío lleva `aria-disabled="true"`, sin `href`, y el tiempo «ese día no hubo»; los que sobran, `hidden`.
  - `[data-cinta]`: `input[type=range][data-avance]` (0-1000, `disabled` hasta cargar), `[data-ahora]`, `[data-total]`, `[data-suena]`, `a[data-abrir-ficha]`.
  - `<audio data-audio-cabina preload="none" crossorigin="anonymous">` sin `src`.
  - `<nav data-dial aria-label="Meses del archivo">` con `[data-dial-rollo]`, un `<a data-mes-dial="2026-12" href="#2026-12">` por mes con emisión (`aria-current="true"` en el inicial), un `<span data-mes-dial data-vacio title="agosto de 2025: vacaciones, sin emisión">` por mes vacío (otros vacíos: «… : sin emisión»), el año sobre su primer mes, y `[data-aguja]`.
  - Cada mes `<section class="botonera" id="2026-12" data-botonera="2026-12" [data-inicial]>`, con `<span id="mes-2026-12">` y, en el primer mes de cada año, `<span id="anio-2026">`.
  - Teclas: encendida `<a class="tecla" id="2026-12-16" data-tecla="2026-12-16" data-estado="encendida" href="/podcast/<slug del primero>" aria-label="martes, 16 de diciembre de 2026: agenda cultural">` con el número, una barrita por cartucho (`data-luz="informativo|agenda|otro"`, apagada si es vacío) y «ÚLTIMO» si toca; apagada `<span class="tecla" id="2026-12-07" data-estado="apagada" aria-label="…: sin emisión">`; plana y fuera, `<span … aria-hidden="true">` sin `id`. La inicial lleva `aria-current="date"`.
  - Cabecera de cada botonera: el mes en Playfair y `cuentaDelMes`; debajo de las teclas, la leyenda «informativo · agenda · tecla apagada: no hubo emisión».
  - Bajo cada botonera, `<details><summary>La lista del mes</summary><ol>` con un `<a data-programa data-dia data-tipo data-id data-audio data-titulo data-duracion href="/podcast/<slug>">` por programa (día ascendente).

- [ ] **Step 1: Pruebas que fallan (sobre el código)**

```js
test('la página del archivo: botonera, publicidad y caché intactas', () => {
  const p = leer('src/pages/podcast/index.astro');
  assert.match(p, /armarArchivo\(/);
  assert.match(p, /<Cabina /);
  assert.doesNotMatch(p, /data-filtro|id="mando"|Lo último/);
  assert.match(p, /s-maxage=60, stale-while-revalidate=600/);
  assert.match(p, /<AdRail side="left" client:load \/>\s*<AdRail side="right" client:load \/>/);
  assert.match(p, /<AdInlineTodos client:idle \/>/);
  const b = leer('src/components/podcast/Botonera.astro');
  assert.match(b, /:target/, 'sin JavaScript, el dial funciona con anclas');
  assert.doesNotMatch(leer('src/components/podcast/Cabina.astro') + b, /<style is:inline|style=\{/);
});
```

- [ ] **Step 2: Ver que fallan** — Run: `node --test scripts/probar-archivo-sonoro.mjs` — Expected: FAIL en la prueba nueva.

- [ ] **Step 3: Escribir los componentes y la página**

- `index.astro`: `armarArchivo(await episodiosPublicos())`; migas como hoy; `<h1>` «El archivo sonoro» (Playfair) y debajo «{total} emisiones · {horas} horas desde {nombreDelMes} de {año} · <a href="/feed/podcast/">Seguir el podcast</a>»; `<Cabina archivo={…} />` dentro de la columna; el `<link rel="alternate">` del feed, la descripción y la cabecera de caché como están. Se quitan la cabecera «Lo último», el mando, la rejilla y el `<script is:inline>`.
- Aspecto: el de la maqueta A (`.superpowers/brainstorm/1544028-1797623155/content/archivo-sonoro-ideas-3.html`), con los colores y letras de Global Constraints; cifras de las teclas en Inter 800 tabular; pared de espuma como la ficha.
- CSS de las botoneras:
  - sin `data-viva`: se ve la `[data-inicial]`; si hay una `:target` (o una con `:has(:target)`), se ve esa y no la inicial;
  - con `data-viva`: solo la `[data-puesta]`.
- Cinco columnas en todas las pantallas (`repeat(var(--columnas), 1fr)`; la botonera pone `--columnas` según `columnas.length`). Teclas encogen hasta ~58 px en 360 px. El dial desliza por dentro (`overflow-x: auto`).
- Cabina con el día inicial ya puesto por el servidor: reloj, cartuchos y teclas, de modo que sin JavaScript todo lleva a su ficha.
- `prefers-reduced-motion`: sin animaciones.

- [ ] **Step 4: Ver que pasan y probarlo en el navegador**

Run: `node --test scripts/probar-archivo-sonoro.mjs && npm run -s test:unidades 2>&1 | tail -3 && npx astro check 2>&1 | tail -2 && npx oxlint src | tail -2`
Expected: en verde, 0 errores.

Navegador (WordPress de mentira en el scratchpad que sirve `wp/v2/podcast` con los 695 y `[]` para lo demás; `WORDPRESS_URL=http://127.0.0.1:<puerto> npx astro dev --background`; Chrome sin JavaScript y con él a 360, 390, 1280 y 1920):
- 22 meses en el dial; diciembre de 2026 visible y el resto no; 695 enlaces en las listas; ningún `id` repetido;
- sin JavaScript, `#2026-11` enseña noviembre y `#mes-2025-04` abril de 2025;
- sin desbordar a 360 px; los raíles a 1280 px.
Expected: todo así; capturas en el scratchpad.

- [ ] **Step 5: Commit** — `git commit -m "Archivo sonoro: la cabina con el dial y una botonera por mes"`

### Task 4: La cabina suena

**Files:**
- Create: `src/components/podcast/cabina.ts` (lo importa `Cabina.astro` con `<script>import './cabina';</script>`)
- Create: `src/lib/radio/medidor.ts`
- Modify: `src/lib/radio/vumetro.ts` (solo añadir)
- Test: `scripts/probar-archivo-sonoro.mjs`; comprobación en el navegador

**Interfaces:**
- Consumes: el contrato del HTML (Task 3); `leerAncla`, `cartuchosDelDia`, `rotuloDelReloj`, `fechaDeEmisionLarga` (Task 1); `CLAVE_RELEVO`, `crearRelevo` (Task 2); `fraccionDeNivel` (vumetro.ts); `radioSuena`, `setRadioState`, `alCambiarLaRadio`.
- Produces:

```ts
// vumetro.ts (añadido)
export const LEDS_VU = 12;
export function ledsDeNivel(fraccion: number, total?: number): number; // redondeo de fracción·total, de 0 a total; NaN → 0
export function caerNivel(previo: number, objetivo: number, dt: number): number; // sube al momento, baja a 1,5 por segundo
// medidor.ts (para el navegador; mismas reglas que estudio.ts, que no se toca)
export interface Medidor { preparar(): void; enganchar(): void; niveles(): [number, number]; cerrar(): void }
export function crearMedidor(audio: HTMLAudioElement): Medidor;
```

- [ ] **Step 1: Pruebas que fallan**

```js
test('los LED del vúmetro', () => {
  assert.equal(ledsDeNivel(0), 0);
  assert.equal(ledsDeNivel(1), 12);
  assert.equal(ledsDeNivel(0.5), 6);
  assert.equal(ledsDeNivel(2), 12);
  assert.equal(ledsDeNivel(NaN), 0);
  assert.equal(caerNivel(0.2, 0.9, 0.016), 0.9, 'sube al momento');
  assert.ok(Math.abs(caerNivel(0.9, 0, 0.1) - 0.75) < 1e-9, 'baja a 1,5 por segundo');
  assert.equal(caerNivel(0.05, 0, 0.1), 0);
});

test('la cabina: el texto de cms nunca entra como HTML y el audio va por la descarga', () => {
  const c = leer('src/components/podcast/cabina.ts');
  assert.doesNotMatch(c, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.match(c, /alCambiarLaRadio\(/);
  assert.match(c, /astro:before-swap/);
  assert.match(c, /crearRelevo\(/);
});
```

- [ ] **Step 2: Ver que fallan** — Run: `node --test scripts/probar-archivo-sonoro.mjs` — Expected: FAIL.

- [ ] **Step 3: Escribir `vumetro.ts` (añadido), `medidor.ts` y `cabina.ts`**

`cabina.ts`, por cada `[data-cabina]` sin `data-listo` en `astro:page-load`:
- Pone `data-viva`. Lee `leerAncla(location.hash)`: un día encendido → ese día; un mes con emisión → ese mes (con su día inicial: el último encendido del mes); un año → su primer mes con emisión; si no, `data-dia-inicial`. También en `hashchange`.
- Dial: pulsar un mes (o flechas izquierda/derecha sobre él, saltando los vacíos) enseña su botonera, marca `aria-current`, mueve `[data-aguja]` con `transform` (rebote corto; sin animación con «reducir movimiento»), centra el mes en el dial con `scrollLeft` y hace `history.replaceState` con `#AAAA-MM`. No cambia lo que suena.
- Tecla encendida: `preventDefault`; pone el día: reloj, `[data-aviso]` («martes, 16 de diciembre de 2026: 2 programas»), `aria-current="date"`, cartuchos desde los `[data-programa][data-dia]` del día con `cartuchosDelDia`, un destello breve de los cartuchos, `replaceState` con `#AAAA-MM-DD`; si la cabina queda por encima de la pantalla, la desplaza a la vista. No suena nada.
- Cartucho: `preventDefault`; si es el cargado, reproduce o pausa; si no, `audio.src = data-audio` (con `crossorigin` de nuevo), cinta con su título y su ficha, `mediaSession`, y suena. El cartucho que suena lleva `data-sonando`.
- Estado: `data-estado` en la raíz (el piloto se enciende con CSS), el directo se calla al sonar y el programa se pausa si el oyente pone el directo, error con permiso → una vez sin `crossorigin`, cinta como la de la ficha (salta al soltar).
- Vúmetros: bucle `requestAnimationFrame` solo mientras suena o caen: `niveles()` → `fraccionDeNivel` → `caerNivel` → `ledsDeNivel` → clase `on` en los `[data-led]`.
- «Abrir la ficha»: si hay algo cargado, guarda `crearRelevo(id, currentTime, !paused, Date.now())` en `sessionStorage` y deja que el enlace navegue.
- `astro:before-swap`: pausa, suelta la radio, cancela el bucle y cierra el medidor.
- Textos siempre con `textContent`.

- [ ] **Step 4: Ver que pasan y probarlo en el navegador**

Run: `node --test scripts/probar-archivo-sonoro.mjs && npm run -s test:unidades 2>&1 | tail -3 && npx astro check 2>&1 | tail -2 && npx oxlint src | tail -2`
Expected: en verde.

Navegador contra el WordPress de mentira; `/podcast-download/**` respondido por la prueba con un audio generado (con y sin `Access-Control-Allow-Origin`), nunca pedido de verdad:
- pulsar el 16-dic: reloj `MIÉ 16 DIC 2026`, informativo desactivado «ese día no hubo», agenda activa; no se pide audio;
- `#2026-12-02`: tres cartuchos; `#2026-12-01`: el informativo subido el 2-dic;
- pulsar un cartucho: se pide `/podcast-download/<id>/<slug>.mp3`, suena, piloto encendido, LED encendidos (con CORS) o quietos (sin CORS, sonando igual);
- pulsar el directo de la barra: el programa se pausa;
- cambiar de mes y de día mientras suena: sigue sonando;
- «Abrir la ficha» a los ~10 s: la ficha arranca por ese segundo; volver atrás: un solo audio y un clic hace una sola cosa;
- flechas en el dial; 360 px sin desbordar.
Expected: todo así; capturas en el scratchpad.

- [ ] **Step 5: Commit** — `git commit -m "Archivo sonoro: los días se ponen en la cabina y los cartuchos suenan"`

### Task 5: Desplegar y comprobar en la web

**Files:** ninguno nuevo (memoria y `graphify update .` aparte).

- [ ] **Step 1:** `git push` a `wordpress-sin-cabeza` y a `main`; despliegue por la API de Coolify; esperar `finished`.
- [ ] **Step 2:** Comprobar en producción con Chrome, bloqueando `/api/stats/**`, `cloudflareinsights.com` y `/podcast-download/**` (abortado: nunca llega a cms): `/podcast` con 22 meses y diciembre a la vista; `/podcast#2026-12-01` con el informativo del 1; la ficha `/podcast/informativo-01-12-2026` dice «martes, 1 de diciembre de 2026» y sus migas llevan a `/podcast#2026-12-01`; 360, 390, 1280 y 1920 sin desbordar; raíles a 1280; el registro de la web sin errores.
Expected: todo así.
- [ ] **Step 3:** `graphify update .`; anotar en la memoria del proyecto.
