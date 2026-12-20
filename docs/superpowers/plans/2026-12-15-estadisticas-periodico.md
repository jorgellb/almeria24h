# Estadísticas «Periódico» — plan de trabajo

> **Para quien lo ejecute:** SUB-SKILL OBLIGATORIA: superpowers:executing-plans (Jorge pidió «no pares
> hasta terminar»: ejecución directa, sin pausas entre tareas) o superpowers:subagent-driven-development.
> Los pasos usan casillas (`- [ ]`).

**Objetivo:** sustituir la pantalla «Estadísticas» del gestor por una pantalla React con el estilo
«Periódico» que enseñe todo lo que se recoge, comparado con el periodo anterior, y dejar el front
listo para recibir lugar, sección e IP reales detrás de Cloudflare.

**Arquitectura:** el plugin `almanzora-astro` calcula un informe ampliado (PHP, guardado 10 min) y lo
sirve por `GET /almanzora/v1/estadisticas/informe`. Una pantalla JSX compilada con esbuild contra el
React de WordPress (`wp.element`) lo pinta con SVG hecho a mano; la lógica sin pantalla va en un
módulo puro probado con `node --test`. En el front (Astro) cambian `origenDe`, `geoDe`, la lectura de
la sección y las páginas legales.

**Tecnología:** PHP 8 / WordPress (`$wpdb`, MariaDB 12.3), JSX + esbuild 0.28 (ya en el proyecto),
`node --test` con Node 26, Astro (front), Chrome sin ventana para fotos.

**Diseño:** `docs/superpowers/specs/2026-12-15-estadisticas-periodico-design.md` (b1de344). Manda el
diseño; este plan lo argumenta. Muestra visual de referencia: `.superpowers/brainstorm/*/content/estilo-visual-v2.html`
(estilo A) y su generador `/tmp/claude-1000/s/472315456110/scratchpad/estadisticas/muestras.py`.

## Restricciones globales

- Todo el texto en español. Números `es-ES` **con punto de miles siempre** (`4.820`, no `4820`), coma
  decimal, espacio duro (`\u00a0`) antes de `%`.
- Sin dependencias nuevas: React de WordPress, esbuild ya instalado, SVG a mano. Nada de librerías de
  gráficos.
- La pantalla no pide nada fuera de cms: fuentes woff2 dentro del plugin (licencia OFL, con su
  `OFL.txt`); ninguna `https://` en el CSS ni en el JS compilado.
- Colores: crema `#f8f7f4`, tinta `#18181b`, azul `#005ac0`, azul claro de barras `#9ec0ea`, filetes
  `#d4d0c8` y `#e4e1da`, sube `#15803d`, baja `#b91c1c`. Letras: Playfair Display 700 (y 700 cursiva),
  Inter 400/600, IBM Plex Mono 400/500.
- Permiso de pantalla y API: `edit_others_posts`. Periodos: `RANGOS_ESTADISTICAS = [7, 30, 90, 365]`.
- El periodo son N días completos **que acaban ayer** (Madrid). Caché del informe: 10 min por periodo y
  día (`informe_guardado`).
- Privacidad: sin datos nuevos de la persona salvo región y ciudad (solo nombre). Las páginas legales lo
  dicen en el mismo despliegue.
- Las pruebas de cms no dejan filas: `START TRANSACTION` … `ROLLBACK` dentro de `wp eval`, como las de hoy.
- Antes de levantar contenedores o compilar Astro en local: `cd ~/Documentos/oveja-bohemia && gh run list
  --branch main --status in_progress --json databaseId --jq length` debe dar `0`.
- Commits con la identidad del último commit y las dos líneas finales de siempre (`Co-Authored-By` y
  `Claude-Session`). Subir y desplegar cms y la web de prueba no necesita permiso por paso.

## El contrato del informe (PHP → JSX)

`GET /almanzora/v1/estadisticas/informe?dias=N` (y `informe_estadisticas(int $dias, string $hoy)`)
devuelve exactamente esto. `Reparto` es la forma común de todos los repartos:

