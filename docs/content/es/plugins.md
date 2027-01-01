---
title: Escribir un plugin
description: Qué necesitas y los pasos para escribir un plugin de Qualis, como módulo de JavaScript o como programa en cualquier lenguaje, y el protocolo completo.
source: 3777be7e2f2324a3
---
Un plugin declara los lenguajes y las reglas que admite y, para cada archivo, devuelve incidencias (y, si es un plugin de lenguaje, medidas). Todo lo demás (detección de duplicaciones, cobertura, pruebas, código nuevo, calificaciones, quality gate, informe) lo hace el core, así que un plugin sigue siendo pequeño.

> [!TIP]
> ¿Añades un nuevo lenguaje de programación? La [Guía de plugins de lenguaje](language-plugins.html) es el contrato técnico completo: cada mensaje del protocolo, posiciones, supresiones, la definición exacta de cada métrica, gestión de errores, pruebas, empaquetado y confianza.

## Qué necesitas

| Para escribirlo en… | Necesitas |
|---|---|
| JavaScript o TypeScript | Node.js 20.19 (22.18 para ejecutar código TypeScript sin compilarlo) y el paquete `@qualis/plugin-api`, que proporciona `definePlugin` y funciones auxiliares. |
| Cualquier otro lenguaje | Solo un programa que lea y escriba mensajes JSON-RPC 2.0 en stdin/stdout, uno por línea. |

