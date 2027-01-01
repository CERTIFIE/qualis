---
title: Quality gate
description: Las condiciones que deciden si un análisis se supera, el gate predeterminado y cómo definir el propio.
source: a9e98195f069107d
---
El quality gate es una lista de condiciones sobre métricas. El análisis **no se supera** cuando falla al menos una condición; la CLI termina entonces con código 1.

## Gate predeterminado

| Métrica | Ámbito | Falla cuando |
|---|---|---|
| Incidencias | Código nuevo | por encima de 0 |
| Hotspots de seguridad | Código nuevo | por encima de 0 |
| Cobertura | Código nuevo | por debajo del 80 % |
| Líneas duplicadas | Código nuevo | por encima del 3 % |
| Calificación de seguridad | Global | peor que C: una vulnerabilidad crítica o bloqueante, en el código o en una dependencia |
| Fallos de pruebas | Global | por encima de 0 |
| Archivos no analizados | Global | por encima de 0 |

El gate predeterminado se centra en el código nuevo: un proyecto antiguo puede adoptar Qualis sin corregir antes su pasado, mientras que cada cambio debe estar limpio, sin incidencias nuevas ni hotspots de seguridad nuevos. Tres condiciones globales se aplican en todas partes, también en la rama predeterminada, donde no hay código nuevo: una vulnerabilidad crítica (incluida una CVE crítica conocida en una dependencia), una prueba fallida y un archivo que no se pudo analizar hacen fallar el gate. Los objetivos de cobertura y duplicación son convenciones de equipo; adáptalos a tu proyecto.

## Sin datos

Una condición cuya métrica no está disponible está **sin datos**. El informe da el motivo (`reason`) y la política aplicada (`onNoData`), y el resumen muestra ambos bajo la condición. Motivos habituales:

- no hay ningún informe de cobertura o de pruebas configurado, el patrón configurado no coincide con ningún archivo, o los informes no mencionan ninguno de los archivos analizados (rutas incorrectas);
- no se puede determinar el código nuevo: el proyecto no está en un árbol de trabajo de git, el clon es superficial o no se descargó la rama de destino de la pull request (consulta [Código nuevo](new-code.html#ci-checkouts));
- no se pudieron comprobar las vulnerabilidades de todas las dependencias (las fuentes de avisos no eran accesibles, o `--offline` sin respuestas en caché). Entonces una condición global `securityRating` o `vulnerabilities` que se superaría tiene **datos incompletos**: conserva su valor, pero se trata como una condición sin datos, porque solo se supera respecto al código y a los paquetes comprobados. Una condición que falla de todos modos sigue fallando.

Lo que hace una condición así lo fija `onNoData`, para todo el gate o por condición:

| `onNoData` | Efecto |
|---|---|
| `"warn"` (predeterminado fuera de la CI, y en todas partes si faltan las pruebas o la cobertura) | La condición queda **sin datos** y no hace fallar el gate; el resumen y los diagnósticos advierten de que no se evaluó. |
| `"fail"` (predeterminado en la CI para las demás condiciones) | La condición **falla**, y con ella el gate. |
| `"ignore"` | La condición queda **sin datos**, sin advertencia. |

```json title="qualis.config.json"
{
  "qualityGate": {
    "onNoData": "fail",
    "conditions": [
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 80 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0, "onNoData": "ignore" }
    ]
  }
}
```

`qualis analyze --strict` aplica `"fail"` a toda condición sin su propio `onNoData`, sin cambiar la configuración. En la CI (la variable `CI` definida, como en GitHub Actions, GitLab y la mayoría de los servicios, o Azure Pipelines, Jenkins, TeamCity, Buildkite) es lo predeterminado cuando la configuración no define `qualityGate.onNoData`: nadie lee las advertencias de una canalización que se supera. La excepción son los resultados de las pruebas y la cobertura que faltan: también en la CI dan solo una advertencia, porque un proyecto puede no tener pruebas. Con `--strict` o `"onNoData": "fail"` hacen fallar el gate. `--no-strict` mantiene ahí `"warn"`.

`--quiet` no oculta lo que no se midió: sigue mostrando en stderr las condiciones sin datos, los errores de análisis (archivos no analizados) y las advertencias de seguridad.

Algunas condiciones no se aplican a un análisis y nunca fallan por falta de datos: las de código nuevo en la propia rama de referencia (no hay código nuevo que juzgar) o con la detección de código nuevo desactivada, y la cobertura o duplicación del código nuevo cuando el cambio no añade ninguna línea de código.

Un informe de cobertura o de pruebas indicado en la línea de comandos (`--coverage`, `--tests`) que no coincide con ningún archivo detiene el análisis con código de salida 2: la canalización pidió ese archivo. En cambio, un patrón de la configuración (`coverage.reports`, `tests.reports`) que no coincide con ningún archivo da ausencia de datos, porque la misma configuración sirve también para ejecuciones sin pruebas (el equipo de un desarrollador): el gate falla por ello solo con `--strict` o `"onNoData": "fail"`, también en la CI.

## Gate propio

```json title="qualis.config.json"
{
  "qualityGate": {
    "name": "Release",
    "conditions": [
      { "metric": "securityRating", "scope": "overall", "operator": "gt", "threshold": "A" },
      { "metric": "securityHotspots", "scope": "new", "operator": "gt", "threshold": 0 },
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 90 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0 }
    ]
  }
}
```

- `operator` es `gt` (falla cuando el valor es mayor, o la calificación peor) o `lt` (falla cuando el valor es menor).
- `threshold` es un número, o la letra de una calificación para las métricas que son calificaciones.
- `scope` es `overall` (predeterminado) o `new`.

## Métricas

| Métrica | Global | Código nuevo |
|---|---|---|
| `reliabilityRating`, `securityRating`, `maintainabilityRating` | sí | sí |
| `issues`, `blockerIssues`, `criticalIssues`, `majorIssues` | sí | sí |
| `bugs`, `vulnerabilities`, `securityHotspots`, `codeSmells` | sí | sí |
| `technicalDebtMinutes`, `debtRatio` | sí | sí |
| `coverage`, `lineCoverage`, `branchCoverage` | sí | sí |
| `duplicatedLinesDensity` | sí | sí |
| `testFailures` (fallidas + errores), `testSuccessDensity` | sí | no |
| `failedFiles`: archivos que un plugin no pudo analizar, ausentes de todas las demás medidas | sí | no |
| `uncheckedDependencies`: versiones de paquetes que ninguna fuente de avisos pudo comprobar (sin datos cuando la comprobación está desactivada) | sí | no |

Una condición incoherente (una letra para una métrica numérica, una métrica de pruebas sobre código nuevo) detiene el análisis con código de salida 2.