```ts
type Reparto = { total: number; sinDato: number; filas: { etiqueta: string; valor: number }[] };
// total = suma de las filas CON dato (todas, no solo las listadas); sinDato = NULL o ''.
// filas: de mayor a menor valor, empate por etiqueta; como mucho el tope indicado.

type Resumen = {
  visitas: number; visitantes: number; sesiones: number;
  segundosLectura: number;   // AVG(NULLIF(visitas.segundos,0)), entero
  profundidad: number | null; // AVG(NULLIF(visitas.profundidad,0)), entero 0-100; null si no se midió (17-dic)
  segundosSesion: number;    // AVG(NULLIF(sesiones.segundos,0)), entero
  paginasPorSesion: number;  // AVG(sesiones.paginas), 2 decimales
  rebote: number;            // AVG(sesiones.paginas = 1), 4 decimales, 0-1
};

type Informe = {
  dias: 7 | 30 | 90 | 365;
  desde: string; hasta: string;                    // 'Y-m-d'; hasta = ayer
  anterior: { desde: string; hasta: string; comparable: boolean };
  generado: string;                                // 'H:i' de Madrid
  hoy: { fecha: string; visitas: number; visitantes: number; sesiones: number };
  resumen: Resumen;
  resumenAnterior: Resumen | null;                 // null si !comparable
  serie: { fecha: string; visitas: number; visitantes: number; sesiones: number }[];  // N días seguidos
  serieAnterior: { fecha: string; visitas: number }[] | null;                         // N, alineada por índice
  pico: { fecha: string; visitas: number; titulo: string | null; ruta: string | null } | null;
  paginas: { ruta: string; titulo: string | null; seccion: string; visitas: number;
             segundosMedia: number; profundidadMedia: number | null }[];   // ≤25, solo noticias
  secciones: Reparto;      // ≤15, visitas con sección
  procedencias: Reparto;   // ≤8, sesiones.referente_tipo
  referentes: Reparto;     // ≤15, sesiones.referente
  campanas: { fuente: string; medio: string | null; campana: string | null; sesiones: number }[];  // ≤15
  horas: number[];         // 24 valores, vistas por hora DE MADRID
  paises: Reparto; regiones: Reparto; ciudades: Reparto;            // ≤15 cada uno
  dispositivos: Reparto;   // sin tope; etiquetas guardadas: 'Móvil' | 'Tablet' | 'Escritorio'
  navegadores: Reparto; sistemas: Reparto; idiomas: Reparto;        // ≤10 cada uno
  anunciantes: { anunciante: string; impresiones: number; clics: number; ctr: number }[];
  huecos: { hueco: string; anunciante: string; impresiones: number; clics: number; ctr: number }[];
};
```

Reglas que fija el diseño:

- **Noticia** = visita con `seccion` no vacía. Solo noticias en `paginas`, `secciones` y `pico`.
- **Comparable** = `MIN(fecha)` de `visitas` ≤ `anterior.desde` **y** `anterior.desde` ≥ `$hoy − DIAS_VISITAS`.
  Así 365 días nunca compara (haría falta guardar 730).
- **Hora de Madrid:** se agrupa por `DATE(creada_en)` y `HOUR(creada_en)` (UTC) y PHP pasa cada par a la
  hora local con `wp_timezone()`. Nada de `CONVERT_TZ` (MariaDB del contenedor no trae zonas).
- **Pico:** el día de `serie` con más visitas (empate: el más reciente); `null` si todo es 0. Su noticia
  más leída se busca solo para ese día.

## Repaso: lo que más fácil muerde y ninguna prueba cubre sin pedirlo

1. **Periodo sin datos** (web recién estrenada el día D, o un hueco de días): cada bloque dice
   «Todavía no hay datos», el gráfico queda plano en cero y no aparece `NaN` ni `Infinity`. → Tarea 2
   (`trazado` con máximo 0) y Tarea 3 (pantalla con informe vacío).
2. **Textos ajenos largos o con marcado** (titulares de 300 caracteres, anunciantes con `<b>` o comillas):
   se cortan con elipsis y salen escapados. → Tarea 3.
3. **La API falla** (sesión caducada, 403, cms lento): mensaje y botón «Volver a intentarlo», nunca una
   pantalla en blanco. → Tarea 3 (estado de error).
4. **Cambio de hora** (último domingo de marzo y de octubre): la serie no repite ni pierde días y las
   horas caen donde tocan. → Tarea 5.
5. **365 puntos y pantalla de móvil**: el gráfico se recorre con el teclado sin salirse y la pantalla
   pasa a una columna. → Tarea 2 (`moverIndice`) y Tarea 4 (foto a 375 px con 365 días).

---

## Ficheros

| Fichero | Qué hace |
|---|---|
| `src/lib/limitador.ts` | `origenDe`: IP real tras Cloudflare. |
| `src/lib/cloudflare.ts` (nuevo) | Rangos de Cloudflare y `esDeCloudflare(ip)`. |
| `src/lib/stats/agente.ts` | `geoDe`: cabeceras `cf-*` y de Vercel. |
| `src/components/Analitica.astro` | La sección se lee también de `article:section`. |
| `src/pages/legal/politica-privacidad.astro`, `politica-de-cookies.astro` | Región y ciudad. |
| `scripts/probar-visitante.mjs` (nuevo) | Unidades de `origenDe` y `geoDe`. |
| `wordpress/estadisticas-panel/logica.js` (nuevo) | Formatos, variaciones, trazados, horas punta, textos. |
| `wordpress/estadisticas-panel/*.jsx` (nuevos) | `index`, `App`, `Pantalla` y un componente por bloque. |
| `wordpress/estadisticas-panel/estilos.css` (nuevo) | El estilo «Periódico», con `@font-face`. |
| `wordpress/almanzora-astro/fuentes/` (nuevo) | woff2 latinos + `OFL.txt`. |
| `scripts/compilar-estadisticas.mjs` (nuevo) | Compila a `build/estadisticas.js` y `.css`. |
| `scripts/fixtures/informe-estadisticas.mjs` (nuevo) | `informeEjemplo(cambios)`: datos de ejemplo. |
| `scripts/probar-estadisticas-panel.mjs` (nuevo) | Lógica + componentes pintados en servidor. |
| `scripts/banco-estadisticas.mjs` (nuevo) | Banco local y fotos con Chrome sin ventana. |
| `wordpress/almanzora-astro/inc/estadisticas-informe.php` (nuevo) | El informe ampliado y su caché. |
| `wordpress/almanzora-astro/inc/estadisticas-panel.php` | Menú, carcasa, carga del JS, API GET y CSV. |
| `wordpress/almanzora-astro/almanzora-astro.php` | `require_once` del informe. |
| `wordpress/cms/desplegar.sh`, `package.json` | `build:estadisticas` antes de copiar; pruebas en `test:unidades`. |
| `scripts/probar-cms.mjs`, `scripts/probar-frente.mjs` | Pruebas de cms y del front en vivo. |

