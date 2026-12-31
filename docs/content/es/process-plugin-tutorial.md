---
title: Tutorial: plugin en cualquier lenguaje
description: Escribe un plugin de Qualis como un programa aparte que habla JSON-RPC por stdin y stdout, mensaje a mensaje, con el código completo de un plugin en Python que funciona.
source: 0b04fdf175f980ae
---
Un plugin no tiene por qué ser JavaScript. Cualquier programa puede serlo: el host lo inicia e intercambian mensajes **JSON-RPC 2.0** por su entrada y salida estándar, un objeto JSON por línea. Este tutorial escribe un plugin de lenguaje para archivos CSV en Python, solo con la biblioteca estándar, y dos reglas tomadas de RFC 4180: un registro con más o menos campos que la cabecera, y un campo rellenado con espacios. Cada archivo mostrado aquí es el código que ejecutan las pruebas de Qualis.

Se usa Python porque la mayoría de los lectores puede seguirlo; el protocolo es el mismo en C#, Go, Rust o Java. La [Guía de plugins de lenguaje](language-plugins.html#the-process-protocol) es la referencia completa del protocolo.

## 1. La conversación

El host envía las peticiones de una en una y espera cada respuesta. Una petición tiene un `id`; la respuesta lo repite, con un `result` o un `error`.

| Paso | El host envía | El plugin responde |
|---|---|---|
| 1 | `initialize` `{ apiVersion: 1, host: { name, version } }` | su manifiesto: id, nombre, versión, lenguajes, reglas |
| 2 | `prepare` `{ baseDir, files, options, rules }` | `null`, después del posible trabajo sobre todo el proyecto |
| 3 | `analyzeFile` `{ file, content, rules }`, una vez por archivo | un análisis del archivo: incidencias y medidas |
| 4 | `shutdown` `{}` | `null` |
| 5 | la notificación `exit` (sin `id`) | el proceso termina |

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"{{version}}"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"csv","name":"CSV",…}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[…],"options":{},"rules":[…]}}
← {"jsonrpc":"2.0","method":"log","params":{"level":"debug","message":"1 CSV files to analyse"}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"people.csv",…},"content":"name,age\nAda, 36,London\n","rules":[…]}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…},"codeLines":[1,2]}}
→ {"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}
← {"jsonrpc":"2.0","id":4,"result":null}
→ {"jsonrpc":"2.0","method":"exit"}
```

Tres reglas mantienen en marcha la conversación:

- **stdout solo lleva mensajes del protocolo**, uno por línea, con un vaciado del búfer después de cada uno. Cualquier otra cosa escrita ahí se convierte en una advertencia en el informe. Escribe tus registros en stderr, o envíalos al host como notificaciones `log` (`warning` y `error` aparecen en el informe).
- **Responde a todas las peticiones**, también a las que no puedes atender, con un objeto de error. Ignora las notificaciones que no conozcas.
- **Las posiciones** son líneas y columnas que empiezan en 1, con las columnas contadas en unidades de código UTF-16 y la columna final excluida ([Posiciones](language-plugins.html#positions)). Por eso el plugin siguiente cuenta las columnas con `width()`: `é` es una unidad, un emoji son dos.

## 2. Errores

Responde a una petición que falla con un error JSON-RPC. El host muestra su `message` al usuario, así que haz que diga qué hacer.

| Código | Cuándo |
|---|---|
| `-32700` | Una línea que no es JSON válido; responde con `"id": null`. |
| `-32601` | Un método que el plugin no conoce. |
| `-32602` | Parámetros que el plugin no puede aceptar, como una `apiVersion` que no habla. |
| `-32603` | Cualquier otro fallo. |

## 3. El plugin

El manifiesto del principio declara el lenguaje (archivos que terminan en `.csv`) y las dos reglas, cada una con su fuente, su justificación y sus ejemplos, como en el [tutorial de TypeScript](plugin-tutorial.html#2-describe-the-plugin-and-its-rules). `analyze_file` interpreta el texto que recibe (nunca el archivo del disco: las posiciones se refieren a este texto), y `main` es el bucle del protocolo.

{{include:examples/csv-plugin/plugin.py}}

## 4. Hablar con él a mano

Un plugin de proceso se puede probar sin Qualis: escribe peticiones en su entrada y lee sus respuestas.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"me","version":"1"}}}' \
  'not json' \
  '{"jsonrpc":"2.0","id":2,"method":"analyzeFile","params":{"file":{"path":"a.csv","absolutePath":"/a.csv","language":"csv"},"content":"a,b\n1, 2\n","rules":[{"id":"csv:padded-field","params":{}}]}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 plugin.py
```

La segunda respuesta es el error `-32700`; la tercera notifica el campo con espacios ` 2` en la línea 2, columnas 3 a 5.

## 5. Usarlo y comprobarlo

Indica el comando en el `qualis.config.json` del proyecto que vas a analizar:

```json title="qualis.config.json"
{
  "plugins": [{ "command": "python3", "args": ["tools/csv-plugin/plugin.py"] }]
}
```

Un plugin iniciado por un comando es código del proyecto: `qualis analyze` pregunta antes de ejecutarlo (`--trust` responde que sí). Para comprobar el plugin con el contrato (los ejemplos de cada regla, los intervalos, las medidas, el protocolo):

```bash
qualis plugin check --command python3 tools/csv-plugin/plugin.py
```

Para compartirlo, publícalo con un pequeño módulo de JavaScript que devuelva el comando, de modo que los usuarios lo instalen con npm como cualquier plugin ([Publicar en npm un plugin de proceso](plugins.html#publishing-a-process-plugin-on-npm)).
