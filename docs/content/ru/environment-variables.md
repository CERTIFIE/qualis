---
title: Переменные окружения
description: Перечисляет перед развёртыванием переменные окружения, которые читает код, и те, что добавил новый код.
source: f4ba1478b837d8ff
---
Развёртывание может не удаться, потому что у переменной, которую читает код, нет значения в новом окружении. `qualis analyze` перечисляет их все, чтобы вы могли проверить их заранее.

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

Вкладка **Окружение** веб-интерфейса показывает тот же список со ссылкой на каждое место, а **Скопировать имена** копирует его строками `NAME=` для файла `.env`. Для скриптов он есть в `qualis result --json`. Список не меняет ни порог качества, ни код выхода.

## Что входит в список

- **No default in the code** (нет значения по умолчанию): хотя бы одно место читает переменную, не указывая, что использовать в её отсутствие. Пустая строка (`?? ""`) и ошибка — не значения по умолчанию.
- **With a default in the code** (есть значение по умолчанию): оно есть в каждом месте, как в `process.env.PORT ?? "3000"`. Проверьте, подходит ли оно для окружения, куда вы развёртываете проект.
- **new** (новая): переменную добавил [новый код](new-code.html). Та, которую новый код только переместил или читает ещё в одном месте, новой не считается.

В [решении](several-projects.html) сводка объединяет переменные всех проектов, а отчёт каждого проекта содержит свои.

## Где они ищутся

Файлы берутся из [конфигурации](configuration.html#files) (`include`, `exclude`), кроме тестового кода. Плагин для языка не нужен.

| Язык или файл | Что распознаётся |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | Строки `NAME=` (только имена) |
| `compose.yml`, `docker-compose.yml` | `$NAME`, `${NAME}`, `${NAME:-default}` |

## Имена, но не значения

В отчёте есть имя каждой переменной и места, которые её читают. Значения, в том числе по умолчанию и из `.env.example`, в него никогда не попадают, и Qualis не смотрит на переменные вашего компьютера. Файлы `.env` не читаются.

## Ограничения

- Имя, которое код вычисляет, или всё окружение, переданное библиотеке (`schema.parse(process.env)`), перечислить нельзя: такие места показаны отдельно, для проверки вручную. Перечислите переменные в `.env.example`, и они будут найдены там.
- Конфигурация, которую фреймворк сам связывает с переменными, например ключи `appsettings.json` в .NET, в список не входит.
- Переменные, которые читают зависимости, в список не входят.
- Переменные, которые задаёт система, терминал или конвейер, например `PATH`, `HOME` или `CI`, не включаются.