---

### Task 1 (Tarea 1): el front deja pasar lugar, sección e IP reales

**Ficheros:** crear `src/lib/cloudflare.ts`, `scripts/probar-visitante.mjs`; cambiar
`src/lib/limitador.ts:52-72`, `src/lib/stats/agente.ts` (`geoDe`), `src/components/Analitica.astro:131`,
las dos páginas legales, `package.json` (`test:unidades`).

**Interfaces:**
- Produce: `esDeCloudflare(ip: string): boolean` y `RANGOS_CLOUDFLARE: readonly string[]` en
  `src/lib/cloudflare.ts`; `origenDe(cabeceras: Headers): string` y `geoDe(cabeceras: Headers): { pais:
  string | null; region: string | null; ciudad: string | null }` con la misma firma de hoy.

- [ ] **Paso 1: bajar la lista vigente** de `https://www.cloudflare.com/ips-v4` y `/ips-v6` y copiarla en
  `RANGOS_CLOUDFLARE` con la fecha en un comentario. `esDeCloudflare` usa `net.BlockList` de Node
  (`addSubnet`), acepta `::ffff:a.b.c.d` como IPv4 y devuelve `false` para lo que no es IP.

- [ ] **Paso 2: escribir las pruebas que fallan** en `scripts/probar-visitante.mjs`:

```js
const h = (o) => new Headers(o);
test('sin Cloudflare manda el último salto, como hoy', () => {
  assert.equal(origenDe(h({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9' })), '203.0.113.9');
  assert.equal(origenDe(h({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9', 'cf-connecting-ip': '9.9.9.9' })), '203.0.113.9');
});
test('si el último salto es de Cloudflare manda CF-Connecting-IP', () => {
  assert.equal(origenDe(h({ 'x-forwarded-for': '198.51.100.7, 162.158.1.1', 'cf-connecting-ip': '198.51.100.7' })), '198.51.100.7');
  assert.equal(origenDe(h({ 'x-forwarded-for': '2a06:98c0::1', 'cf-connecting-ip': '2001:db8::5' })), '2001:db8::5');
});
test('una CF-Connecting-IP que no es IP no cuela', () => {
  assert.equal(origenDe(h({ 'x-forwarded-for': '162.158.1.1', 'cf-connecting-ip': 'hola' })), '162.158.1.1');
});
test('sin cabeceras', () => assert.equal(origenDe(h({})), 'desconocido'));
test('geoDe lee Cloudflare, descodifica y descarta XX y T1', () => {
  assert.deepEqual(geoDe(h({ 'cf-ipcountry': 'ES', 'cf-region': 'Andalusia', 'cf-ipcity': 'Hu%C3%A9rcal-Overa' })),
    { pais: 'ES', region: 'Andalusia', ciudad: 'Huércal-Overa' });
  assert.equal(geoDe(h({ 'cf-ipcountry': 'XX' })).pais, null);
  assert.equal(geoDe(h({ 'cf-ipcountry': 'T1' })).pais, null);
});
test('geoDe sigue aceptando las de Vercel', () => {
  assert.deepEqual(geoDe(h({ 'x-vercel-ip-country': 'FR', 'x-vercel-ip-city': 'Paris' })), { pais: 'FR', region: null, ciudad: 'Paris' });
});
```

- [ ] **Paso 3:** `node --test scripts/probar-visitante.mjs` → FALLA (Cloudflare no se reconoce, `cf-*` se ignora).
- [ ] **Paso 4: implementar** `esDeCloudflare`, `origenDe` (si el salto elegido es de Cloudflare y
  `cf-connecting-ip` es IP válida, esa; si no, como hoy) y `geoDe` (`cf-*` primero, Vercel después).
  Antes, mirar en la documentación de Cloudflare (herramienta de docs) si `cf-ipcity`/`cf-region` llegan
  codificados; `decodificar` se queda igual.
- [ ] **Paso 5:** `node --test scripts/probar-visitante.mjs` → PASA; añadirlo a `test:unidades`;
  `npm run -s test:unidades` → todo PASA.
- [ ] **Paso 6: sección y textos legales.** En `Analitica.astro`, `se:` lee `meta[name="seccion"]` y, si
  no hay, `meta[property="article:section"]` (que ya pone `src/pages/entrada/[slug].astro:185`). En las
  dos páginas legales, donde dice que la IP sirve para deducir el país: «el país y, de forma aproximada,
  la región y la ciudad»; y en la lista de lo que se guarda, «el país, la región y la ciudad aproximadas».
  En `scripts/probar-frente.mjs`, prueba nueva `'la noticia declara su sección y la analítica la lee'`
  (una noticia de la portada lleva `<meta property="article:section"` y el HTML contiene
  `meta[property="article:section"]`) y `'las páginas legales dicen región y ciudad'` (las dos contienen
  `la región y la ciudad`). Se ejecutan en la Tarea 7, tras desplegar.