En ambos casos cada regla necesita al menos una referencia a una fuente oficial, y un ejemplo conforme y otro no conforme (consulta [Las reglas necesitan fuentes](#rules-need-sources)).

## Pasos

**Paso 1. Elige el tipo.** Un *plugin de lenguaje* se encarga de archivos según su extensión y los mide; un *paquete de reglas* añade reglas a los archivos de un plugin de lenguaje existente. Consulta [más abajo](#language-plugins-and-rule-packs).

**Paso 2. Sigue un tutorial.** Cada uno crea un plugin completo y probado desde una carpeta vacía: [en TypeScript](plugin-tutorial.html), o [en cualquier lenguaje](process-plugin-tutorial.html) (el ejemplo está en Python). Fuera de este repositorio, instala la API con su nombre del código fuente, para que las importaciones funcionen sin cambios: `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api` (desde npmjs).

**Paso 3. Define las reglas y analiza cada archivo.** Devuelve las incidencias de las reglas activadas y, si es un plugin de lenguaje, las medidas del archivo (consulta [El contrato](#the-contract)).

**Paso 4. Compruébalo y pruébalo.** `qualis plugin check <module>` (o `qualis plugin check --command <program> [args…]`) ejecuta los ejemplos de cada regla y comprueba cada resultado con el contrato. Después añade el plugin a `plugins` en el `qualis.config.json` de un repositorio (consulta [Añadir plugins](add-plugins.html)) y ejecuta `qualis rules` y `qualis analyze`.

**Paso 5. Publícalo.** En tu propio repositorio, por ejemplo como `qualis-plugin-<language>` en npm, o como pull request a este repositorio en `plugins/<name>` (consulta [Contribuir](contributing.html)).

## Plugins de lenguaje y paquetes de reglas

| Tipo | Se encarga de archivos | Devuelve | Ejemplos |
|---|---|---|---|
| `language` (predeterminado) | sí: los archivos con sus extensiones | incidencias y medidas | `@qualis/plugin-typescript`, `@qualis/plugin-csharp`, `@qualis/plugin-ruby` |
| `rule-pack` | no: recibe los archivos de los lenguajes que indica, a cargo de plugins de lenguaje | solo incidencias | `@qualis/plugin-eslint`, `@qualis/plugin-roslyn`, `@qualis/plugin-rubocop`, `@qualis/plugin-brakeman` |

Un paquete de reglas integra un analizador existente (ESLint, Roslyn, Semgrep, las comprobaciones propias de un equipo) sin volver a implementar las métricas. Una regla puede declarar `supersedes: ["other-plugin:rule"]`: mientras esté activada y su paquete se haya preparado correctamente, la regla sustituida no se ejecuta, para no notificar dos veces el mismo problema. Cuando un paquete lanza una excepción en `prepare` (por ejemplo, porque el proyecto no compila), sus reglas se omiten con una advertencia y las sustituidas se ejecutan como siempre.

## El contrato

Un plugin publica un **manifiesto** ([esquema](schemas/plugin-manifest.schema.json)):

| Campo | Significado |
|---|---|
| `apiVersion` | `1`. |
| `kind` | `language` (predeterminado) o `rule-pack`. |
| `id` | Id en minúsculas; los id de las reglas deben empezar por `id:`. |
| `name`, `version`, `description` | Información para mostrar. |
| `languages` | Id de lenguajes y extensiones de archivo (`.py`), en minúsculas. |
| `rules` | Definiciones de reglas: id, nombre, lenguajes, tipo, gravedad, etiquetas, estado predeterminado, esfuerzo de corrección, descripción, justificación, ejemplos, parámetros y **al menos una referencia**. |

Para cada archivo, un plugin de lenguaje devuelve un **análisis del archivo** ([esquema](schemas/file-analysis.schema.json)); un paquete de reglas devuelve solo `issues` y `diagnostics`:

| Campo | Obligatorio | Significado |
|---|---|---|
| `issues` | sí | Id de la regla, mensaje, intervalo, ubicaciones secundarias y esfuerzo opcionales. Solo pueden notificar las reglas activadas. |
| `measures` | sí | `lines`, `ncloc`, `commentLines`, `functions`, `classes`, `statements`, `complexity`, `cognitiveComplexity`, tal como se definen en [Métricas](metrics.html). |
| `functions` | no | Métricas por función; necesarias para las estadísticas de funciones, los hotspots y el índice de mantenibilidad. |
| `halstead` | no | Recuentos de Halstead por archivo. |
| `codeLines` | no | Líneas que contienen código; se usan para medir con precisión el código nuevo. |
| `executableLines` | no | Líneas que una herramienta de cobertura contaría como ejecutables; son las líneas por cubrir de los archivos ausentes de los informes de cobertura. |
| `cpdTokens` | no | Tokens en el orden del código fuente, con su texto y sus líneas, para detectar duplicaciones. |
| `diagnostics` | no | Advertencias, como los errores de sintaxis. |

## Plugins en el mismo proceso (JavaScript)

Un paquete npm cuya exportación predeterminada es un objeto plugin o una función que devuelve uno ([Tutorial: plugin en TypeScript](plugin-tutorial.html) crea uno completo):

```ts title="index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION } from "@qualis/plugin-api";

export default definePlugin({
  apiVersion: PLUGIN_API_VERSION,
  id: "yaml",
  name: "YAML",
  version: "1.0.0",
  languages: [{ id: "yaml", name: "YAML", extensions: [".yml", ".yaml"] }],
  rules: [/* rule definitions with references */],
  analyzeFile({ content, rules }) {
    const lines = new LineIndex(content);
    return {
      issues: [],
      measures: { lines: lines.lineCount, ncloc: 0, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 },
    };
  },
});
```

`prepare({ baseDir, files, options, rules, log })`, opcional, se ejecuta una vez antes de los archivos (`rules` enumera las reglas activadas del plugin; el plugin de TypeScript crea ahí su programa) y `dispose()` una vez al final. `@qualis/plugin-api` también proporciona `HalsteadCounter`, `Suppressions` (las directivas `qualis-ignore-*`) y `LineIndex`.

## Plugins en un proceso aparte (cualquier lenguaje)

Cualquier ejecutable puede ser un plugin. El host lo inicia con el comando configurado y habla **JSON-RPC 2.0** por su entrada y salida estándar, **un mensaje JSON por línea** (UTF-8, terminado en `\n`). La salida de error estándar queda libre para los registros.

```json title="qualis.config.json"
{ "plugins": [{ "command": "dotnet", "args": ["tools/MyPlugin.dll"], "options": { "strict": true } }] }
```

| Paso | Mensaje | Respuesta |
|---|---|---|
| 1 | petición `initialize` `{ apiVersion: 1, host: { name, version } }` | el manifiesto |
| 2 | petición `prepare` `{ baseDir, files: [{ path, absolutePath, language }], options, rules: [{ id, params }] }` | `null` |
| 3 | petición `analyzeFile` `{ file, content, rules: [{ id, params }] }`, una por archivo | un análisis del archivo |
| 4 | petición `shutdown` `{}` | `null` |
| 5 | notificación `exit` | el proceso termina |

En cualquier momento el plugin puede enviar la notificación `log` `{ level: "debug" | "info" | "warning" | "error", message }`; las advertencias y los errores aparecen en los diagnósticos del informe. Los errores se responden con un objeto de error JSON-RPC estándar. Las peticiones se envían de una en una.

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.0"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[…],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/repo","files":[…],"options":{}}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"app.py",…},"content":"…","rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…}}}
```

El host valida el manifiesto y cada resultado con los esquemas y rechaza las respuestas no válidas con un error claro. Límites de tiempo: 30 s para `initialize`, 30 min para `prepare`, 2 min por `analyzeFile`, 10 s para `shutdown`.

### Publicar en npm un plugin de proceso

Un módulo de JavaScript puede pedir al host que inicie un proceso en lugar de devolver un objeto plugin, de modo que un plugin escrito en otro lenguaje se instala y se referencia como cualquier paquete:

```js title="index.js"
import { fileURLToPath } from "node:url";

export default () => ({ command: "dotnet", args: [fileURLToPath(new URL("./bin/MyPlugin.dll", import.meta.url))] });
```

`@qualis/plugin-roslyn` funciona así: su módulo comprueba que .NET 10 esté instalado y devuelve el comando de su programa auxiliar .NET, o un paquete de reglas sustituto que explica en `prepare` por qué no puede ejecutarse.

`@qualis/plugin-rubocop` y `@qualis/plugin-brakeman` permanecen en el proceso de Qualis y ejecutan en `prepare` un programa de la máquina, con `runTool` de `@qualis/plugin-api`. Busca el programa solo en las carpetas de `PATH` y lo ejecuta en una carpeta del plugin: en el proyecto analizado, un programa podría leer ajustes que nombran código que cargar.

> [!TIP]
> [Tutorial: plugin en cualquier lenguaje](process-plugin-tutorial.html) crea un plugin de proceso completo en Python, mensaje a mensaje. El paquete de reglas de Roslyn (`plugins/roslyn/dotnet`) es uno más grande en C#, y `runStdioPlugin()` de `@qualis/plugin-api` sirve cualquier plugin de JavaScript con el mismo protocolo.

## Las reglas necesitan fuentes

El esquema exige al menos una referencia por regla. Para que el catálogo siga siendo fiable:

- Basa cada regla en documentación publicada por la autoridad en la materia: el proveedor del lenguaje o la plataforma, un estándar (CWE, ISO, NIST, IETF) u OWASP.
- Explica el problema **con tus propias palabras** en `rationale` y enlaza la sección exacta en `references`. Cuando la autoridad define el formato pero no el riesgo (la especificación de un formato de archivo rara vez dice qué hace una clave duplicada), enlaza la sección que define el comportamiento del que procede el problema y explica la consecuencia en `rationale`.
- Da un ejemplo no conforme y otro conforme, y prueba que el primero activa la regla y el segundo no.
- Prefiere un hotspot de seguridad a una vulnerabilidad cuando solo una persona puede juzgar el código.
