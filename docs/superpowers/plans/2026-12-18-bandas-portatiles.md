# Bandas de publicidad en portátiles: plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: superpowers:executing-plans (Jorge
> pidió «hazlo y despliégalo»: se ejecuta en esta sesión). Los pasos usan
> casillas (`- [ ]`).

**Objetivo:** desde 1.280 px se ven siempre las dos bandas laterales. Su ancho
es fluido entre 160 y 300 px, y la columna de la noticia queda en unos 880–895
px.

**Arquitectura:**
- Una clase común `con-bandas` sustituye al trío de utilidades del contenedor
  en las 11 plantillas.
- Esa clase define `--banda`, el ancho de cada raíl, con un `clamp()` entre
  1.280 y 1.599 px.
- El raíl (`.banda-anuncios`) y sus huecos (`.hueco-anuncio`) toman las
  medidas de esa variable, en vez del atributo `style`.
- El raíl derecho deja de acoger los huecos `izq-*`.

**Tecnología:** Astro 7, React (`AdRail.tsx`), Tailwind v4 + `src/styles/global.css`.

**Diseño:** `docs/superpowers/specs/2026-12-18-bandas-portatiles-design.md`

## Restricciones globales

- **Cortes:**
  - raíles: `hidden min-[1280px]:block` los dos;
  - intercalado: `min-[1280px]:hidden`, sin cambios.
- **Ancho de banda:**
  - por debajo de 1.280: 300 px; solo afecta al intercalado, que sigue a
    300×600;
  - de 1.280 a 1.599: `clamp(160px, calc((100vw - 15px - 2rem - 2rem - 880px) / 2), 300px)`,
    con margen lateral y hueco de 1rem;
  - desde 1.600: 300 px, con margen lateral y hueco de 1,5rem, como hoy.
- Cada hueco mide `var(--banda)` de ancho y el doble de alto.
- Nada de `min-[1600px]` en `AdRail.tsx`, ni bloque `acogidos`.
- Las estadísticas no se tocan.
- Las capturas de comprobación bloquean `**/api/stats/**`.
- Los comentarios van en español y explican el porqué con la fecha (estilo
  del repositorio).

## Puntos de atención

1. **Intercalado por debajo de 1.280:** el hueco sigue a 300×600 exactos. Lo
   comprueba la prueba de `.hueco-anuncio`, que mide 300×600 fuera de una
   banda.
2. **Portada (`MainApp.tsx`):** su contenedor lleva además `flex-1`. Hay que
   conservarlo junto a `con-bandas`.
3. **Ningún anuncio sale dos veces a ningún ancho:** el izquierdo ya no se
   pinta en el derecho. Lo comprueba la prueba del HTML del raíl derecho.
4. **Un raíl sin campañas** se retira, como hoy (`return null`), y la columna
   ocupa su sitio.
5. **Las creatividades de vídeo y YouTube** encogen igual que las imágenes
   (`w-full h-full`). Se mira en las capturas finales.

---

### Task 1: raíles desde 1.280 con ancho fluido

**Ficheros:**
- Modificar: `src/styles/global.css` (bloque nuevo en `@layer components`)
- Modificar: `src/components/AdRail.tsx`:
  - `VISIBILITY`;
  - quitar `acogidos`;
  - `<aside>` con `banda-anuncios` y sin `style`;
  - `AdUnit` con `hueco-anuncio` y sin `style`;
  - comentarios de cabecera y de `AdInlineTodos`.
- Modificar el contenedor `flex justify-center gap-6 px-0 min-[1280px]:px-6`
  por `con-bandas` en:
  - `src/components/MainApp.tsx` (que conserva `flex-1`);
  - `src/pages/agenda.astro`;
  - `src/pages/autor/index.astro`;
  - `src/pages/autor/[slug].astro`;
  - `src/pages/entrada/[slug].astro`;
  - `src/pages/pagina/[slug].astro`;
  - `src/pages/podcast/index.astro`;
  - `src/pages/podcast/[slug].astro`;
  - `src/pages/seccion/[slug].astro`;
  - `src/pages/tema/[slug].astro`;
  - `src/pages/tiempo.astro`.
- Modificar: `src/components/EscaparateComercialVera.tsx`, en el comentario
  de los cortes de 1.280 y 1.600.
- Prueba: `scripts/probar-anuncios-web.mjs`.

**Interfaces:**
- Produce estas clases CSS: `.con-bandas` (contenedor), `.banda-anuncios`
  (aside) y `.hueco-anuncio` (cada hueco). También la variable `--banda`.