- [ ] **Paso 7: comprobar y guardar.** `npx astro check` sin errores nuevos; commit
  `feat: IP real tras Cloudflare, lugar de Cloudflare y sección de la noticia en las estadísticas`.

### Task 2 (Tarea 2): la lógica de la pantalla

**Ficheros:** crear `wordpress/estadisticas-panel/logica.js`, `scripts/probar-estadisticas-panel.mjs`;
añadir este último a `test:unidades`.

**Interfaces (todas exportadas de `logica.js`, puras):**
- `numero(n: number, decimales = 0): string` — `es-ES`, `useGrouping: 'always'`.
- `porcentaje(fraccion: number, decimales = 0): string` — `0.6412 → '64\u00a0%'`.
- `duracion(segundos: number): string` — `167 → '2:47'`, `3725 → '1:02:05'`, `0 → '0:00'`.
- `fechaCorta(ymd) → '7 dic'`, `fechaLarga(ymd) → 'domingo 7 dic'`, `rango(desde, hasta) → '15 nov – 14 dic'`
  (con año solo si `desde` y `hasta` son de años distintos: `'20 dic 2026 – 3 ene 2027'`). Fechas leídas a
  mediodía UTC.
- `variacion(actual, anterior, { bajarEsBueno = false, puntos = false, escala = 1 } = {}): { texto: string; tono: 'bien' | 'mal' | 'igual' | 'neutro' }`
  — con `puntos`, la diferencia es `(actual − anterior) × escala` redondeada (`escala: 100` para el rebote, que va de 0 a 1).
- `trazado(valores: number[], { ancho, alto, maximo }): string` y `area(valores, opciones): string`.
- `maximoComun(...series: number[][]): number` — el mayor valor, como mínimo 1.
- `horasPunta(horas: number[], n = 3): number[]` — horas con valor > 0, de más a menos, empate la más temprana.
- `fraseHoras(horas): string | null`, `lineaPeriodo(informe): string`, `lineaHoy(informe): string`,
  `describirSerie(informe): string` (texto para lectores de pantalla).
- `moverIndice(i: number, tecla: string, n: number): number` — `ArrowLeft`/`ArrowRight`/`Home`/`End`, sin salirse.
- `anchoBarra(valor, maximo): number` — 0-100, `maximo 0 → 0`.
- `NOMBRE_DISPOSITIVO = { 'Móvil': 'Móvil', Escritorio: 'Ordenador', Tablet: 'Tableta' }`.

- [ ] **Paso 1: escribir las pruebas que fallan** (además de una por cada ejemplo de arriba):

```js
test('números con punto de miles siempre', () => {
  assert.equal(numero(4820), '4.820'); assert.equal(numero(47012), '47.012'); assert.equal(numero(2.456, 2), '2,46');
});
test('variaciones', () => {
  assert.deepEqual(variacion(112.4, 100), { texto: '▲\u00a012,4\u00a0%', tono: 'bien' });
  assert.deepEqual(variacion(97, 100), { texto: '▼\u00a03,0\u00a0%', tono: 'mal' });
  assert.deepEqual(variacion(0.30, 0.35, { bajarEsBueno: true, puntos: true, escala: 100 }), { texto: '▼\u00a05\u00a0pts', tono: 'bien' });
  assert.deepEqual(variacion(64, 62, { puntos: true }), { texto: '▲\u00a02\u00a0pts', tono: 'bien' });
  assert.deepEqual(variacion(100, 100), { texto: '=', tono: 'igual' });
  assert.deepEqual(variacion(5, 0), { texto: 'antes 0', tono: 'neutro' });
  assert.deepEqual(variacion(5, null), { texto: '', tono: 'neutro' });
});
test('trazados con el eje en cero', () => {
  assert.equal(trazado([0, 5, 10], { ancho: 100, alto: 50, maximo: 10 }), 'M0,50 L50,25 L100,0');
  assert.equal(area([0, 5, 10], { ancho: 100, alto: 50, maximo: 10 }), 'M0,50 L50,25 L100,0 L100,50 L0,50 Z');
  assert.equal(trazado([0, 0], { ancho: 100, alto: 50, maximo: maximoComun([0, 0]) }), 'M0,50 L100,50');
  assert.equal(trazado([7], { ancho: 100, alto: 50, maximo: 7 }), 'M50,0');
});
test('horas punta y su frase', () => {
  const h = Array(24).fill(0); h[21] = 90; h[8] = 70; h[9] = 70;
  assert.deepEqual(horasPunta(h), [21, 8, 9]);
  assert.equal(fraseHoras(h), 'Más lectores a las 21\u00a0h y a las 8\u00a0h.');
  assert.equal(fraseHoras(Array(24).fill(0)), null);
});
test('el teclado no se sale del gráfico', () => {
  assert.equal(moverIndice(0, 'ArrowLeft', 365), 0); assert.equal(moverIndice(364, 'ArrowRight', 365), 364);
  assert.equal(moverIndice(5, 'End', 365), 364); assert.equal(moverIndice(5, 'Home', 365), 0);
});
test('línea del periodo', () => {
  const base = { dias: 30, desde: '2026-11-15', hasta: '2026-12-14' };
  assert.equal(lineaPeriodo({ ...base, anterior: { comparable: true } }), '15 nov – 14 dic · frente a los 30 anteriores');
  assert.equal(lineaPeriodo({ ...base, anterior: { comparable: false } }), '15 nov – 14 dic · sin comparación todavía');
  assert.equal(lineaPeriodo({ dias: 365, desde: '2025-12-15', hasta: '2026-12-14', anterior: { comparable: false } }),
    '15 dic 2025 – 14 dic 2026 · sin comparación: los datos se guardan 400 días');
});
test('línea de hoy', () => {
  assert.equal(lineaHoy({ generado: '21:40', hoy: { visitas: 1234, visitantes: 456, sesiones: 300 } }),
    'Hoy, hasta las 21:40: 1.234 páginas vistas · 456 visitantes · 300 sesiones');
});
```

