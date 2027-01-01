---
title: Environment variables
description: List the environment variables the code reads, and the ones the new code adds, before a deploy.
---
A deploy can fail because a variable that the code reads has no value in the new environment. `qualis analyze` lists them all, so that you can check them before you deploy.

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

The **Environment** tab of the web UI shows the same list with a link to each place, and **Copy the names** copies it as lines `NAME=` for a `.env` file. `qualis result --json` has it for a script. The list changes neither the quality gate nor the exit code.

## What is listed

- **No default in the code**: at least one place reads the variable without saying what to use in its absence. An empty text (`?? ""`) and an error are not defaults.
- **With a default in the code**: every place has one, as in `process.env.PORT ?? "3000"`. Check that it is right for the environment you deploy to.
- **new**: the [new code](new-code.html) adds the variable. One that the new code only moves, or reads in one more place, is not new.

In a [solution](several-projects.html), the summary puts the variables of all the projects together, and the report of each project has its own.

## Where they are looked for

The files are the ones of the [configuration](configuration.html#files) (`include`, `exclude`), less the test code. The languages do not need a plugin.

| Language or file | What is recognised |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | `NAME=` lines (the names only) |
| `compose.yml`, `docker-compose.yml` | `$NAME`, `${NAME}`, `${NAME:-default}` |

## Names, never values

The report has the name of each variable and the places that read it. The values, also the defaults and those of `.env.example`, never enter it, and Qualis does not look at the variables of your computer. `.env` files are not read.

## Limits

- A name that the code computes, or the whole environment passed to a library (`schema.parse(process.env)`), cannot be listed: those places are shown apart, to check by hand. List the variables in `.env.example` and they are found there.
- Configuration that a framework maps to variables by itself, such as the keys of `appsettings.json` in .NET, is not listed.
- Variables read by the dependencies are not listed.
- Variables that the system, the terminal or the pipeline gives, such as `PATH`, `HOME` or `CI`, are left out.
