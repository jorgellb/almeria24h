# Hooks de git versionados

Aquí viven los hooks de graphify, que reconstruyen el grafo de conocimiento
(`graphify-out/`) después de cada commit y al cambiar de rama.

## Por qué están aquí y no en `.git/hooks/`

`.git/hooks/` **no se clona**. Estuvieron ahí desde que se instaló graphify, y
funcionaban perfectamente en el portátil donde se instalaron —y sólo ahí—. En
cualquier clon nuevo, tuyo o de un agente, no había hook: el grafo se quedaba
congelado en la versión que trajera el clon y nadie se enteraba, porque un hook
que no existe no falla, simplemente no pasa nada. El grafo respondía con
seguridad sobre un código que ya no era el del repositorio.

Con los hooks versionados y `core.hooksPath` apuntando aquí, el mismo hook viaja
con el repositorio.

## Cómo se activa

`core.hooksPath` es configuración **local**, así que tampoco se clona: apuntarlo
a mano en cada clon sería el mismo problema con otro nombre. Lo resuelve el
script `prepare` de `package.json`, que npm ejecuta solo al terminar
`npm install` / `npm ci`:

```
git config core.hooksPath .githooks
```

Como en un clon nuevo lo primero que se hace es instalar dependencias, los hooks
quedan activos sin que nadie tenga que acordarse de nada.

Ese `prepare` va escrito en línea con `node -e` y envuelto en un `try/catch` que
se traga cualquier error, por dos razones que no son teóricas:

- **En Docker no hay repositorio ni git.** El `Dockerfile` hace `npm ci` en la
  etapa de construcción, donde `git` no está instalado y `.git/` no se ha
  copiado. Sin el `catch`, el `prepare` tumbaría la imagen de Coolify.
- **En Docker el código aún no está.** `npm ci` corre *antes* de `COPY . .`, así
  que un `prepare` que llamara a un fichero de `scripts/` fallaría con «cannot
  find module» antes incluso de llegar a git. Por eso el comando es
  autocontenido y no depende de ningún fichero del repositorio.

Para comprobar que está activo:

```
git config --get core.hooksPath     # debe decir .githooks
```

## Qué hacen (y qué no cuestan)

Ambos llaman a `graphify.watch._rebuild_code`, que es extracción **AST pura, sin
LLM**: reconstruir el grafo entero tarda unos segundos y cuesta **cero tokens**.
Lo que sí gastaría tokens es la extracción semántica (documentos e imágenes) y
`graphify label`, y ninguna de las dos la disparan estos hooks.

El `post-commit` se aparta solo durante rebase, merge y cherry-pick, para no
bloquear un `--continue` con cambios sin registrar, y lanza la reconstrucción en
segundo plano para que `git commit` vuelva enseguida. Deja rastro en:

```
~/.cache/graphify-rebuild.log
```

Ese log es el sitio donde mirar si sospechas que el grafo se ha quedado atrás:
el hook no interrumpe el commit pase lo que pase, así que un fallo suyo sólo se
ve ahí.

## La variable `_PINNED`

Viene vacía a propósito. Graphify la escribe con la ruta absoluta del intérprete
de Python de la máquina donde se instaló, y eso, en un fichero versionado de un
repositorio público, filtra la ruta personal de quien lo instaló y además obliga
a las demás máquinas a arrancar un intérprete que no existe.

No hace falta: el hook prueba otras cuatro vías para encontrar Python, y la
primera de ellas lee `graphify-out/.graphify_python`, que graphify mantiene por
máquina y no se versiona. Si alguna vez ninguna funciona, el hook lo dice por
`stderr` y sale sin romper el commit.

## Si tocas estos ficheros

Un `graphify hook install` los reescribe **en `.git/hooks/`**, que ahora está
fuera de juego porque manda `core.hooksPath`. Si actualizas graphify y quieres
sus hooks nuevos, hay que copiarlos de vuelta aquí a mano, volver a vaciar
`_PINNED` y registrar el cambio.