- [ ] **Paso 2:** `node --test scripts/probar-estadisticas-panel.mjs` → FALLA (no existe `logica.js`).
- [ ] **Paso 3: implementar `logica.js`.** Sin dependencias; coordenadas redondeadas a 1 decimal y sin
  ceros sobrantes (`25`, no `25.0`). `describirSerie` dice el periodo, el total de páginas vistas y el
  día más alto con su cifra.
- [ ] **Paso 4:** la misma orden → PASA; `npm run -s test:unidades` → todo PASA.
- [ ] **Paso 5: commit** `feat(estadísticas): lógica de la pantalla nueva`.

### Task 3 (Tarea 3): los componentes

**Ficheros:** crear en `wordpress/estadisticas-panel/`: `index.jsx`, `App.jsx`, `Pantalla.jsx`,
`Cabecera.jsx`, `Cifras.jsx`, `GraficoDias.jsx`, `MasLeido.jsx`, `Reparto.jsx`, `Campanas.jsx`,
`Horas.jsx`, `ConQueLeen.jsx`, `Publicidad.jsx`; crear `scripts/fixtures/informe-estadisticas.mjs`;
ampliar `scripts/probar-estadisticas-panel.mjs`.

**Interfaces:**
- Consume: `logica.js` (Tarea 2) y el contrato `Informe`.
- Produce: `Pantalla({ estado, informe, dias, alCambiarDias, alReintentar, csv })` donde
  `estado: 'cargando' | 'error' | 'listo'` y `csv: { url: string; nonce: string; hoy: string }`.
  `App` lee `csv` de los `data-csv-url`, `data-csv-nonce` y `data-hoy` de `#almanzora-estadisticas`, pide
  `wp.apiFetch({ path: '/almanzora/v1/estadisticas/informe?dias=' + dias })`, guarda `?dias=` en la
  dirección con `history.replaceState` y pasa todo a `Pantalla`. `informeEjemplo(cambios = {})` devuelve
  un `Informe` completo de 30 días (como el de la muestra) mezclado con `cambios`;
  `informeVacio(dias = 30)` uno con todo a cero y listas vacías.

Bloques en este orden (diseño, «Cómo se ve»): Cabecera, Cifras, Visitas por día, Lo más leído,
Secciones, De dónde llegan (procedencias + webs que enlazan), Campañas, A qué hora se lee, Dónde están
(países, regiones, ciudades), Con qué leen (dispositivos como tres cifras grandes; navegadores, sistemas
e idiomas en listas), Publicidad (anunciantes con barras de impresiones, huecos, formulario CSV con
`action=almanzora_csv_publicidad`, `_wpnonce`, `desde` = `informe.desde`, `hasta` = `csv.hoy`). Cada
gráfico es `<svg role="img" aria-labelledby>` con `<title>` y `<desc>`. Cada `Reparto` enseña valor y
porcentaje sobre `total`, y «N sin dato» si `sinDato > 0`. «Lo más leído» enseña 10 y un botón «Ver las 25».
El gráfico de días se recorre con el ratón y con el teclado (`tabIndex=0`, `moverIndice`) y enseña fecha
larga, páginas vistas, visitantes y sesiones. Textos fijos: bajo «Visitantes», «Se cuentan por día, sin
cookies.»; Campañas vacía, «Ninguna visita con etiquetas de campaña. Para medir un enlace, añádele
?utm_source=…&utm_medium=…&utm_campaign=… al compartirlo.»; Dónde están vacío, «Todavía no hay datos de
lugar: llegarán cuando la web esté detrás de Cloudflare.»

- [ ] **Paso 1: escribir las pruebas que fallan**, compilando cada componente con esbuild en memoria y
  `globalThis.wp = { element: React, apiFetch }` como `scripts/probar-publicidad-panel.mjs:25-39`:

```js
test('el informe de ejemplo enseña cabecera, cifras y bloques', async () => {
  const html = pintar(Pantalla, { estado: 'listo', informe: informeEjemplo(), dias: 30, csv });
  for (const t of ['ACTUALIDAD ALMANZORA · AUDIENCIA', 'Los últimos 30 días', '47.012', '▲\u00a012,4\u00a0%',
    'Visitas por día', 'Lo más leído', 'Secciones', 'De dónde llegan', 'Campañas', 'A qué hora se lee',
    'Dónde están', 'Con qué leen', 'Publicidad', 'Descargar CSV de publicidad', 'Hoy, hasta las'])
    assert.ok(html.includes(t), t);
  assert.ok(!/NaN|Infinity|undefined/.test(html));
});
test('sin comparación no hay flechas', async () => {
  const html = pintar(Pantalla, { estado: 'listo', informe: informeEjemplo({ anterior: { desde: '2026-10-16', hasta: '2026-11-14', comparable: false }, resumenAnterior: null, serieAnterior: null }), dias: 30, csv });
  assert.ok(html.includes('sin comparación todavía')); assert.ok(!/[▲▼]/.test(html));
});
test('un periodo vacío dice «Todavía no hay datos» en cada bloque y explica el lugar', async () => {
  const html = pintar(Pantalla, { estado: 'listo', informe: informeVacio(), dias: 30, csv });
  assert.ok((html.match(/Todavía no hay datos/g) ?? []).length >= 8);
  assert.ok(html.includes('llegarán cuando la web esté detrás de Cloudflare'));
  assert.ok(!/NaN|Infinity/.test(html));
});
test('los textos ajenos salen escapados', async () => {
  const largo = '<b>' + 'x'.repeat(300);
  const html = pintar(Pantalla, { estado: 'listo', informe: informeEjemplo({ paginas: [{ ruta: '/a/', titulo: largo, seccion: 'Sucesos', visitas: 3, segundosMedia: 10, profundidadMedia: 50 }] }), dias: 30, csv });
  assert.ok(html.includes('&lt;b&gt;')); assert.ok(!html.includes('<b>x'));
});
test('error con botón para reintentar y cargando', async () => {
  assert.ok(pintar(Pantalla, { estado: 'error', dias: 30, csv }).includes('Volver a intentarlo'));
  assert.ok(pintar(Pantalla, { estado: 'cargando', dias: 30, csv }).includes('Cargando las estadísticas'));
});
test('el CSV lleva su acción, su nonce y sus fechas', async () => {
  const html = pintar(Pantalla, { estado: 'listo', informe: informeEjemplo(), dias: 30, csv: { url: '/wp-admin/admin-post.php', nonce: 'abc', hoy: '2026-12-15' } });
  for (const t of ['value="almanzora_csv_publicidad"', 'name="_wpnonce" value="abc"', 'value="2026-11-15"', 'value="2026-12-15"']) assert.ok(html.includes(t), t);
});
test('móvil, ordenador y tableta con sus nombres y porcentajes', async () => {
  const html = pintar(Pantalla, { estado: 'listo', informe: informeEjemplo({ dispositivos: { total: 100, sinDato: 0, filas: [{ etiqueta: 'Móvil', valor: 71 }, { etiqueta: 'Escritorio', valor: 24 }, { etiqueta: 'Tablet', valor: 5 }] } }), dias: 30, csv });
  for (const t of ['Móvil', 'Ordenador', 'Tableta', '71\u00a0%', '24\u00a0%', '5\u00a0%']) assert.ok(html.includes(t), t);
});
```

- [ ] **Paso 2:** `node --test scripts/probar-estadisticas-panel.mjs` → FALLAN las nuevas.
- [ ] **Paso 3: implementar los componentes.** Clases CSS con prefijo `aa-est-`; nada de estilos en
  línea salvo anchos de barra y coordenadas. Títulos de noticia cortados con CSS (`-webkit-line-clamp: 2`).
- [ ] **Paso 4:** la misma orden → PASA; `npm run -s test:unidades` → todo PASA.
- [ ] **Paso 5: commit** `feat(estadísticas): componentes de la pantalla «Periódico»`.

### Task 4 (Tarea 4): estilo, fuentes, compilación y fotos

**Ficheros:** crear `wordpress/estadisticas-panel/estilos.css`, `wordpress/almanzora-astro/fuentes/`
(woff2 + `OFL.txt`), `scripts/compilar-estadisticas.mjs`, `scripts/banco-estadisticas.mjs`; cambiar
`package.json` (`"build:estadisticas": "node scripts/compilar-estadisticas.mjs"`), `wordpress/cms/desplegar.sh`
(`npm run --silent build:estadisticas` junto a la de publicidad).

**Interfaces:**
- Consume: `index.jsx` (Tarea 3), `informeEjemplo` (Tarea 3).
- Produce: `wordpress/almanzora-astro/build/estadisticas.js` y `build/estadisticas.css`. El CSS pide las
  fuentes como `url('../fuentes/<fichero>.woff2')` (esbuild con `external: ['*.woff2']`).

- [ ] **Paso 1: prueba que falla** en `scripts/probar-estadisticas-panel.mjs`:
  `'la compilación no pide nada fuera de cms'`: ejecuta el compilador, lee `build/estadisticas.js` y
  `.css`, y comprueba que no contienen `http://` ni `https://`, que el CSS tiene un `@font-face` por cada
  fichero de `fuentes/` y que todos esos ficheros existen. → FALLA (no hay compilador).
- [ ] **Paso 2: fuentes.** Bajar los woff2 del subconjunto latino de Google Fonts (Playfair Display 700
  normal y cursiva, Inter variable 400-600, IBM Plex Mono 400 y 500) y el texto OFL de cada una a
  `fuentes/`. Es la única descarga; la pantalla no vuelve a pedir nada fuera.
