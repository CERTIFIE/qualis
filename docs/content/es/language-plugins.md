---
title: Guía de plugins de lenguaje
description: El contrato técnico completo de un plugin de lenguaje de Qualis, para quienes añaden un nuevo lenguaje de programación: protocolo, manifiesto, reglas, incidencias, posiciones, supresiones, todas las métricas, errores, pruebas, empaquetado y confianza.
source: 94d3320cba1805f7
---
Esta guía es la referencia para quienes añaden un lenguaje de programación a Qualis. Describe, mensaje a mensaje y campo a campo, qué envía el host, qué debe responder un plugin de lenguaje y cómo usa el core cada valor. [Escribir un plugin](plugins.html) es la introducción breve; esta página es el contrato íntegro. Cada afirmación coincide con el código del host ([`packages/core/src/plugins`]({{tree-url}}/packages/core/src/plugins), [`packages/core/src/analyze.ts`]({{tree-url}}/packages/core/src/analyze.ts)), el paquete de la API ([`packages/plugin-api`]({{tree-url}}/packages/plugin-api)) y los esquemas ([`packages/schema/schemas`]({{tree-url}}/packages/schema/schemas)) de esta versión.

Un plugin de lenguaje es correcto cuando, para cada archivo del que se encarga, devuelve solo incidencias de las reglas activadas, en posiciones exactas, respeta los comentarios de supresión y devuelve medidas que siguen las definiciones de más abajo, de modo que un archivo de tu lenguaje se mide igual que uno de TypeScript o C#.

## Qué hace el plugin y qué hace el core

| El plugin | El core |
|---|---|
| Declara los id de sus lenguajes, las extensiones de archivo y las reglas (el manifiesto). | Encuentra los archivos, asigna cada uno a un plugin por su extensión y lo lee (UTF-8, sin BOM). |
| Interpreta cada archivo y ejecuta en él las reglas activadas. | Decide qué reglas están activadas, con sus parámetros, gravedad y ámbito (código de producción o de pruebas). |
| Aplica los comentarios de supresión `qualis-ignore-*`. | Descarta las incidencias de reglas desactivadas o excluidas para ese archivo, o fuera de ámbito en el código de pruebas. |
| Devuelve las medidas del archivo y de cada función, los recuentos de Halstead, las líneas de código, las líneas ejecutables y los tokens para las duplicaciones. | Calcula todo lo demás: duplicaciones, cobertura, pruebas, código nuevo, calificaciones, deuda técnica, índice de mantenibilidad, hotspots, el quality gate y el informe. |

El plugin no ve más configuración que sus propias opciones, nunca lee la cobertura ni git, y nunca calcula calificaciones. Limítalo a interpretar y medir.

## Elegir un transporte

