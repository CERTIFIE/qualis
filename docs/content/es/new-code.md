---
title: Código nuevo
description: Cómo decide Qualis qué líneas son nuevas y qué mide en ellas.
source: 75193f25309c753a
---
El código nuevo es toda línea **añadida o modificada** desde la referencia, incluidos los cambios sin commit del árbol de trabajo. Los archivos que git aún no sigue son nuevos por completo. Las líneas eliminadas no son código nuevo.

## Elegir la referencia

| `newCode.reference` | Comportamiento |
|---|---|
| `"auto"` (predeterminado) | En una pull request, la rama de destino según las variables de la CI (`GITHUB_BASE_REF`, `SYSTEM_PULLREQUEST_TARGETBRANCH`, `CI_MERGE_REQUEST_TARGET_BRANCH_NAME`). Si no, la rama predeterminada: `origin/HEAD`, luego `origin/main`, `origin/master`, `main`, `master`. Si `origin/HEAD` no comparte ningún commit con `HEAD`, como tras reescribir el historial, vale la primera de las otras que comparta uno. En la propia rama predeterminada no hay código nuevo. |
| `"origin/main"`, una etiqueta o un commit | Compara con esta referencia. Si no existe, el análisis falla con código de salida 2. |
| `null` | Desactiva la detección de código nuevo. |

Qualis compara con la **merge base** de `HEAD` y la referencia (`git merge-base`), de modo que los commits añadidos a la rama de destino después de crear la rama no cuentan como nuevos.

## Checkouts en la CI

El código nuevo necesita la rama de referencia y suficiente historial para encontrar la merge base. Muchos checkouts de la CI son **superficiales** (shallow; `actions/checkout` descarga un solo commit de forma predeterminada) y carecen de ambos. Entonces Qualis no puede saber qué líneas son nuevas: lo dice en una advertencia (`New code cannot be determined: …`), registra el motivo en `analysis.newCodeStatus` del informe, y las condiciones del quality gate sobre código nuevo no tienen datos (consulta [Sin datos](quality-gate.html#no-data)). Casos detectados:

- la rama de destino que indica la variable de la CI no está en el clon;
- `HEAD` y la referencia no tienen ningún commit común en el clon (historial cortado por `--depth`);
- un clon superficial de una sola rama distinta de `main` o `master`, en el que `origin/HEAD` apunta a la propia rama clonada;
- el proyecto no está en un árbol de trabajo de git.

Descarga el historial completo (`fetch-depth: 0` con `actions/checkout`, `fetchDepth: 0` en Azure DevOps, `git fetch --unshallow`) o define `newCode.reference` de forma explícita. Ejecuta con `--strict` para que un checkout defectuoso haga fallar el gate en lugar de superarlo sin comprobar.

## Qué se mide

| Medida | Significado |
|---|---|
| Líneas, líneas de código | Líneas añadidas o modificadas, y las que entre ellas contienen código. |
| Incidencias | Incidencias cuya primera línea es nueva (`isNew: true` en el informe). |
| Calificaciones, deuda | Se calculan con las incidencias nuevas y las líneas de código nuevas. |
| Cobertura | Cobertura de las líneas nuevas que el informe de cobertura conoce. |
| Duplicaciones | Líneas nuevas que pertenecen a un bloque duplicado. |

## Incidencias estables

Cada incidencia tiene una huella formada por la regla, el archivo, el texto de la línea afectada y su posición entre las líneas idénticas. Una incidencia conserva el mismo id cuando se insertan líneas ajenas encima, lo que permite a los visores seguirla de un análisis al siguiente.