- [ ] **Paso 3: `compilar-estadisticas.mjs`** igual que `compilar-publicidad.mjs` (IIFE, es2020,
  minify, `tsconfigRaw: {}`, `jsxFactory: 'wp.element.createElement'`) con la entrada
  `wordpress/estadisticas-panel/index.jsx`. **`estilos.css`**: el aspecto de la muestra A (crema, filete
  negro de 3 px bajo la cabecera, filete fino bajo cada titular de bloque, sin sombras ni esquinas
  redondeadas), rejilla de dos columnas desde 960 px y una por debajo, todo dentro de `.aa-est`.
- [ ] **Paso 4:** `node --test scripts/probar-estadisticas-panel.mjs` → PASA.
- [ ] **Paso 5: banco y fotos.** `scripts/banco-estadisticas.mjs` compila una entrada que pone
  `globalThis.wp = { element: { ...React, createRoot }, apiFetch: async () => informe }` (React 19 de
  `node_modules`), escribe un HTML en el borrador con el CSS y las fuentes, y saca con
  `google-chrome --headless=new --screenshot` cuatro fotos: 1400 px y 375 px, con `informeEjemplo()` y
  con un informe de 365 días (`dias: 365`, serie de 365 puntos). Mirarlas una a una: nada solapado, nada
  cortado, el móvil en una columna, el rótulo del pico dentro del gráfico. Arreglar lo que se vea y
  repetir.
- [ ] **Paso 6: commit** `feat(estadísticas): estilo «Periódico», fuentes propias y compilación`.

### Task 5 (Tarea 5): el informe ampliado y la API en cms

**Ficheros:** crear `wordpress/almanzora-astro/inc/estadisticas-informe.php`; cambiar
`inc/estadisticas-panel.php` (quitar `informe_estadisticas`, `informe_guardado`, `ctr`, `tabla_recuento`,
`barra`, `tabla_publicidad` y la pantalla PHP), `almanzora-astro.php` (`require_once` del nuevo antes
del panel), `scripts/probar-cms.mjs` (adaptar las pruebas que leen el informe viejo y añadir las nuevas).

**Interfaces:**
- Consume: el contrato `Informe` (arriba).
- Produce (namespace `Almanzora\Astro`): `informe_estadisticas(int $dias, string $hoy): array`,
  `informe_guardado(int $dias, string $hoy): array` (transient `almanzora_informe2_{dias}_{hoy}`, 10 min),
  `periodo_estadisticas(int $dias, string $hoy): array` (`['desde','hasta','anterior_desde','anterior_hasta']`),
  `reparto(array $filas, int $tope): array` (forma `Reparto` desde filas `['etiqueta' => ?string, 'valor' => int]`),
  `horas_de_madrid(array $filas): array` (24 enteros desde filas `['dia','hora','n']` en UTC),
  `ctr(int, int): float` (igual que hoy). Ruta REST `GET almanzora/v1/estadisticas/informe` con `dias`
  (entero, por defecto 30) y permiso `current_user_can('edit_others_posts')`. La pantalla:
  `registrar_pantalla_estadisticas()` en `load-$pagina` encola `build/estadisticas.js` (deps
  `wp-element`, `wp-api-fetch`, versión `filemtime`) y su CSS, o avisa «Falta compilar la pantalla de
  estadísticas (npm run build:estadisticas)»; `pantalla_estadisticas()` pinta la carcasa
  `<div class="wrap"><div id="almanzora-estadisticas" data-csv-url data-csv-nonce data-hoy>Cargando las estadísticas…</div></div>`.

- [ ] **Paso 1: escribir las pruebas que fallan** en `scripts/probar-cms.mjs` (todas `{ skip: !SSH }`,
  con `START TRANSACTION`/`ROLLBACK`, días de 2030 sin tráfico real):

```js
test('informe 2: periodo hasta ayer, anterior comparable y forma completa', ...);
//   hoy '2030-06-16', dias 7 → desde '2030-06-09', hasta '2030-06-15', anterior 06-02..06-08, comparable true;
//   claves exactas del contrato (Object.keys ordenadas), serie y serieAnterior de 7, horas de 24.
test('informe 2: 365 días nunca compara y un periodo antes de los datos tampoco', ...);
//   dias 365 → comparable false, resumenAnterior null, serieAnterior null;
//   hoy = MIN(fecha) + 10 días, dias 7 → comparable false.
test('informe 2: solo noticias en lo más leído, secciones y pico', ...);
//   vistas a '/a/' con seccion 'Sucesos' (3), a '/' sin sección (5) el 2030-06-15 →
//   paginas = [{ruta:'/a/', seccion:'Sucesos', visitas:3, ...}], secciones = {total:3, sinDato:0, filas:[{Sucesos,3}]},
//   pico = {fecha:'2030-06-15', visitas:8, ruta:'/a/', titulo:...}.
test('informe 2: hora de Madrid en verano, en invierno y en el cambio de hora', ...);
//   vistas creadas a 10:00 UTC del 2030-06-15 → horas[12]; 10:00 UTC del 2030-12-15 → horas[11];
//   00:30 UTC del 2030-10-27 → horas[2] y 01:30 UTC del mismo día → horas[2];
//   la serie de 7 días que cruza el 2030-10-27 tiene 7 fechas seguidas y distintas.
test('informe 2: repartos con total, sin dato y tope', ...);
//   sesiones con pais 'ES'×2, 'FR'×1 y sin país ×2 → paises = {total:3, sinDato:2, filas:[ES 2, FR 1]};
//   dispositivos sin tope; 20 ciudades distintas → 15 filas y total 20.
test('informe 2: campañas y hoy', ...);
//   una sesión con utm_source 'boletin', utm_medium 'email', utm_campaign 'navidad' → campanas[0];
//   hoy cuenta solo la fecha de $hoy.
test('API del informe: sin sesión 401, sin permiso 403, con permiso 200 y forma', async () => { ... });
//   pedir('/wp-json/almanzora/v1/estadisticas/informe') → 401;
//   wp eval: wp_set_current_user(<un administrador>); rest_do_request(GET …?dias=7) → 200 y claves del contrato;
//   add_filter('user_has_cap', quitando edit_others_posts) → 403.
test('la pantalla carga su JS y su CSS', ...);
//   pedir('/wp-content/plugins/almanzora-astro/build/estadisticas.js') → 200; lo mismo con el .css y una fuente.
```

  Adaptar `'informe y CSV de estadísticas'`, `'el panel lista cada empresa de cada hueco'` e
  `'informe: se guarda diez minutos…'` al periodo que acaba ayer (llamar con `$hoy = '2030-06-16'`) y a la
  forma nueva (`resumen.segundosSesion`, `paginas` solo con sección).
