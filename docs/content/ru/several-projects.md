---
title: Несколько проектов в одной папке
description: Монорепозитории, workspaces и решения .NET: анализ папки как одного проекта или как решения с отчётом на каждый проект.
source: be722da6a807164b
---
Папка, в которой запущена `qualis analyze`, — это проект, и её `.qualis/` содержит анализ всего, что в ней есть. Если в папке явно несколько проектов, как в монорепозитории с workspaces или решении .NET с несколькими `.csproj`, Qualis не решает сам, проект это или решение: он спрашивает один раз и сохраняет ответ в `qualis.config.json`, поэтому вопрос не повторяется, а CI делает то же, что и компьютер разработчика.

## Как Qualis находит проекты

До запуска плагинов Qualis просматривает манифесты внутри папки на глубину до 4 уровней. Файлы, которые игнорирует git, скрытые папки, а также `node_modules`, `bin`, `obj`, `dist`, `build`, `out`, `coverage`, `target` и `vendor` пропускаются. Вложенная папка считается проектом, если в ней есть:

| Признак | Примечания |
|---|---|
| Объявление workspace в корне: `pnpm-workspace.yaml` или `workspaces` в корневом `package.json` (npm, Yarn, Bun) | Проекты JavaScript — это в точности пакеты workspace. |
| `package.json` с полем `name` | Если нет объявлений workspace. Манифесты в папках `test`, `tests`, `__tests__` и `fixtures` — это тестовые данные, а не проекты. |
| A `.csproj` | Каждый `.csproj` — проект; `.sln` или `.slnx` их не объединяет, а лишь даёт решению имя по умолчанию. Тестовые проекты (`*.Tests.csproj`, `*.Test.csproj`, `<IsTestProject>true</IsTestProject>`) показываются, но по умолчанию не выбраны: их отчёты о тестах и покрытии относятся к проектам, которые они проверяют. |
| `qualis.config.json` или `.qualis/report.json` | Кто-то уже настроил или проанализировал её отдельно. |

Сам корень к ним никогда не относится, а проект внутри другого проекта — его часть. Qualis спрашивает, если находит **не менее двух проектов**, не считая тестовых; папка с одним проектом анализируется как прежде.

## Вопрос

В терминале `qualis analyze` (и `qualis init`) показывают, что нашли, и спрашивают:

```text
$ qualis analyze
This folder contains 5 projects:
  packages/core               package.json       @gitcat/core
  packages/desktop            package.json       @gitcat/desktop
  packages/mcp-server         package.json       @gitcat/mcp-server
  packages/vscode-extension   package.json       @gitcat/vscode-extension
  packages/website            package.json       @gitcat/website

How should Qualis analyse it?
  1) As one project: one report for the whole folder
  2) As a solution: one report per project, grouped as a solution
  3) As a solution, choosing the projects
Choice [1-3]: 2
Solution name [gitcat]:
Save this in qualis.config.json? [Y/n] y
```

Ответ сохраняется в `qualis.config.json` корня (файл создаётся, если его нет):

```json title="qualis.config.json"
{ "layout": "project" }
```

или

```json title="qualis.config.json"
{
  "solution": {
    "name": "gitcat",
    "projects": ["packages/*"]
  }
}
```

`projects` принимает папки и шаблоны glob относительно корня (`packages/*`; `!` в начале исключает), поэтому новые пакеты добавляются без правок. Если выбраны все пакеты workspace, Qualis сохраняет сами шаблоны workspace. Без `projects` или с `"layout": "solution"` участники — это проекты, которые Qualis находит при каждом запуске. Если не сохранить выбор, он действует только на этот запуск, а следующий спросит снова.

## В CI

Конвейер ответить не может. Если вопрос нужно задать, а терминала нет (или задана `CI`), `qualis analyze` **завершается с кодом 2 без анализа**:

```text
error: this folder contains 5 projects (packages/core, packages/desktop, …).
Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)
or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]
Run `qualis init` in a terminal to choose interactively.
```

Из-за молчаливого значения по умолчанию CI давала бы не тот результат, что компьютер разработчика. Закоммитьте сохранённый выбор или передайте его в командной строке: `--as project`, `--as solution` и `--projects <glob,...>` (подразумевает `--as solution`) также заменяют сохранённый выбор на один запуск.

## Что записывает анализ решения

- Каждый проект анализируется как обычный проект из своей папки: со своими `.qualis/report.json` и `history/`, своим ключом и именем (из его конфигурации, иначе имя пакета или `.csproj`). Шаблоны glob отчётов о покрытии и тестах ищутся **в папке каждого проекта**, поэтому `coverage/lcov.info` — это покрытие проекта, в котором он лежит, а у проекта без отчёта покрытия нет, и он не размывает показатели остальных.
- Корень получает `.qualis/solution.json` — небольшой указатель ([solution.schema.json](schemas/solution.schema.json)): имя решения и для каждого участника папку, ключ, имя, последний отчёт и [теги](configuration.html#what-a-project-is-made-of), а также теги всего решения. Сводные метрики вычисляются по последнему отчёту каждого участника.
- Терминал показывает сводку решения: по строке на проект с порогом, оценками, покрытием и замечаниями, худшую оценку каждого вида и покрытие с весом по строкам, подлежащим покрытию, с числом проектов, у которых оно есть. Код завершения — `1`, если не пройден порог качества хотя бы одного проекта, и `2`, если проект не удалось проанализировать.
- [Qualis UI](web-ui.html) импортирует папку с `.qualis/solution.json` как решение с этим именем и этими проектами.

Запуск `qualis analyze` в папке участника анализирует только этот проект с теми же настройками, что и в решении, и обновляет его отчёт: в решении никогда не остаётся устаревших чисел.

## Конфигурация проектов

Проект решения использует конфигурацию корня, **поверх** которой действует его собственный `qualis.config.json`, если он есть, как `extends` в ESLint или tsconfig:

- `rules` объединяются по идентификатору правила: проект может отключить или настроить одно правило, не повторяя остальные;
- `qualityGate` заменяется целиком: порог — это одно решение, а объединение условий дало бы порог, которого никто не писал;
- остальные разделы (`coverage`, `tests`, `externalIssues`, `duplication`, `newCode`, `ratings`, `output`) объединяются по ключам; массивы (`exclude`, шаблоны отчётов, `plugins`) заменяются, а не склеиваются, чтобы проект мог убрать запись;
- шаблоны glob (`include`, `exclude`, шаблоны отчётов, тестовые исходники) сопоставляются внутри проекта, из какого бы файла они ни пришли; локальные пути плагинов из файла корня остаются относительными к корню;
- `project`, `layout` и `solution` описывают корневую папку и не наследуются;
- `"extends": false` в файле проекта полностью игнорирует настройки корня.
