---
title: Varios proyectos en una carpeta
description: Monorepos, workspaces y soluciones .NET: analiza una carpeta como un proyecto o como una solución con un informe por proyecto.
source: be722da6a807164b
---
La carpeta donde se ejecuta `qualis analyze` es el proyecto, y su `.qualis/` contiene el análisis de todo lo que hay dentro. Cuando esa carpeta contiene claramente varios proyectos, como un monorepo con workspaces o una solución .NET con varios `.csproj`, Qualis no decide por su cuenta si es un proyecto o una solución: lo pregunta una vez y guarda la respuesta en `qualis.config.json`, para que la pregunta no se repita y la CI haga lo mismo que el equipo del desarrollador.

## Cómo encuentra Qualis los proyectos

Antes de ejecutar ningún plugin, Qualis mira los manifiestos que hay bajo la carpeta, hasta 4 niveles. Se omiten los archivos ignorados por git, las carpetas ocultas y `node_modules`, `bin`, `obj`, `dist`, `build`, `out`, `coverage`, `target` y `vendor`. Una subcarpeta es un proyecto cuando tiene:

| Indicador | Notas |
|---|---|
| Una declaración de workspace en la raíz: `pnpm-workspace.yaml`, o `workspaces` en el `package.json` de la raíz (npm, Yarn, Bun) | Los proyectos JavaScript son exactamente los paquetes del workspace. |
| Un `package.json` con un `name` | Sin declaraciones de workspace. Los manifiestos de las carpetas `test`, `tests`, `__tests__` y `fixtures` son datos de prueba, no proyectos. |
| A `.csproj` | Cada `.csproj` es un proyecto; un `.sln` o `.slnx` no los agrupa, solo da el nombre predeterminado a la solución. Los proyectos de pruebas (`*.Tests.csproj`, `*.Test.csproj`, `<IsTestProject>true</IsTestProject>`) se muestran, pero no se seleccionan de forma predeterminada: sus informes de pruebas y cobertura pertenecen a los proyectos que prueban. |
| Un `qualis.config.json` o un `.qualis/report.json` | Alguien ya lo configuró o lo analizó por separado. |

La propia raíz nunca es uno de ellos, y un proyecto dentro de otro forma parte de este. Qualis pregunta cuando encuentra **al menos dos proyectos** que no sean de pruebas; una carpeta con un solo proyecto se analiza como antes.

## La pregunta

En un terminal, `qualis analyze` (y `qualis init`) muestran lo que encontraron y preguntan:

```text
$ qualis analyze
This folder contains 5 projects:
  packages/core               package.json       @gitcat/core
  packages/desktop            package.json       @gitcat/desktop
  packages/mcp-server         package.json       @gitcat/mcp-server
  packages/vscode-extension   package.json       @gitcat/vscode-extension
  packages/website            package.json       @gitcat/website

How should Qualis analyse it?
  1) As one project: one report for the whole folder
  2) As a solution: one report per project, grouped as a solution
  3) As a solution, choosing the projects
Choice [1-3]: 2
Solution name [gitcat]:
Save this in qualis.config.json? [Y/n] y
```

La respuesta se guarda en el `qualis.config.json` de la raíz (se crea si no existe):

```json title="qualis.config.json"
{ "layout": "project" }
```

o

```json title="qualis.config.json"
{
  "solution": {
    "name": "gitcat",
    "projects": ["packages/*"]
  }
}
```

`projects` acepta carpetas y globs relativos a la raíz (`packages/*`; un `!` inicial excluye), así que los paquetes nuevos se incorporan sin editar nada. Cuando se eligen todos los paquetes del workspace, Qualis guarda los propios patrones del workspace. Sin `projects`, o con `"layout": "solution"`, los miembros son los proyectos que Qualis detecta en cada ejecución. Si no guardas, la elección vale solo para esta ejecución y la siguiente volverá a preguntar.

## En la CI

Una canalización no puede responder. Cuando habría que preguntar y no hay terminal (o `CI` está definida), `qualis analyze` **termina con 2 sin analizar**:

```text
error: this folder contains 5 projects (packages/core, packages/desktop, …).
Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)
or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]
Run `qualis init` in a terminal to choose interactively.
```

Un valor predeterminado silencioso haría que la CI diera un resultado distinto del equipo del desarrollador. Incluye en un commit la elección guardada, o pásala en la línea de comandos: `--as project`, `--as solution` y `--projects <glob,...>` (que implica `--as solution`) también sustituyen una elección guardada en una ejecución.

## Qué escribe el análisis de una solución

- Cada proyecto se analiza como un proyecto normal, desde su propia carpeta: su propio `.qualis/report.json` y `history/`, y su propia clave y nombre (de su configuración o, si no, del nombre de su paquete o `.csproj`). Los globs de los informes de cobertura y pruebas se buscan **en la carpeta de cada proyecto**, así que `coverage/lcov.info` es la cobertura del proyecto en el que está, y un proyecto sin informe no tiene cobertura en lugar de diluir la de los demás.
- La raíz recibe `.qualis/solution.json`, un pequeño índice ([solution.schema.json](schemas/solution.schema.json)): el nombre de la solución y, para cada miembro, su carpeta, clave, nombre, informe más reciente y [etiquetas](configuration.html#what-a-project-is-made-of), con las etiquetas de toda la solución. Las métricas combinadas se calculan a partir del último informe de cada miembro.
- El terminal muestra el resumen de la solución: una línea por proyecto con su gate, calificaciones, cobertura e incidencias, la peor calificación de cada tipo y la cobertura ponderada por líneas por cubrir, con cuántos proyectos tienen cobertura. El código de salida es `1` cuando falla el quality gate de algún proyecto y `2` cuando no se pudo analizar un proyecto.
- [Qualis UI](web-ui.html) importa una carpeta con `.qualis/solution.json` como una solución con ese nombre y esos proyectos.

Ejecutar `qualis analyze` en la carpeta de un miembro analiza solo ese proyecto, con los mismos ajustes que tiene en la solución, y actualiza su informe: la solución nunca conserva cifras obsoletas.

## Configuración de los proyectos

Un proyecto de una solución usa la configuración de la raíz, **modificada** por su propio `qualis.config.json` cuando lo tiene, igual que `extends` en ESLint o tsconfig:

- `rules` se combinan por id de regla: un proyecto puede desactivar o ajustar una regla sin repetir las demás;
- `qualityGate` se sustituye entero: un gate es una sola decisión, y combinar condiciones daría un gate que nadie escribió;
- las demás secciones (`coverage`, `tests`, `externalIssues`, `duplication`, `newCode`, `ratings`, `output`) se combinan por clave; los arrays (`exclude`, globs de informes, `plugins`) se sustituyen, no se concatenan, para que un proyecto pueda quitar una entrada;
- los patrones glob (`include`, `exclude`, globs de informes, código de pruebas) se comparan dentro del proyecto, vengan del archivo que vengan; las rutas de plugins locales del archivo de la raíz siguen siendo relativas a la raíz;
- `project`, `layout` y `solution` describen la carpeta raíz y no se heredan;
- `"extends": false` en el archivo de un proyecto ignora por completo los ajustes de la raíz.