- [ ] **Paso 1: cambiar las pruebas a la regla nueva**

  En `scripts/probar-anuncios-web.mjs`:
  - «mientras llega la lista…»: `assert.match(html, /<aside class="[^"]*\bbanda-anuncios\b/)`
    y `assert.doesNotMatch(html, /style=/)`.
  - Sustituir «el carril derecho aparece a 1.280 px, el izquierdo a 1.600…» por
    «los dos carriles aparecen a 1.280 px y nada sale dos veces»:
    - `derecho` e `izquierdo` casan con `/<aside class="hidden min-\[1280px\]:block\b/`;
    - el fuente no contiene `min-[1600px]`, ni `acogidos`, ni `min-[1800px]`;
    - `INLINE_VISIBILITY` sigue siendo `'min-[1280px]:hidden'`;
    - con los anuncios de prueba que ya monta el fichero, el HTML del derecho
      no contiene ningún `data-ad-slot="izq-`;
    - las 11 plantillas contienen `con-bandas` y no contienen
      `justify-center gap-6 px-0 min-[1280px]:px-6` ni `min-[1400px]`.
  - Prueba nueva «la banda se estrecha entre 1.280 y 1.599 y vuelve a 300 desde
    1.600». Lee `global.css` y comprueba:
    - que contiene `clamp(160px, calc((100vw - 15px - 2rem - 2rem - 880px) / 2), 300px)`;
    - que hay un `@media (min-width: 1600px)` con `--banda: 300px`;
    - que hay `.banda-anuncios .hueco-anuncio` con `height: calc(var(--banda) * 2)`;
    - y que `.hueco-anuncio` vale `width: 300px; height: 600px` fuera de la
      banda.
  - Ampliar `paginas` en «en todas las páginas, los dos carriles van antes de
    la columna» a las 11 plantillas.

- [ ] **Paso 2: comprobar que fallan**

  Ejecutar `node --test scripts/probar-anuncios-web.mjs`.

  Esperado: fallan las pruebas nuevas o cambiadas, porque siguen los cortes de
  1.600, el bloque `acogidos`, el `style` y faltan las clases.

- [ ] **Paso 3: CSS, `AdRail.tsx` y las 11 plantillas**

  Hacer en esos ficheros los cambios de la lista de arriba, con los valores de
  las restricciones globales.

  Con `--banda` en `.con-bandas`, el `<aside>` y sus huecos la heredan.
  `.con-bandas` lleva:
  - `display: flex`;
  - `justify-content: center`;
  - el `gap` y el `padding-inline` de cada tramo: 1,5rem con margen 0 por
    debajo de 1.280; 1rem de 1.280 a 1.599; 1,5rem desde 1.600.

- [ ] **Paso 4: pruebas en verde**

  Ejecutar `npm run -s test:unidades && npx oxlint src && npx astro check`.

  Esperado: las pruebas en `fail 0` y 0 errores en las dos comprobaciones.

- [ ] **Paso 5: commit**

  Hacer el commit con el mensaje en español y las dos líneas de atribución de
  la sesión.

### Task 2: desplegar y comprobar en la web real

- [ ] **Paso 1: subir y desplegar**
  - Subir `wordpress-sin-cabeza` y `wordpress-sin-cabeza:main`.
  - Lanzar el despliegue: `POST deploy?uuid=p3u1fywclwef9h8pgj98yhtu&force=false`.
  - Esperar a que el estado del despliegue sea `finished`.
- [ ] **Paso 2: capturas sin maqueta inyectada**
  - Usar `capturar.mjs` del scratchpad sin la hoja de estilos de la maqueta.
  - Bloquear `/api/stats/`.
  - Páginas: portada, una noticia, una sección y `/podcast`.
  - Anchos: 1.280, 1.366, 1.440, 1.536, 1.600 y 1.100.
  - Esperado:
    - a 1.280: dos raíles de unos 160 px y la columna en unos 880–895 px;
    - a 1.600: dos raíles de 300 px;
    - a 1.100: ningún raíl y el intercalado presente;
    - ningún hueco repetido en la misma página.
- [ ] **Paso 3:** revisar el registro de la web de los últimos 5 minutos,
  buscando «error». Esperado: nada nuevo.
- [ ] **Paso 4:** ejecutar `graphify update .` y anotar en la memoria del
  proyecto el corte nuevo y el commit.
