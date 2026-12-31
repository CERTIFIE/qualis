---
title: 教程：用任意语言编写插件
description: 把 Qualis 插件写成一个通过 stdin 和 stdout 使用 JSON-RPC 通信的独立程序，逐条讲解消息，并附带一个可用的 Python 插件的完整代码。
source: 0b04fdf175f980ae
---
插件不一定要用 JavaScript 编写。任何程序都可以是插件：宿主启动它，双方通过它的标准输入和输出交换 **JSON-RPC 2.0** 消息，每行一个 JSON 对象。本教程只用标准库，以 Python 为 CSV 文件编写一个语言插件，包含两条取自 RFC 4180 的规则：字段数多于或少于标题行的记录，以及用空格填充的字段。这里展示的每个文件都是 Qualis 测试实际运行的代码。

使用 Python 是因为大多数读者都能看懂；在 C#、Go、Rust 或 Java 中协议完全相同。[语言插件指南](language-plugins.html#the-process-protocol)是协议的完整参考。

## 1. 对话

宿主一次发送一个请求，并等待每个回应。请求带有 `id`；回应会重复该 id，并附带 `result` 或 `error`。

| 步骤 | 宿主发送 | 插件回应 |
|---|---|---|
| 1 | `initialize` `{ apiVersion: 1, host: { name, version } }` | 它的清单：id、名称、版本、语言、规则 |
| 2 | `prepare` `{ baseDir, files, options, rules }` | `null`，在完成可能需要的整个项目的工作之后 |
| 3 | `analyzeFile` `{ file, content, rules }`，每个文件一次 | 一个文件分析：问题和度量 |
| 4 | `shutdown` `{}` | `null` |
| 5 | `exit` 通知（没有 `id`） | 进程退出 |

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

三条规则保证对话正常进行：

- **stdout 只传输协议消息**，每行一条，每条之后都要刷新缓冲区。写到那里的任何其他内容都会成为报告中的警告。请把自己的日志写到 stderr，或作为 `log` 通知发送给宿主（`warning` 和 `error` 会出现在报告中）。
- **回应每一个请求**，即使是无法处理的请求，也要用错误对象回应。忽略您不认识的通知。
- **位置**是从 1 开始的行和列，列按 UTF-16 代码单元计数，结束列不包含在内（[位置](language-plugins.html#positions)）。因此下面的插件用 `width()` 计算列：`é` 是一个单元，一个表情符号是两个。

## 2. 错误

对失败的请求，用 JSON-RPC 错误回应。宿主会向用户显示它的 `message`，因此请在其中说明应该怎么做。

| 代码 | 何时使用 |
|---|---|
| `-32700` | 某一行不是有效的 JSON；用 `"id": null` 回应。 |
| `-32601` | 插件不认识的方法。 |
| `-32602` | 插件无法接受的参数，例如它不支持的 `apiVersion`。 |
| `-32603` | 任何其他失败。 |

## 3. 插件

顶部的清单声明了语言（以 `.csv` 结尾的文件）和两条规则，每条规则都有来源、理由和示例，与 [TypeScript 教程](plugin-tutorial.html#2-describe-the-plugin-and-its-rules)相同。`analyze_file` 解析它收到的文本（绝不解析磁盘上的文件：位置都是针对这段文本的），`main` 则是协议循环。

{{include:examples/csv-plugin/plugin.py}}

## 4. 手动与它对话

进程插件不需要 Qualis 也能试用：向它的输入写入请求，然后读取它的回应。

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"me","version":"1"}}}' \
  'not json' \
  '{"jsonrpc":"2.0","id":2,"method":"analyzeFile","params":{"file":{"path":"a.csv","absolutePath":"/a.csv","language":"csv"},"content":"a,b\n1, 2\n","rules":[{"id":"csv:padded-field","params":{}}]}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 plugin.py
```

第二个回应是错误 `-32700`；第三个报告了第 2 行第 3 至 5 列带填充的字段 ` 2`。

## 5. 使用并检查

在要分析的项目的 `qualis.config.json` 中指定命令：

```json title="qualis.config.json"
{
  "plugins": [{ "command": "python3", "args": ["tools/csv-plugin/plugin.py"] }]
}
```

由命令启动的插件属于项目的代码：`qualis analyze` 在运行它之前会先询问（`--trust` 表示同意）。要按照契约检查插件（每条规则的示例、范围、度量、协议）：

```bash
qualis plugin check --command python3 tools/csv-plugin/plugin.py
```

如需分享，请连同一个返回该命令的小型 JavaScript 模块一起发布，这样用户就能像安装其他插件一样用 npm 安装它（[在 npm 上发布进程插件](plugins.html#publishing-a-process-plugin-on-npm)）。
