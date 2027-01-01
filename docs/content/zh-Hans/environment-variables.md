---
title: 环境变量
description: 在部署前列出代码读取的环境变量，以及新代码添加的环境变量。
source: f4ba1478b837d8ff
---
如果代码读取的某个变量在新环境中没有值，部署就可能失败。`qualis analyze` 会列出全部变量，便于您在部署前检查。

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

Web UI 的 **环境变量** 选项卡显示同样的列表，并链接到每个位置；**复制名称** 会将其复制为 `.env` 文件所用的 `NAME=` 行。脚本可通过 `qualis result --json` 获取。该列表既不影响质量门禁，也不影响退出码。

## 列出哪些内容

- **No default in the code**（无默认值）：至少有一处读取该变量时，没有说明缺失时使用什么。空文本（`?? ""`）和抛出错误都不算默认值。
- **With a default in the code**（有默认值）：每一处都有默认值，例如 `process.env.PORT ?? "3000"`。请检查它是否适合部署环境。
- **new**（新）：该变量由[新代码](new-code.html)添加。如果新代码只是移动了它，或多在一处读取它，则不算新变量。

在[解决方案](several-projects.html)中，摘要会汇总所有项目的变量，而每个项目的报告只包含自己的变量。

## 在哪里查找

查找的文件取自[配置](configuration.html#files)（`include`、`exclude`），不含测试代码。这些语言不需要插件。

| 语言或文件 | 识别的内容 |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | `NAME=` 行（仅名称） |
| `compose.yml`, `docker-compose.yml` | `$NAME`、`${NAME}`、`${NAME:-default}` |

## 只有名称，绝无值

报告包含每个变量的名称以及读取它的位置。值绝不会进入报告，默认值和 `.env.example` 中的值也不例外；Qualis 也不会查看您计算机上的变量。不会读取 `.env` 文件。

## 局限

- 由代码计算出的名称，或传给库的整个环境（`schema.parse(process.env)`），无法列出：这些位置会单独显示，供您手动检查。将变量写入 `.env.example`，就能在那里找到它们。
- 由框架自行映射到变量的配置不会列出，例如 .NET 中 `appsettings.json` 的键。
- 依赖项读取的变量不会列出。
- 由系统、终端或流水线提供的变量会被忽略，例如 `PATH`、`HOME` 或 `CI`。
