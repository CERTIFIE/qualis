---
title: Tutorial: a plugin in any language
description: Write a Qualis plugin as a separate program that speaks JSON-RPC over stdin and stdout, message by message, with the complete code of a working plugin in Python.
---
A plugin does not have to be JavaScript. Any program can be one: the host starts it, and they exchange **JSON-RPC 2.0** messages over its standard input and output, one JSON object per line. This tutorial writes a language plugin for CSV files in Python, with the standard library only, and two rules taken from RFC 4180: a record with more or fewer fields than the header, and a field padded with spaces. Every file shown here is the code the Qualis test suite runs.

Python is used because most readers can follow it; the protocol is the same in C#, Go, Rust or Java. The [Language plugin guide](language-plugins.html#the-process-protocol) is the complete reference of the protocol.

## 1. The conversation

The host sends requests one at a time and waits for each answer. A request has an `id`; the answer repeats it, with a `result` or an `error`.

| Step | The host sends | The plugin answers |
|---|---|---|
| 1 | `initialize` `{ apiVersion: 1, host: { name, version } }` | its manifest: id, name, version, languages, rules |
| 2 | `prepare` `{ baseDir, files, options, rules }` | `null`, after any project-wide work |
| 3 | `analyzeFile` `{ file, content, rules }`, once per file | a file analysis: issues and measures |
| 4 | `shutdown` `{}` | `null` |
| 5 | the notification `exit` (no `id`) | the process exits |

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

Three rules keep the conversation working:

- **stdout carries only protocol messages**, one per line, flushed after each. Anything else written there becomes a warning in the report. Write your own logs to stderr, or send them to the host as `log` notifications (`warning` and `error` appear in the report).
- **Answer every request**, also the ones you cannot serve, with an error object. Ignore the notifications you do not know.
- **Positions** are 1-based lines and 1-based columns counted in UTF-16 code units, the end column excluded ([Positions](language-plugins.html#positions)). The plugin below counts columns with `width()` for that reason: `é` is one unit, an emoji two.

## 2. Errors

Answer a request that fails with a JSON-RPC error. The host shows its `message` to the user, so make it say what to do.

| Code | When |
|---|---|
| `-32700` | A line that is not valid JSON; answer with `"id": null`. |
| `-32601` | A method the plugin does not know. |
| `-32602` | Params the plugin cannot accept, such as an `apiVersion` it does not speak. |
| `-32603` | Any other failure. |

## 3. The plugin

The manifest at the top declares the language (files ending in `.csv`) and the two rules, each with its source, its rationale and its examples, as in the [TypeScript tutorial](plugin-tutorial.html#2-describe-the-plugin-and-its-rules). `analyze_file` parses the text it receives (never the file on disk: positions refer to this text), and `main` is the loop of the protocol.

{{include:examples/csv-plugin/plugin.py}}

## 4. Talk to it by hand

A process plugin can be tried without Qualis: write requests to its input and read its answers.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"me","version":"1"}}}' \
  'not json' \
  '{"jsonrpc":"2.0","id":2,"method":"analyzeFile","params":{"file":{"path":"a.csv","absolutePath":"/a.csv","language":"csv"},"content":"a,b\n1, 2\n","rules":[{"id":"csv:padded-field","params":{}}]}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 plugin.py
```

The second answer is the error `-32700`; the third reports the padded field ` 2` on line 2, columns 3 to 5.

## 5. Use it, and check it

Name the command in the `qualis.config.json` of the project to analyse:

```json title="qualis.config.json"
{
  "plugins": [{ "command": "python3", "args": ["tools/csv-plugin/plugin.py"] }]
}
```

A plugin started by a command is code of the project: `qualis analyze` asks before it runs it (`--trust` answers yes). To check the plugin against the contract (the examples of every rule, the ranges, the measures, the protocol):

```bash
qualis plugin check --command python3 tools/csv-plugin/plugin.py
```

To share it, publish it with a small JavaScript module that returns the command, so that users install it with npm like any plugin ([Publishing a process plugin on npm](plugins.html#publishing-a-process-plugin-on-npm)).
