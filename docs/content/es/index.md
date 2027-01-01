---
title: Qué es Qualis
description: Qualis es un analizador estático de código abierto, con reglas que citan sus fuentes, métricas pensadas para las personas, un formato de informe abierto y lenguajes que se añaden como plugins.
source: 0108127c2e12b587
---
Qualis analiza el código fuente de un repositorio y responde a una pregunta para el equipo: **¿este cambio es lo bastante bueno para publicarse?** Comprueba la seguridad, la fiabilidad y la mantenibilidad, lee los resultados de las pruebas y la cobertura, encuentra el código duplicado y evalúa un quality gate que hace pasar o fallar la compilación. Cada regla procede de una fuente oficial.

## Las tres partes

| Parte | Qué hace | ¿La necesitas? |
|---|---|---|
| **Qualis CLI** | El comando `qualis`. Analiza un repositorio, muestra los resultados y los guarda como JSON en `.qualis/`. | Sí |
| **Plugins** | Enseñan un lenguaje a la CLI. TypeScript, JavaScript, C# y Ruby están incluidos. | Incluidos; añade otros cuando los necesites |
| **Qualis UI** | Una aplicación web que muestra los resultados de tus repositorios: quality gate, incidencias, código, cobertura, historial. | Opcional |

## De cero a los resultados

1. **[Instala la CLI](installation.html)**: `npm install --global {{npm-scope}}/qualis`.
2. **[Analiza un repositorio](usage.html)**: ejecuta `qualis analyze` en la raíz del repositorio y lee los resultados en la terminal.
3. **[Añade plugins](add-plugins.html)**, si los incluidos no cubren tus lenguajes.
4. **Usa los resultados**: `.qualis/report.json` sigue un [formato JSON publicado](report-format.html), así que puedes crear tus propias páginas o herramientas con él, o…
5. **[Instala Qualis UI](ui-install.html)** y **[conecta el repositorio](web-ui.html)** para explorar los resultados.

¿Quieres ampliar Qualis? Consulta [Escribir un plugin](plugins.html) y [Contribuir](contributing.html).

```text title="Terminal"
$ qualis analyze
Quality gate "Qualis default": FAILED
  ✗ issues (new code) = 3  fails when > 0
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     A  0 bugs
  Maintainability A  12 code smells, debt 2.1h (0.4%)
  Coverage        81.4%  lines 84.0%, branches 72.5%
  Duplications     1.2%  3 blocks, 41 lines

Report: .qualis/report.json
```

## Características

```features
Reglas con fuentes | {{rule-count}} reglas para TypeScript, JavaScript, C# y Ruby: reglas de Qualis basadas en CWE, OWASP, NIST, MDN y Microsoft Learn, además de los analizadores ESLint, typescript-eslint y Microsoft .NET.
Métricas para personas | Complejidad ciclomática y cognitiva, anidamiento, Halstead e índice de mantenibilidad de cada función, con los puntos críticos que conviene mirar primero.
Quality gate | Condiciones sobre calificaciones, cobertura, duplicaciones y pruebas. Un gate no superado termina con el código 1 y detiene la compilación.
Código nuevo | Las líneas añadidas o modificadas desde la rama de referencia se miden aparte, para que el gate juzgue el cambio.
Informe abierto | report.json sigue un JSON Schema publicado: cualquier herramienta puede leerlo. La salida SARIF alimenta el code scanning.
Cualquier lenguaje | Los lenguajes son plugins: un módulo de JavaScript, o cualquier ejecutable que hable JSON-RPC por stdio.
```

## Cómo funciona

1. **Encontrar los archivos.** Los archivos seguidos por git (o que coinciden con `include`) se asignan al plugin que gestiona su extensión.
2. **Analizar.** Cada plugin de lenguaje devuelve incidencias, medidas, métricas por función y tokens para detectar duplicaciones; los paquetes de reglas (ESLint, Roslyn) añaden las incidencias de sus analizadores.
3. **Combinar.** El núcleo detecta las duplicaciones, importa los informes de cobertura y de pruebas, y calcula las líneas de código nuevo a partir de git y las calificaciones.
4. **Decidir.** El quality gate evalúa sus condiciones; el informe se escribe como JSON (y SARIF).

## Principios

- **Cada regla tiene una fuente.** Una regla existe solo si una documentación oficial describe el problema. La página de la regla resume la fuente con nuestras palabras y la enlaza; consulta [Fuentes](sources.html).
- **Números honestos.** Cuando un umbral es una convención y no un estándar (por ejemplo, el objetivo de cobertura predeterminado), la documentación lo dice y el valor se puede configurar.
- **Contratos abiertos.** El informe, la configuración y el protocolo de plugins son JSON Schemas con licencia Apache-2.0.