| | Módulo en el mismo proceso | Proceso aparte |
|---|---|---|
| Escrito en | JavaScript o TypeScript | Cualquier lenguaje |
| Se ejecuta | Dentro del proceso Node.js de Qualis | Como proceso hijo; JSON-RPC 2.0 por stdin/stdout |
| Punto de entrada | Exportación predeterminada de un paquete npm: un objeto plugin, o una función (asíncrona o no) que devuelve uno | Cualquier ejecutable, iniciado con los `command` y `args` configurados |
| Validación de resultados | El manifiesto siempre; los resultados de archivos solo con `--strict-plugins` | El manifiesto y cada resultado, siempre |
| Uso habitual | Un analizador sintáctico disponible en npm (compilador de TypeScript, tree-sitter en WebAssembly) | El compilador o analizador sintáctico del propio lenguaje (Roslyn para C#, `ast` para Python, `go/parser` para Go) |
| Referencia | [`plugins/csharp`]({{tree-url}}/plugins/csharp) (tree-sitter), [`plugins/typescript`]({{tree-url}}/plugins/typescript) | [`plugins/roslyn/dotnet`]({{tree-url}}/plugins/roslyn/dotnet) |

En ambos casos prefiere el analizador sintáctico oficial del lenguaje: las medidas valen lo que vale el árbol sintáctico. Un analizador que tolera errores de sintaxis (tree-sitter, Roslyn, el compilador de TypeScript) permite al plugin medir también un archivo que no compila.

## Ciclo de vida

Cada análisis carga una vez cada plugin configurado, y después:

1. **initialize** (solo plugins de proceso; un módulo se lee directamente): el host pide el manifiesto y lo valida.
2. **prepare**, una vez, con todos los archivos asignados al plugin y las reglas activadas. Se llama solo cuando el plugin se encarga de al menos un archivo en este análisis.
3. **analyzeFile**, una vez por archivo, **de petición en petición**, con los archivos en el orden en que se encontraron. Los distintos plugins trabajan en paralelo entre sí, pero un plugin nunca recibe dos peticiones a la vez.
4. **shutdown** (`dispose()` en un módulo), una vez al final, incluso cuando el análisis falla. Un proceso recibe después la notificación `exit`.

Se puede conservar estado entre peticiones: construye en `prepare` un modelo de todo el proyecto (tipos, tablas de símbolos, una compilación) y reutilízalo para cada archivo. El plugin se reinicia en cada análisis, así que una caché no necesita sobrevivir entre ejecuciones. En una solución (varios proyectos en una carpeta), cada proyecto es un análisis aparte con su propia instancia del plugin.

## El protocolo de procesos

El host inicia `command args` con la carpeta de trabajo `cwd` (relativa a la raíz del proyecto, que es la predeterminada) y el entorno de Qualis más `env`. Después habla **JSON-RPC 2.0** ([especificación](https://www.jsonrpc.org/specification)) por los flujos estándar del proceso hijo:

- **stdin y stdout solo llevan mensajes del protocolo**: un objeto JSON por línea, UTF-8, terminado en `\n`. No des formato al JSON en varias líneas ni escribas nada más en stdout: cada línea que no es JSON se convierte en una advertencia en los diagnósticos del informe ("wrote a non-JSON line to stdout"). Vacía el búfer después de cada mensaje.
- **stderr queda libre** para tus registros. El host conserva los últimos 8 KB y los muestra si el proceso termina de forma inesperada.
- Los id de las peticiones son enteros elegidos por el host. Responde a cada petición con el mismo `id`, con `result` o con `error`, nunca con ambos.
- Ignora las notificaciones que no conozcas (mensajes sin `id`); responde a las peticiones desconocidas con el error `-32601` (método no encontrado).

### initialize

```json title="request"
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
```

| Parámetro | Tipo | Significado |
|---|---|---|
| `apiVersion` | `1` | Versión del contrato que habla el host. Si no es una versión que implementas, responde con el error `-32602` (parámetros no válidos) y un mensaje claro. |
| `host.name`, `host.version` | cadena | Solo para tus registros. |

**Resultado**: el manifiesto (consulta [El manifiesto](#the-manifest)). Límite de tiempo: 30 s. Un manifiesto no válido detiene el análisis con un error que enumera las infracciones del esquema.

### prepare

```json title="request"
{"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"}],"options":{"strict":true},"rules":[{"id":"python:bare-except","params":{}}]}}
```

| Parámetro | Tipo | Significado |
|---|---|---|
| `baseDir` | cadena | Ruta absoluta de la raíz del proyecto. |
| `files[]` | `{ path, absolutePath, language }` | Todos los archivos asignados a este plugin en este análisis. `path` es relativa a `baseDir`, con barras normales; es la identidad del archivo en el informe. `language` es uno de los id de tus lenguajes. |
| `options` | objeto | Las `options` de la entrada de este plugin en `qualis.config.json`, tal como están escritas (`{}` si no las hay). Valídalas tú. |
| `rules[]` | `{ id, params }` | Las reglas de este plugin activadas en este análisis (la misma lista que recibe cada `analyzeFile`). |

**Resultado**: `null`. Límite de tiempo: 30 min, para plugins que compilan o restauran un proyecto. Usa `prepare` para el trabajo sobre todo el proyecto, nunca para trabajo por archivo que el usuario esperaría dos veces.

### analyzeFile

```json title="request"
{"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"},"content":"def f(x):\n    ...\n","rules":[{"id":"python:bare-except","params":{}}]}}
```

| Parámetro | Tipo | Significado |
|---|---|---|
| `file` | `{ path, absolutePath, language }` | Como en `prepare`. |
| `content` | cadena | El texto del archivo decodificado como UTF-8, sin la marca de orden de bytes. Analiza esta cadena, no el archivo del disco: cada posición que devuelves se refiere a ella. |
| `rules[]` | `{ id, params }` | Reglas activadas con sus parámetros efectivos: cada parámetro declarado está presente, con el valor de la configuración cuando es del tipo declarado y, si no, con el predeterminado. |

**Resultado**: un análisis del archivo (consulta [El análisis del archivo](#the-file-analysis)). Límite de tiempo: 2 min por archivo. Los archivos de más de 2 MB nunca se envían (el core los omite como código generado o minificado).

### shutdown y exit

`shutdown` (parámetros `{}`, límite de tiempo 10 s) pide al plugin que libere sus recursos; responde `null`. Le sigue la notificación `exit`: termina el proceso. Si 2 s después no ha terminado, el host lo mata.

### log (del plugin al host)

```json title="notification"
{"jsonrpc":"2.0","method":"log","params":{"level":"warning","message":"pyproject.toml not found: using Python 3.12 grammar"}}
```

Envíala en cualquier momento. `warning` y `error` se convierten en diagnósticos del informe atribuidos al id de tu plugin; `debug` e `info` solo se muestran con `qualis analyze --verbose`. Para un problema ligado a un archivo, prefiere una entrada de `diagnostics` en el resultado de ese archivo: lleva la ruta del archivo.

### Errores

Responde a una petición fallida con un objeto de error JSON-RPC estándar; el host muestra `message` al usuario, así que hazlo específico.

| Código | Uso |
|---|---|
| `-32700` | Una línea que no es JSON válido (responde con `id: null`). |
| `-32601` | Método desconocido. |
| `-32602` | Parámetros no válidos, como una `apiVersion` no admitida u `options` no válidas. |
| `-32603` | Cualquier otro fallo. |

### Un intercambio completo

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[{"id":"python","name":"Python","extensions":[".py"]}],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[…],"options":{},"rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{…},"content":"…","rules":[…]}}
← {"jsonrpc":"2.0","method":"log","params":{"level":"debug","message":"parsed src/app.py in 4 ms"}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…},"functions":[…],"halstead":{…},"codeLines":[…],"executableLines":[…],"cpdTokens":[…]}}
→ {"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}
← {"jsonrpc":"2.0","id":4,"result":null}
→ {"jsonrpc":"2.0","method":"exit"}
```

`runStdioPlugin(plugin)` de `@qualis/plugin-api` ([`packages/plugin-api/src/stdio.ts`]({{tree-url}}/packages/plugin-api/src/stdio.ts)) es la implementación de referencia del lado del plugin en 90 líneas; [`plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs`]({{tree-url}}/plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs) es el mismo bucle en C#.

## El paquete de la API

`@qualis/plugin-api` contiene los tipos del contrato y las funciones auxiliares que usa un plugin en el mismo proceso:

| Exportación | Qué es |
|---|---|
| `definePlugin`, `defineRule`, `PLUGIN_API_VERSION` | Dan tipo al objeto plugin (plugin de lenguaje o paquete de reglas) y a la definición de una regla; la versión de la API, `1`. |
| `PluginManifest`, `RuleDefinition`, `Reference`, `RuleParameter`, `LanguageDescriptor` | El manifiesto y sus partes. |
| `AnalyzeFileRequest`, `PrepareContext`, `EnabledRule` | Lo que reciben `analyzeFile` y `prepare`. |
| `FileAnalysis`, `RulePackAnalysis`, `FileMeasures`, `PluginIssue`, `TextRange`, `SecondaryLocation`, `PluginDiagnostic`, `FunctionMetrics`, `HalsteadCounts`, `CpdToken` | Lo que devuelven. |
| `LineIndex` | Posiciones de línea y columna de los desplazamientos en un texto, con las [convenciones de líneas](#positions). |
| `Suppressions`, `CommentInfo` | Las directivas de supresión de los comentarios de un archivo. |
| `HalsteadCounter` | Cuenta operadores y operandos para las medidas de Halstead. |
| `runStdioPlugin` | Sirve un objeto plugin con el protocolo de procesos. |

## La interfaz en el mismo proceso

La exportación predeterminada de un módulo es un objeto plugin o una función que devuelve uno (la función no recibe argumentos; las opciones llegan en `prepare`). El objeto es el manifiesto más tres métodos; los tipos vienen de `@qualis/plugin-api`:

```ts title="src/index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION, Suppressions, type FileAnalysis } from "@qualis/plugin-api";
import { RULES } from "./rules.js";

export default async function createPlugin() {
  const parser = await loadParser(); // once per process
  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "go",
    name: "Go",
    version: "1.0.0",
    languages: [{ id: "go", name: "Go", extensions: [".go"] }],
    rules: RULES.map((r) => r.definition),
    prepare({ baseDir, files, options, rules, log }) {
      // project-wide work; throw to report that the plugin cannot run
    },
    analyzeFile({ file, content, rules }): FileAnalysis {
      const tree = parser.parse(content);
      const lines = new LineIndex(content);
      // … issues, measures, functions, halstead, codeLines, executableLines, cpdTokens
    },
    dispose() {
      parser.delete();
    },
  });
}
```

`prepare` y `analyzeFile` pueden ser síncronos o devolver una promesa. `log.log(level, message)` en `prepare` se comporta como la notificación `log`. Un módulo puede devolver en su lugar `{ command, args, env }` para iniciarse como proceso (consulta [Empaquetado](#packaging)).

## El manifiesto

Esquema: [`plugin-manifest.schema.json`](schemas/plugin-manifest.schema.json). El host lo valida cuando se carga el plugin y rechaza el plugin ante cualquier infracción.

| Campo | Obligatorio | Reglas |
|---|---|---|
| `apiVersion` | sí | `1`. |
| `kind` | no | `language` (predeterminado) o `rule-pack`. Esta guía trata de `language`. |
| `id` | sí | `^[a-z][a-z0-9-]*$`, por ejemplo `go`, `python`, `kotlin`. Es el prefijo de cada id de regla e identifica el plugin en el informe. Dos plugins cargados con el mismo id detienen el análisis. |
| `name` | sí | Nombre para mostrar: `Go`. |
| `version` | sí | Versión del plugin (se recomienda semver), registrada en el informe en `tool.plugins`. |
| `description`, `homepage` | no | Información para mostrar. |
| `languages[]` | sí, al menos uno | `{ id, name, extensions }`. `id` coincide con `^[a-z][a-z0-9+#.-]*$`; las `extensions` van en minúsculas y empiezan por un punto (`^\.[a-z0-9.+-]+$`). |
| `rules[]` | sí (puede estar vacío) | Definiciones de reglas (consulta [Reglas](#rules)). Cada id debe empezar por `<plugin id>:` y ser único. |

**Cómo se asignan los archivos.** El core pasa a minúsculas la ruta de cada archivo y elige la extensión registrada **más larga** en la que termina, así que `.d.ts` podría reclamarse aparte de `.ts`, y `App.GO` pertenece a `.go`. Cuando dos plugins de lenguaje reclaman la misma extensión, se la queda el primero de la configuración y el informe recibe una advertencia. Elige con cuidado el id del lenguaje: los paquetes de reglas seleccionan los archivos por ese id, así que `go` debe significar Go para cualquier plugin que le añada reglas. Los archivos se reclaman solo por extensión: un archivo que se llama exactamente como una extensión (`.env`) queda incluido, pero hoy no se pueden reclamar nombres sin una extensión común (`Dockerfile`, `.env.local`).

## Reglas

Esquema: `RuleDefinition` en [`common.schema.json`](schemas/common.schema.json). Los metadatos de las reglas son lo que los usuarios leen en `qualis rules`, en el informe y en el catálogo de reglas, así que forman parte del producto, no son un adorno.

| Campo | Obligatorio | Significado |
|---|---|---|
| `id` | sí | `<plugin id>:<rule name>`, que coincide con `^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$`, por ejemplo `go:unchecked-error`. Nunca cambies un id publicado: las configuraciones y los comentarios de supresión se refieren a él. |
| `name` | sí | Una frase que enuncia lo esperado: "Errors returned by functions should be checked". |
| `languages` | sí | Id de los lenguajes a los que se aplica la regla. **El host no filtra por este campo**: un plugin con varios lenguajes recibe las mismas reglas activadas para cada archivo y debe omitir las que no se aplican a `file.language`. |
| `type` | sí | `bug` (fiabilidad), `vulnerability` (seguridad), `security-hotspot` (código de seguridad que debe revisar una persona) o `code-smell` (mantenibilidad). El tipo decide a qué calificación afecta la incidencia y si cuenta como deuda técnica (solo los code smells). |
| `severity` | sí | `blocker`, `critical`, `major`, `minor`, `info`. La peor gravedad de los bugs determina la calificación de fiabilidad (blocker E, critical D, major C, minor B, info A), y lo mismo ocurre con las vulnerabilidades y la seguridad; el quality gate predeterminado no se supera con ningún blocker. Los usuarios pueden cambiarla. |
| `tags` | sí (puede estar vacío) | Palabras clave en minúsculas; incluye la CWE (`cwe-396`) cuando la haya. |
| `enabledByDefault` | sí | `true` para reglas con pocos falsos positivos que todo proyecto debería seguir; `false` para reglas discutibles o ruidosas. |
| `effortMinutes` | sí | Tiempo habitual para corregir una incidencia. En los code smells es la deuda técnica, que determina la calificación de mantenibilidad. Una incidencia puede llevar su propio `effortMinutes` cuando el esfuerzo depende del caso (por ejemplo, proporcional a cuánto supera una función un umbral). |
| `scope` | no | `main` (código de producción), `test` o `all`. Predeterminado: `all` para los bugs, `main` para los demás tipos. Lo aplica el core; el plugin analiza los archivos de pruebas como cualquier otro. |
| `description` | sí | Qué notifica la regla, en una o dos frases. |
| `rationale` | sí | Por qué importa, **con tus propias palabras**, en consonancia con las referencias. |
| `exceptions` | no | Casos que la regla no notifica a propósito. |
| `noncompliantExample`, `compliantExample` | no, pero se espera | Fragmentos completos y sintácticamente válidos en el lenguaje del plugin. Tus pruebas deben comprobar que el primero activa la regla y el segundo no. |
| `params[]` | no | `{ name, description, type, default }`; `name` coincide con `^[a-zA-Z][a-zA-Z0-9]*$`, `type` es `integer`, `number`, `string` o `boolean`. El core comprueba el tipo del valor configurado y, si no es correcto, usa el predeterminado con una advertencia. |
| `references[]` | sí, al menos uno | `{ publisher, id?, title, url }`, `url` debe empezar por `https://`. |
| `supersedes[]` | no | Id de las reglas que esta sustituye cuando se ejecuta. Pensado para paquetes de reglas (consulta [Escribir un plugin](plugins.html#language-plugins-and-rule-packs)). |

### Referencias

Cada regla cita al menos una fuente publicada por una autoridad en la materia, con un enlace a la sección exacta:

- la especificación del lenguaje o la documentación del proveedor (la especificación de Go, la Python Language Reference y las PEP, Microsoft Learn, docs.oracle.com);
- un estándar: MITRE CWE, ISO/IEC 5055 (OMG ASCQM), NIST, las RFC del IETF, las hojas de referencia de OWASP para seguridad;
- el artículo original en el caso de una métrica (McCabe para la complejidad ciclomática, Campbell para la complejidad cognitiva).

No cites como autoridad blogs, sitios de preguntas y respuestas ni la documentación de un analizador competidor, y no copies su texto: escribe tú la justificación. Prefiere un `security-hotspot` a una `vulnerability` cuando solo una persona puede decir si el código es explotable. Reúne las referencias de un plugin en un solo módulo ([`plugins/csharp/src/references.ts`]({{tree-url}}/plugins/csharp/src/references.ts) es el modelo) y comprueba cada URL una vez abriéndola.

### Reglas sobre métricas

Las reglas que juzgan una métrica (complejidad de funciones, parámetros, longitud de archivos) leen los mismos valores que devuelves en `functions` y `measures`, con un parámetro para el umbral. Usa los valores predeterminados de los plugins incluidos para juzgar todos los lenguajes por igual: complejidad cognitiva por función superior a 15 (activada de forma predeterminada), complejidad ciclomática superior a 10 (NIST SP 500-235, desactivada de forma predeterminada), más de 7 parámetros (ISO/IEC 5055).

## El análisis del archivo

Esquema: [`file-analysis.schema.json`](schemas/file-analysis.schema.json).

| Campo | Obligatorio | El core lo usa para |
|---|---|---|
| `issues` | sí | Incidencias, calificaciones, deuda técnica, incidencias del código nuevo. |
| `measures` | sí | Medidas de tamaño, complejidad y comentarios del archivo y del proyecto. |
| `functions` | no, pero se espera | Estadísticas de funciones, distribución de la complejidad, hotspots, índice de mantenibilidad. |
| `halstead` | no, pero se espera | Volumen, esfuerzo y bugs estimados de Halstead del archivo y del proyecto. |
| `codeLines` | no, pero se espera | Líneas de código del código nuevo; líneas por cubrir de los archivos ausentes de los informes de cobertura. |
| `executableLines` | no | Líneas por cubrir de los archivos ausentes de los informes de cobertura. |
| `cpdTokens` | no, pero se espera | Detección de duplicaciones. |
| `diagnostics` | no | Advertencias que se muestran con el archivo en el informe. |

Un campo ausente no es lo mismo que uno vacío: sin `functions` los archivos no aportan estadísticas de funciones; sin `cpdTokens` el archivo nunca se compara en busca de duplicaciones; sin `codeLines` el core recurre a las líneas no vacías, lo que incluye por error las líneas de comentario en el código nuevo. Un plugin de lenguaje completo los devuelve todos.

### Posiciones

Cada posición del contrato sigue el `TextRange` de [`common.schema.json`](schemas/common.schema.json):

| Propiedad | Convención |
|---|---|
| Líneas | Empiezan en 1. |
| Columnas | Empiezan en 1 y se cuentan en **unidades de código UTF-16** (como las cadenas de JavaScript, LSP y SARIF). |
| `endColumn` | **Exclusivo**: la columna justo después del último carácter. Un token de un carácter en la columna 5 es `startColumn: 5, endColumn: 6`. |
| Terminadores de línea | `\r\n`, `\n` y `\r`, y solo estos. Un terminador final no empieza una línea nueva. |
| Límites | Dentro de `content`; se permite un intervalo vacío (`end` = `start`), pero no `end` antes de `start`. |

Convierte con cuidado cuando tu analizador sintáctico cuente de otro modo:

| El analizador sintáctico da | Conversión a columna UTF-16 |
|---|---|
| Bytes UTF-8 (`ast.col_offset` de Python, desde 0; `token.Position.Column` de Go, desde 1; los enlaces de tree-sitter para C, Rust y Go, desde 0) | Toma el desplazamiento en bytes desde 0 dentro de la línea, decodifica ese prefijo y cuenta las unidades UTF-16: en Python, `len(line_bytes[:offset].decode("utf-8").encode("utf-16-le")) // 2 + 1`. |
| Puntos de código (cadenas de Python, `char` de Rust) | Cuenta dos veces los caracteres por encima de U+FFFF. |
| Columnas desde 0 | Suma 1. |

También importa cómo se dividen las líneas: `str.splitlines()` de Python divide además en `\v`, `\f`, `\x1c`–`\x1e`, `\x85`, U+2028 y U+2029, así que puede devolver más líneas de las que cuenta Qualis; divide en su lugar por `\r\n|\r|\n`. En JavaScript, `LineIndex` de `@qualis/plugin-api` implementa exactamente estas convenciones (`range(startOffset, endOffset)`, `position(offset)`, `lineText(line)`, `lineCount`).

Las posiciones erróneas no son un problema estético: el core asigna una incidencia al código nuevo por su `startLine`, resalta `range` en la UI y en SARIF, y obtiene el id estable de la incidencia del texto de su primera línea.

### Incidencias

```json
{
  "ruleId": "go:unchecked-error",
  "message": "Check the error returned by \"os.Remove\".",
  "range": { "startLine": 12, "startColumn": 2, "endLine": 12, "endColumn": 22 },
  "secondaryLocations": [{ "range": { "startLine": 8, "startColumn": 6, "endLine": 8, "endColumn": 9 }, "message": "declared here" }],
  "effortMinutes": 5
}
```

| Campo | Reglas |
|---|---|
| `ruleId` | El id de una de **tus** reglas, activada en la petición. Una incidencia de una regla desconocida, desactivada o ajena se descarta con una advertencia en los diagnósticos. |
| `message` | Dice qué cambiar en este caso concreto, en imperativo, nombrando el elemento ("Check the error returned by …"). No repite el nombre de la regla. |
| `range` | El tramo más pequeño que identifica el problema: la llamada, la condición, el nombre de la función, no todo el cuerpo de la función. |
| `secondaryLocations` | Otros lugares **del mismo archivo** que explican la incidencia, cada uno con un mensaje opcional. |
| `effortMinutes` | Sustituye el esfuerzo de la regla en este caso. |

El esquema prohíbe cualquier otra propiedad en una incidencia. Notifica cada problema una vez; cuando dos de tus reglas notificarían lo mismo, haz que una se detenga.

**Id estables.** El core da a cada incidencia un id a partir del id de la regla, la ruta del archivo, el texto de la primera línea de la incidencia sin espacios en los extremos y el orden entre incidencias idénticas en líneas idénticas. El id se conserva al mover el código, de modo que la UI y el historial siguen una incidencia entre análisis mientras el plugin la siga notificando en la misma línea de código.

**El ámbito y las exclusiones son tarea del core.** Devuelve incidencias de todas las reglas activadas en todos los archivos, incluidos los de pruebas: el core descarta las que quedan fuera del `scope` de la regla y las de archivos que el usuario excluyó para esa regla.

### Comentarios de supresión

Los usuarios suprimen incidencias con comentarios. **Los aplica el plugin, no el core.** La sintaxis es la misma en todos los lenguajes, escrita en los comentarios de cada lenguaje:

| Directiva | Suprime |
|---|---|
| `qualis-ignore-line [ruleId, …] [-- reason]` | Las incidencias cuya `startLine` es la línea donde empieza el comentario. |
| `qualis-ignore-next-line [ruleId, …] [-- reason]` | Las incidencias cuya `startLine` es la línea siguiente a aquella donde termina el comentario. |
| `qualis-ignore-file [ruleId, …] [-- reason]` | Las incidencias en cualquier parte del archivo. |

Sin id de reglas, la directiva se aplica a todas las reglas. Los id de reglas se reconocen por el patrón `[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*` antes de un `--` opcional, tras el cual todo es un motivo libre; los id y el motivo se pueden separar con espacios o comas. Las directivas se encuentran en cualquier parte de un comentario, también en los de bloque, nunca en cadenas. Varias directivas para la misma línea se suman.

```go title="example.go"
// qualis-ignore-next-line go:unchecked-error -- best effort cleanup
os.Remove(tmp)
os.Remove(lock) // qualis-ignore-line
```

En JavaScript, reúne todos los comentarios, también los que están al final de una línea de código, como `{ startLine, endLine, text }`, donde `text` es el comentario tal como está escrito, incluidos sus marcadores (`#`, `//`, `/* */`), y usa `Suppressions.parse(comments).isSuppressed(ruleId, range.startLine)` antes de añadir una incidencia. En otro lenguaje, implementa la gramática de la tabla: busca `qualis-ignore-(file|line|next-line)` en el texto del comentario, toma lo que sigue hasta el final del comentario o un `--`, divídelo por cada carácter que no puede formar parte de un id de regla (cualquiera salvo `a-z`, `0-9`, `:` y `-`) y conserva las palabras que coinciden con el patrón de los id de reglas; si no hay ninguna, significa todas las reglas.

### Medidas del archivo

Los ocho valores son obligatorios y son enteros no negativos. Siguen [Métricas](metrics.html); los detalles de más abajo son lo que necesita una implementación.

| Medida | Definición |
|---|---|
| `lines` | Líneas físicas, con las [convenciones de líneas](#positions). Archivo vacío: 0. `"a\n"`: 1. `"a\nb"`: 2. |
| `ncloc` | Líneas que contienen al menos un carácter de un token que no es un comentario. Un token que ocupa varias líneas (una cadena multilínea) cuenta en cada línea donde tiene texto que no está en blanco. Se excluyen las líneas en blanco, las que solo tienen comentarios y las que solo contienen espacios de un token multilínea. |
| `commentLines` | Líneas en las que un comentario tiene texto con al menos una letra o una cifra (clases Unicode L y N). `/*`, `*/`, `//` y `// ------` por sí solos no cuentan. Cada línea de un comentario de bloque se juzga por separado. Una línea con código y comentario cuenta en `ncloc` y en `commentLines`. Los comentarios de documentación son comentarios. |
| `functions` | Número de elementos similares a funciones **con cuerpo**: funciones, métodos, constructores y destructores, accesores de propiedades, operadores, funciones locales y anidadas, lambdas y funciones anónimas. No cuentan las declaraciones abstractas y de interfaz sin cuerpo. Debe ser igual a `functions.length` cuando devuelves `functions`. |
| `classes` | Clases y sus equivalentes que contienen estado y comportamiento (clases, structs, records; tipos struct de Go, structs y enums de Rust con bloques impl, clases de Python). No cuentan las interfaces, los traits, los protocolos ni los alias de tipo. Indica en el README del plugin lo que elegiste para el lenguaje. |
| `statements` | Sentencias ejecutables y declaraciones de variables locales. No cuentan los bloques, las sentencias vacías ni las declaraciones de funciones anidadas. |
| `complexity` | Complejidad ciclomática del archivo: la **suma de la `complexity` de cada función** (incluidas las anidadas, cada una solo con sus propios puntos de decisión) **más los puntos de decisión fuera de cualquier función**. |
| `cognitiveComplexity` | Complejidad cognitiva del archivo: la **suma solo de las funciones de nivel superior** (el valor de una función ya incluye las funciones anidadas en ella) **más los incrementos del código fuera de cualquier función**. |

### Lenguajes sin código

Un lenguaje de configuración o de datos (`.properties`, `.env`, CSV, YAML) no tiene funciones, clases ni decisiones. Devuelve:

- `functions`, `classes`, `complexity`, `cognitiveComplexity`: 0, y ningún campo `functions` ni `halstead`;
- `ncloc` y `codeLines`: las líneas que contienen una entrada (una clave y su valor, un registro), también las líneas de continuación de un valor que ocupa varias;
- `statements`: una por entrada;
- `executableLines`: `[]`. En el archivo no se ejecuta nada, así que no hay nada que cubrir. Sin el campo, un proyecto que importa informes de cobertura contaría cada línea de código del archivo como no cubierta;
- `cpdTokens`: solo si en el lenguaje merece la pena notificar como duplicación los bloques repetidos; si no, omítelo.

### Funciones

Una entrada por cada elemento similar a una función contado en `measures.functions`, incluidos los anidados, en el orden del código fuente:

| Campo | Definición |
|---|---|
| `name` | Lo que buscaría un desarrollador. Califica los métodos con su tipo: `Type.Method`; los accesores como `Property.get` / `Property.set`; los constructores con el nombre del tipo; las funciones anónimas `<lambda>`; las funciones anidadas por su propio nombre. |
| `kind` | `function` (función libre), `method`, `constructor` (constructores y destructores), `accessor` (getters, setters, cuerpos de propiedades), `lambda` (lambdas, clausuras, funciones anónimas), `local-function` (función con nombre declarada dentro de otra). |
| `range` | Toda la declaración, incluidos la firma y el cuerpo. |
| `ncloc` | Líneas de código (como `ncloc`) dentro de `range`, incluidas las funciones anidadas. |
| `parameters` | Parámetros declarados, con un variádico contado una vez; se excluyen los receptores y los `this`/`self` implícitos (`self` y `cls` de Python se escriben pero son receptores: exclúyelos). Una lambda con un parámetro implícito cuenta 1. |
| `complexity` | Complejidad ciclomática: 1 + los puntos de decisión del propio cuerpo de la función, **sin** contar los de las funciones anidadas. |
| `cognitiveComplexity` | Complejidad cognitiva, **incluidas** las estructuras de las funciones anidadas y lambdas (con su incremento de anidamiento). |
| `maxNestingDepth` | Anidamiento más profundo de `if`, bucles, `switch`/`match` y `try` en el cuerpo (el propio cuerpo es profundidad 0; una cadena de `else if` cuenta como un nivel; no se entra en las funciones anidadas). |
| `halstead` | Recuentos de Halstead de los tokens dentro de `range` (incluidas las funciones anidadas). Necesarios para el índice de mantenibilidad de la función. |

La asimetría entre la ciclomática (sin funciones anidadas) y la cognitiva (con ellas) es deliberada: así cuenta McCabe los caminos por rutina y así mide Campbell lo que un lector debe tener en mente, y así lo hacen los plugins incluidos. Síguela para que los totales y los hotspots se puedan comparar entre lenguajes.

### Complejidad ciclomática

1 + uno por cada punto de decisión. Asigna cada construcción de tu lenguaje a la lista de más abajo y documenta el resultado en el README del plugin:

| Cuenta +1 | Ejemplos |
|---|---|
| Sentencia o expresión condicional | `if`, `elif`/`else if` (cada uno), ternario `?:`, expresiones condicionales (`a if c else b`), `guard` |
| Bucle | `for`, `foreach`, `for … in`, `while`, `do … while`, `loop`, el `for` de una comprensión y cada uno de sus filtros `if` |
| Cada caso que se elige por un valor | cada etiqueta `case`, cada rama de una expresión `switch`/`match`; no `default` ni la rama genérica (`_`, `else`) |
| Manejador de excepciones | cada `catch`/`except`/`rescue` |
| Operador de cortocircuito | cada `&&`, `\|\|`, `and`, `or`, `??`, y las asignaciones `&&=`, `\|\|=`, `??=` |

No cuentan: `else`, `default`, `finally`, `try`, `return`, `break`, `continue`, `goto`, el simple `?.`. Los ejemplos de referencia de las pruebas de los plugins incluidos son los criterios de aceptación: en C#, `if (x > 0) … else if (x < 0 && a && b || c) … return y ?? 2;` tiene complejidad 7.

### Complejidad cognitiva

Implementa la especificación de G. Ann Campbell ([Cognitive Complexity: An Overview and Evaluation](https://doi.org/10.1145/3194164.3194186), TechDebt 2018):

| Regla | Detalle |
|---|---|
| **Incremento estructural +1, más el nivel de anidamiento actual** | `if`, ternario, `switch`/`match` (una vez por toda la sentencia, no por caso), cada bucle, cada `catch`. |
| **Incremento híbrido +1, sin suplemento por anidamiento** | `else if`/`elif` y `else`. |
| **Incremento fundamental +1** | `goto`, `break`/`continue` a una etiqueta, cada **secuencia de operadores lógicos iguales** (`a && b && c` es +1; `a && b \|\| c` es +2; los paréntesis no separan una secuencia), cada **llamada recursiva** directa de la función a sí misma. |
| **El nivel de anidamiento aumenta** | dentro del cuerpo de las estructuras anteriores, y dentro de funciones anidadas y lambdas: sus estructuras cuentan para la función que las contiene con ese nivel adicional. |
| **Gratis** | `?.`, `??`, los bloques `try` y `finally`, `return`, `break`/`continue` anticipados sin etiqueta, secuencias simples de sentencias. |

Ejemplos de aceptación, del documento original y de las pruebas de C# ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)): `sumOfPrimes` (dos bucles anidados, un `if`, un `continue` con etiqueta) es 7, `getWords` (un `switch` con cuatro casos) es 1, y la función `if / else if (… && && ||) / else` anterior es 5. Traslada estos ejemplos a tu lenguaje y comprueba que tu plugin devuelve los mismos números.

### Recuentos de Halstead

```json
{ "distinctOperators": 18, "distinctOperands": 25, "totalOperators": 74, "totalOperands": 61 }
```

Recorre en orden los tokens del archivo (o del `range` de la función), sin comentarios ni espacios:

- **Operandos**: identificadores, literales (números, cadenas, caracteres; una cadena simple es un solo operando, mientras que las expresiones dentro de una cadena interpolada cuentan como tokens propios) y las palabras clave que denotan valores: `this`, `self`, `super`, `base`, `true`, `false`, `null`, `nil`, `None`.
- **Operadores**: todos los demás tokens: palabras clave (`if`, `return`, `func`), operadores, puntuación, corchetes y paréntesis de apertura.
- **Los signos de cierre** `)`, `]`, `}` se omiten: una pareja se cuenta una vez, por su signo de apertura.
- Los recuentos de elementos distintos comparan el **texto** del token: `x` usada tres veces es 1 operando distinto, 3 en total.

El core obtiene el vocabulario, la longitud, el volumen, la dificultad, el esfuerzo, el tiempo y los bugs estimados, y el índice de mantenibilidad de cada función con `halstead` (a partir de su volumen, `complexity` y `ncloc`). El recuento lo hace `HalsteadCounter` en `@qualis/plugin-api`.

### Líneas de código y líneas ejecutables

| Campo | Contenido |
|---|---|
| `codeLines` | Los números de línea ordenados que componen `ncloc`, de modo que `codeLines.length` es igual a `ncloc`. |
| `executableLines` | Las líneas que instrumentaría una herramienta de cobertura del lenguaje: sentencias, delimitadores del cuerpo de las funciones cuando la herramienta los cuenta, inicializadores de campos y propiedades. Las declaraciones sin código (interfaces, alias de tipo, miembros abstractos, importaciones) no tienen ninguna. Un archivo que solo contiene declaraciones devuelve `[]`. |

Cuando el proyecto tiene informes de cobertura y el usuario mantiene `coverage.missingFiles: "uncovered"` (el valor predeterminado), un archivo fuente ausente de todos los informes cuenta sus `executableLines` como no cubiertas (o sus `codeLines` cuando faltan las `executableLines`). Devolver solo las líneas que las herramientas de cobertura del lenguaje cuentan de verdad mantiene justa la cobertura de un proyecto con archivos sin probar.

### Tokens para las duplicaciones

```json
[{ "image": "func", "startLine": 3, "endLine": 3 }, { "image": "Load", "startLine": 3, "endLine": 3 }, { "image": "(", "startLine": 3, "endLine": 3 }]
```

El core encuentra clones de tipo 1 (secuencias de tokens idénticas, sin tener en cuenta el formato ni los comentarios) calculando el hash de ventanas de `duplication.minTokens` tokens (100 de forma predeterminada) en todos los archivos de producción; un bloque se notifica cuando además abarca `duplication.minLines` líneas (10 de forma predeterminada). Consulta [Duplicaciones](duplications.html). El plugin proporciona el flujo de tokens:

- cada token en el **orden del código fuente**, con su texto exacto en `image` y las líneas donde empieza y termina;
- **ningún** comentario ni espacio en blanco;
- **sin** las declaraciones de importación del lenguaje (`import`, `using`, `package`, `#include`, `require` en el nivel superior, `use`): las listas de importaciones parecidas no son duplicación;
- no cambies el nombre de los identificadores ni normalices los literales: el core solo notifica copias exactas, y dos archivos deben dar las mismas imágenes para el mismo código.

### Diagnósticos

`{ level: "error" | "warning" | "info", message }`, que se muestra en el informe con la ruta del archivo. Usa una advertencia cuando el archivo tiene errores de sintaxis y los resultados pueden estar incompletos ("Syntax error near line 42; results for this file may be incomplete."), y un error cuando una sola regla falló en este archivo pero el resto del análisis es válido.

## Invariantes

El host valida el esquema, no el significado. Comprueba esto en tus propias pruebas:

| Invariante | Por qué |
|---|---|
| `ncloc ≤ lines`, `commentLines ≤ lines` | De lo contrario, densidades superiores al 100 %. |
| `codeLines.length == ncloc`, cada valor en `1..lines` | El tamaño y la cobertura del código nuevo se calculan a partir de `codeLines`. |
| `executableLines ⊆ codeLines` | Una línea sin código no se puede ejecutar. |
| `functions.length == measures.functions` | Los totales y las medias coinciden. |
| `complexity` == Σ `functions[].complexity` + decisiones fuera de las funciones | El total del archivo no se cuenta dos veces. |
| `functions[].complexity ≥ 1`, `cognitiveComplexity ≥ 0` | Toda función tiene al menos un camino. |
| Intervalos dentro del contenido, `start ≤ end` | Las incidencias fuera del archivo no se muestran, o caen en el código equivocado. |
| El `ruleId` de cada incidencia está en las `rules` de la petición y no está suprimido | De lo contrario se descarta con una advertencia, o reaparecen incidencias suprimidas. |
| Mismo contenido → mismo resultado | Los análisis se comparan a lo largo del tiempo; no dependas de la hora, del azar ni del orden de iteración. |

## Fallos y lo que ven los usuarios

| Qué ocurre | Efecto |
|---|---|
| Manifiesto no válido, `apiVersion` no admitida, id de regla duplicado, dos plugins con el mismo id | El análisis se detiene con un error (código de salida 2). |
| El comando no se puede iniciar | El análisis se detiene: "Cannot start plugin …". |
| `prepare` lanza una excepción o responde con un error | Diagnóstico de error; **no se analiza ningún archivo del plugin**. |
| `analyzeFile` lanza una excepción, responde con un error, supera el límite de tiempo o devuelve un resultado no válido | Diagnóstico de error para ese archivo, y **el archivo queda totalmente fuera del informe**: ni incidencias ni medidas. El análisis continúa y su código de salida no cambia. |
| El proceso termina o se interrumpe | Fallan todas las peticiones pendientes y posteriores: todos los archivos restantes del plugin quedan fuera, cada uno con un diagnóstico de error que incluye el final de stderr. |
| Una línea en stdout que no es JSON | Diagnóstico de advertencia, línea ignorada. |
| Una incidencia de una regla desconocida o desactivada | Incidencia descartada, diagnóstico de advertencia. |

Por eso, **no lances una excepción por un problema en un solo archivo** cuando aún puedas medirlo: interprétalo con recuperación de errores, devuelve lo que sea fiable y añade un diagnóstico de advertencia. Ejecuta cada regla en su propio `try`/`catch` y convierte un fallo en un diagnóstico `error`, como hace [`plugins/csharp/src/index.ts`]({{tree-url}}/plugins/csharp/src/index.ts), para que una regla defectuosa nunca quite un archivo de las medidas. Lanza una excepción solo cuando no se pueda devolver nada fiable.

## Configuración y opciones

Los usuarios activan el plugin en `qualis.config.json` (consulta [Añadir plugins](add-plugins.html)); la lista `plugins` sustituye a la predeterminada:

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    { "module": "qualis-plugin-go", "options": { "goVersion": "1.23" } },
    { "command": "python3", "args": ["tools/qualis_python.py"], "cwd": "tools", "env": { "PYTHONUTF8": "1" }, "options": { "strict": true } }
  ],
  "rules": {
    "go:unchecked-error": "critical",
    "go:function-complexity": { "params": { "max": 15 }, "exclude": ["**/*_gen.go"] }
  }
}
```

| Entrada | Campos |
|---|---|
| Nombre de paquete | `"qualis-plugin-go"` |
| Módulo con opciones | `module`, `options` |
| Comando | `command`, `args`, `cwd` (relativa a la raíz del proyecto), `env` (se añade al entorno de Qualis), `options` |

Las `options` llegan al plugin solo en `prepare`. Que sean pocas, da a cada una un valor predeterminado que funcione, documéntalas en el README y haz fallar `prepare` con el error `-32602` y un mensaje preciso cuando alguna no sea válida. Los ajustes de las reglas (`on`/`off`, gravedad, `params`, `scope`, `exclude`) los resuelve el core: el plugin solo ve la lista `rules` resultante.

## Empaquetado

| Forma | Cómo la indican los usuarios | Notas |
|---|---|---|
| Paquete npm, en el mismo proceso | `"qualis-plugin-go"` | `"type": "module"`, exportación predeterminada, `@qualis/plugin-api` como dependencia (fuera de este repositorio: `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`). Distribuye JavaScript compilado y cualquier archivo de gramática o WebAssembly en `files`. |
| Paquete npm que inicia un proceso | `"qualis-plugin-go"` | La exportación predeterminada devuelve `{ command, args, env }`; el host lo inicia y habla el protocolo. Comprueba los requisitos previos en el módulo (como [`plugins/roslyn/src/index.ts`]({{tree-url}}/plugins/roslyn/src/index.ts) comprueba .NET 10) y devuelve un plugin sustituto cuyo `prepare` explique qué falta, en lugar de fallar al cargarse. |
| Un programa en el repositorio | `{ "command": …, "args": […] }` | No hay nada que instalar, pero el proyecto debe ser [de confianza](#security-and-trust). |

Llama `qualis-plugin-<language>` a un paquete publicado. Declara `engines.node` (Qualis necesita Node.js 20.19 o posterior; un plugin publicado distribuye JavaScript, así que también funciona ahí, mientras que ejecutar directamente el código TypeScript requiere Node.js 22.18). Mantén la `version` del plugin en el manifiesto igual a la del paquete (los plugins incluidos la leen de `package.json`) y añade un README con los lenguajes y extensiones, las opciones, las decisiones sobre métricas para el lenguaje (qué cuenta como clase, punto de decisión o línea ejecutable) y la lista de reglas. Un plugin aportado a este repositorio va en `plugins/<name>` con sus pruebas (consulta [Contribuir](contributing.html)); sus reglas aparecen después en el [catálogo de reglas](rules/index.html) generado.

## Seguridad y confianza

Un plugin se ejecuta con los permisos de la persona que ejecuta `qualis`. Un repositorio que indica su propio código de plugin podría ejecutar cualquier cosa en la máquina que lo analiza, así que el host carga el código que proporciona el proyecto **solo cuando el proyecto es de confianza**:

| Referencia | ¿Se carga sin confianza? |
|---|---|
| Nombre de un paquete instalado con la CLI (los plugins incluidos, o uno instalado junto a ella) | Sí, se resuelve primero desde la instalación de la CLI, así que una copia en `node_modules` del proyecto no puede sustituirlo. |
| Nombre de un paquete instalado solo en el proyecto analizado | No. |
| Módulo indicado por una ruta (`./tools/plugin.js`) | No. |
| `command` | No, nunca. |

La confianza se da con `qualis analyze --trust` (también `qualis rules --trust`), con `QUALIS_TRUST=1`, o con un sí cuando Qualis pregunta en un terminal. Sin ella, el análisis se detiene con "… runs only when the project is trusted". Cuando el proyecto contiene su propia copia de un plugin incluido, Qualis usa la instalada y añade una advertencia de seguridad al informe.

Qué significa esto para los autores de plugins:

- Indica a los usuarios en el README que el plugin necesita `--trust` cuando se indica por ruta o por comando, y cómo ejecutarlo en la CI (`QUALIS_TRUST=1` en una canalización que analiza su propio repositorio).
- Trata `content` y todos los archivos del proyecto como **entrada no fiable**: nunca evalúes, importes ni ejecutes código del proyecto analizado, y nunca ejecutes sus scripts de compilación, salvo que ese sea el propósito documentado del plugin y una opción lo active.
- No uses la red durante un análisis; los análisis deben funcionar sin conexión y no deben enviar código a ninguna parte.
- Escribe solo en una carpeta temporal que tú crees y elimines, nunca en el proyecto.
- Lee archivos solo dentro de `baseDir`; el core ya rechaza los enlaces simbólicos que salen del proyecto, no los sigas tú.
- Limita el trabajo por archivo (recursión profunda, literales enormes) para que un archivo hostil no pueda bloquear el plugin más allá del límite de 2 minutos.

## Pruebas y validación

### 1. Pruebas unitarias con fragmentos

Analiza cadenas de código con todas las reglas activadas y sus parámetros predeterminados, como hace [`plugins/csharp/test/helpers.ts`]({{tree-url}}/plugins/csharp/test/helpers.ts):

```ts title="test/helpers.ts"
import type { FileAnalysis } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

export async function analyzeSnippet(code: string, params: Record<string, Record<string, number | string | boolean>> = {}): Promise<FileAnalysis> {
  const plugin = await createPlugin(); // a default export that is the plugin object itself: use it as it is
  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...params[r.id] },
  }));
  return plugin.analyzeFile({ file: { path: "snippet.go", absolutePath: "/virtual/snippet.go", language: "go" }, content: code, rules });
}
```

Cubre al menos:

- **Los ejemplos de cada regla**: el no conforme activa la regla, el conforme no ([`plugins/csharp/test/rules.test.ts`]({{tree-url}}/plugins/csharp/test/rules.test.ts), "rule examples").
- **Los metadatos de las reglas**: al menos una referencia `https://` por regla y una justificación de verdad.
- **Las métricas frente a valores de referencia**: los ejemplos de complejidad cognitiva del documento original, los recuentos ciclomáticos por construcción, `lines`/`ncloc`/`commentLines` en un archivo con líneas en blanco, comentarios de bloque, comentarios decorativos, una cadena multilínea, finales `\r\n`, y un archivo sin salto de línea final ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)).
- **Las posiciones**: una incidencia después de texto no ASCII (`"é"`, un emoji) en la misma línea, para demostrar las columnas UTF-16.
- **Las supresiones**: cada directiva, con y sin id de reglas, con un motivo.
- **Los parámetros**: un umbral cambiado mediante `params` cambia el resultado.
- **Los errores de sintaxis**: un archivo roto sigue devolviendo medidas y un diagnóstico de advertencia.

### 2. Prueba del contrato a través del host

Carga el plugin con el mismo cargador que la CLI. `PluginLoader.load` de `@qualis/core` (fuera de este repositorio: `npm install @qualis/core@npm:{{npm-scope}}/qualis-core`) valida el manifiesto, y con `validateModuleResults: true` valida cada resultado con el esquema, tanto en módulos como en procesos:

```js title="contract.mjs"
import { PluginLoader } from "@qualis/core";

const log = { log: (level, message) => console.error(level, message) };
const plugin = await PluginLoader.load(
  { command: "python3", args: ["qualis_python.py"] }, // or "qualis-plugin-go", or { module: "./dist/index.js" }
  { baseDir: process.cwd(), trustProject: true, validateModuleResults: true, log },
);
try {
  const rules = plugin.manifest.rules.map((r) => ({ id: r.id, params: Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])) }));
  const file = { path: "sample.py", absolutePath: `${process.cwd()}/sample.py`, language: "python" };
  await plugin.prepare(process.cwd(), [file], rules, log);
  const result = await plugin.analyzeFile({ file, content: "try:\n    x()\nexcept:\n    pass\n", rules });
  console.log(result.issues.map((i) => i.ruleId), result.measures);
} finally {
  await plugin.dispose();
}
```

Un resultado no válido lanza un `PluginError` que enumera cada infracción con su JSON pointer, por ejemplo `/issues/0/range/startColumn must be >= 1`.

### 3. La comprobación del contrato

`qualis plugin check <module>`, o `qualis plugin check --command <program> [args…]` para un plugin de proceso, carga el plugin como lo hace la CLI y, para cada regla, analiza sus ejemplos: el no conforme debe activar la regla (en cualquier tipo de archivo de su lenguaje) y el conforme no. Una regla que examina varios archivos los nombra en sus ejemplos: un comentario que contiene solo la ruta (`// order.ts`, `# order.rb`) inicia cada uno. Comprueba cada resultado con los esquemas y las [invariantes](#invariants) (medidas que concuerdan, incidencias dentro del contenido y de las reglas activadas, el mismo resultado dos veces) y enumera lo que encontró; una regla sin ejemplos es una advertencia. Termina con 1 cuando el plugin incumple el contrato, así que puede ejecutarse en tu CI. Ejecuta el plugin sin la pregunta de confianza, porque eres tú quien indica su propio código; no lo uses con un plugin en el que no confías. Solo comprueba lo que ejercitan los ejemplos: el significado de una medida (si una línea de comentario tiene texto), las supresiones y las posiciones después de texto no ASCII corresponden a tus propias pruebas. Los plugins incluidos y los ejemplos de los tutoriales la superan en las pruebas de este repositorio.

### 4. Prueba rápida del protocolo

En un plugin de proceso, comprueba a mano el intercambio: una línea de entrada, una de salida y nada más en stdout.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":2,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":3,"method":"nope"}' \
  '{"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 qualis_python.py
```

Espera cuatro líneas: el manifiesto, el error `-32602`, el error `-32601` y `null`; después el proceso termina.

### 5. De principio a fin en repositorios reales

```bash
qualis rules --trust                                       # the rules load, with their default state
qualis analyze --trust --strict-plugins --verbose --issues
qualis validate                                            # the report matches report.schema.json
```

`--strict-plugins` valida también los resultados de los plugins en el mismo proceso; `--verbose` muestra tus registros `debug` e `info`. Después lee `diagnostics` en el informe: no debe haber `analysis failed` ni ninguna entrada `ignored`. Ejecútalo en varios proyectos reales de código abierto del lenguaje, incluidos uno grande (con un tiempo por archivo muy por debajo del límite) y uno con errores de sintaxis, y compara a mano algunos archivos con las herramientas del propio lenguaje: recuentos de líneas con `cloc` o `scc`, complejidad con el linter más asentado, líneas ejecutables con su herramienta de cobertura.

## Lista de comprobación antes de publicar

- [ ] Manifiesto válido; los id siguen los patrones; extensiones en minúsculas.
- [ ] Cada regla tiene un nombre preciso, una descripción, una justificación con tus propias palabras, al menos una referencia autorizada y ejemplos probados.
- [ ] `qualis plugin check` se supera.
- [ ] Solo notifican las reglas activadas; las reglas se omiten para los lenguajes que no enumeran.
- [ ] Se respetan los comentarios de supresión, en sus tres formas.
- [ ] Posiciones desde 1, columnas UTF-16, final exclusivo, líneas `\r\n`/`\n`/`\r`.
- [ ] Las ocho medidas, más `functions` (con `halstead`), `halstead`, `codeLines`, `executableLines`, `cpdTokens`.
- [ ] La complejidad ciclomática y la cognitiva reproducen los ejemplos de referencia; se cumplen las [invariantes](#invariants).
- [ ] Un archivo con errores de sintaxis se mide y recibe un diagnóstico de advertencia; el fallo de una regla se convierte en un diagnóstico de error.
- [ ] Solo mensajes del protocolo en stdout; los errores, como errores JSON-RPC; `apiVersion` no admitida rechazada.
- [ ] Sin red, sin ejecutar código del proyecto, sin escribir en el proyecto.
- [ ] `qualis analyze --trust --strict-plugins` en repositorios reales: ningún `analysis failed`, ninguna incidencia ignorada.
- [ ] README: lenguajes, extensiones, opciones, decisiones sobre métricas, lista de reglas, requisito de confianza.
