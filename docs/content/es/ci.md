---
title: Integración en la CI
description: Ejecuta el análisis en una pipeline, detén la compilación cuando el quality gate no se supera y publica SARIF.
source: 977dcd6f7d995b7a
---
La CLI termina con un código sobre el que una pipeline puede actuar:

| Código de salida | Significado |
|---|---|
| `0` | El quality gate se superó, o se indicó `--no-fail`. |
| `1` | El quality gate no se superó. |
| `2` | El análisis no pudo ejecutarse (configuración no válida, fallo de un plugin, referencia ausente), o la carpeta contiene varios proyectos y ni la configuración ni `--as` dicen cómo analizarla. |

Un monorepo o una solución .NET con varios proyectos necesita que la elección esté guardada en `qualis.config.json` (`"layout": "project"` o una sección `solution`, como la escribe `qualis init`), o `--as project|solution` en la pipeline: la CI no puede responder a la pregunta que hace una terminal. Consulta [Varios proyectos en una carpeta](several-projects.html).

El código nuevo se detecta automáticamente en las pull requests: Qualis lee la rama de destino de `GITHUB_BASE_REF` (GitHub Actions), `SYSTEM_PULLREQUEST_TARGETBRANCH` (Azure DevOps) o `CI_MERGE_REQUEST_TARGET_BRANCH_NAME` (GitLab). La pipeline debe descargar historial suficiente para que `git merge-base` encuentre el ancestro común: con un clon superficial, Qualis avisa de que no se puede determinar el código nuevo (consulta [Checkouts en la CI](new-code.html#ci-checkouts)).

En la CI, ejecuta el análisis con `--strict`: las condiciones del quality gate sin datos (sin código nuevo por culpa del checkout, un informe de cobertura o de pruebas que falta o que no nombra ninguno de los archivos analizados) hacen entonces que el gate no se supere, en lugar de pasar sin comprobarse. Consulta [Sin datos](quality-gate.html#no-data).

## GitHub Actions

```yaml title=".github/workflows/quality.yml"
name: quality
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  qualis:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test -- --coverage
      - run: npx qualis analyze . --strict --format json,sarif --coverage coverage/lcov.info
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: .qualis/report.sarif
```

El workflow ejecuta el `qualis` de las dependencias de desarrollo del proyecto (consulta [Instalar la CLI](installation.html#or-add-it-to-a-project)): viene de npmjs, así que `npm ci` no necesita configurar un registro ni un token.

## Azure DevOps

```yaml title="azure-pipelines.yml"
steps:
  - checkout: self
    fetchDepth: 0
  - task: UseDotNet@2
    inputs:
      version: 8.x
  - script: dotnet test --logger trx --collect "XPlat Code Coverage"
    displayName: Tests
  - script: npx qualis analyze . --strict --tests "**/*.trx" --coverage "**/coverage.cobertura.xml"
    displayName: Qualis
```

Otra posibilidad es enumerar los comandos de las pruebas en [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) de `qualis.config.json` y ejecutar `qualis analyze --trust` (o definir `QUALIS_TRUST=1`): Qualis los ejecuta entonces por sí mismo, y la misma configuración sirve en el ordenador de un desarrollador y en la pipeline. Sin `--trust`, una pipeline no los ejecuta, porque la configuración viene del repositorio. Nunca confíes en pull requests de forks: consulta [Analizar pull requests en la CI](security.html#analysing-pull-requests-in-ci).

## Conservar el informe

Archiva `.qualis/report.json` como artefacto de la compilación: contiene todo lo que necesita un visor, y comparar dos informes muestra cómo evoluciona la calidad. Añade `--include-sources` cuando el visor funcione sin acceso al repositorio; un informe así contiene el código fuente, así que publícalo solo donde se pueda leer el código.