- [ ] **Paso 2:** `wordpress/cms/desplegar.sh` (despliega lo de hoy) y
  `CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test --test-name-pattern="informe 2|API del informe|la pantalla carga" scripts/probar-cms.mjs`
  → FALLAN.
- [ ] **Paso 3: implementar** el informe, la API y la carcasa. Repartos por dimensión con
  `GROUP BY` sin `LIMIT` y corte en PHP (para `total`); `sinDato` = `NULL` o `''`.
- [ ] **Paso 4:** desplegar y la misma orden → PASA; después la batería entera en segundo plano
  (`CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`) → todo PASA.
- [ ] **Paso 5: commit** `feat(estadísticas): informe ampliado, API y pantalla nueva en el gestor`.

### Task 6 (Tarea 6): medir con la escala del periódico

**Ficheros:** crear `scripts/medir-informe.mjs`; cambiar `inc/estadisticas.php` (índices y `VERSION_BD`)
solo si la medida lo pide.

**Interfaces:**
- Consume: `informe_estadisticas` (Tarea 5).

- [ ] **Paso 1: sacar las consultas exactas** de cms: `wp eval` con `add_filter('query', …)` que las
  guarda mientras corre `informe_estadisticas(365, wp_date('Y-m-d'))`, y `SHOW CREATE TABLE` de
  `sesiones` y `visitas`. Solo lectura.
- [ ] **Paso 2: base local.** Con la CI de oveja en 0, `docker run` de `mariadb:12.3` en el borrador,
  las dos tablas tal cual y datos sintéticos con la secuencia de MariaDB: 520.000 visitas y 410.000
  sesiones repartidas en 400 días, 3.000 rutas, 15 secciones, 40 países, 300 ciudades, horas reales.
- [ ] **Paso 3: medir** con `scripts/medir-informe.mjs` (cada consulta 3 veces con `docker exec … mariadb`,
  la mediana) y sumar. **Criterio:** la suma para 365 días < 1 s. Si no llega: primero índices
  (p. ej. `fecha, seccion` o `fecha, ruta(191)` en `visitas`; `fecha, <dimensión>` en `sesiones`) o juntar
  dimensiones en una sola pasada; si aun así no, la tabla de totales por día del diseño. Cada cambio con
  su prueba en `probar-cms.mjs` (el índice existe; `VERSION_BD` sube) y desplegado.
- [ ] **Paso 4:** apuntar la medida final (antes y después) en el mensaje de commit; parar y retirar el
  contenedor local. Commit `perf(estadísticas): …` solo si hubo cambio; si no, la medida va al registro.

### Task 7 (Tarea 7): desplegar, comprobar en vivo y avisar

- [ ] **Paso 1:** subir la rama a GitHub (`wordpress-sin-cabeza` y `main`, avance rápido), redesplegar la
  web de prueba con `coolify_deploy.py` (túnel al 8000 y parado después) y `wordpress/cms/desplegar.sh`.
- [ ] **Paso 2:** comprobar en vivo, cada una con su salida leída:
  `FRENTE=https://almerianoticias24h.es CMS_IP=<IP-de-galeon> CMS_SSH=galeon node --test scripts/probar-frente.mjs`,
  `CMS_IP=<IP-de-galeon> CMS_SSH=galeon npm run test:cms`, `npm run -s test:unidades`, `npm run -s test:wordpress`,
  `TMPDIR=… FRENTE=https://almerianoticias24h.es npm run -s test:radio`. Todo PASA.
- [ ] **Paso 3:** actualizar la memoria (`migracion-wordpress-almanzora.md` y su línea de `MEMORY.md`).
- [ ] **Paso 4:** revisión final de toda la rama por un revisor nuevo (habilidad de ejecución); arreglar
  lo importante con prueba que falle antes; volver a desplegar si cambió algo.
- [ ] **Paso 5:** contar a Jorge qué hay, qué tiene que mirar él en el gestor (la pantalla en el
  ordenador y en el móvil) y lo que queda para el día D (activar «Add visitor location headers» en
  Cloudflare).
