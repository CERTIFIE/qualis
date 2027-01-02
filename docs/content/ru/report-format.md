---
title: Формат отчёта
description: Структура report.json, опубликованная как JSON Schema, чтобы каждый мог создать программу просмотра.
source: eadadfd6690f92f7
---
`report.json` — единственный интерфейс между анализатором и инструментами, которые показывают его результаты. Анализатор записывает его в папку `.qualis/` проекта, а копии недавних анализов — в `.qualis/history/`. Он описан в [report.schema.json](schemas/report.schema.json) (JSON Schema 2020-12), а его версию указывает `schemaVersion` (сейчас `1.2.0`): в дополнительных версиях поля могут добавляться, но не удаляются и не меняются. Типы TypeScript экспортирует `@qualis/schema`, а `qualis validate` проверяет любой файл.

Все пути указаны относительно корня проекта, с прямой косой чертой. Строки и столбцы нумеруются с 1, столбцы — это кодовые единицы UTF-16, а `endColumn` не включается, как в SARIF.

## Верхний уровень

| Поле | Содержимое |
|---|---|
| `schemaVersion` | Версия формата отчёта. |
| `tool` | Версия Qualis и использованные плагины (идентификатор, версия, транспорт, языки). |
| `project` | `key` и `name`; `tags`: из чего состоит проект (`frontend`, `backend`, `api`, `database`), и `tagFiles`: файл, по которому виден каждый тег. |
| `analysis` | Идентификатор, время начала и окончания, длительность, ревизия и ветка git, точка сравнения нового кода и merge base; если нового кода нет, `newCodeStatus` объясняет почему (`disabled`, `reference-branch` или `unavailable`, с сообщением); `parameters` — настройки, с которыми вычислены оценки, дублирование и покрытие (стоимость разработки строки, пороговые значения сопровождаемости и дублирования, учёт файлов, которых нет в отчётах о покрытии, и настройки проверки зависимостей); `phases` — время каждого этапа (`commands`, `vcs`, `plugins`, `files`, `external issues`, `duplication`, `coverage`, `tests`, `dependencies`, `measures`), чтобы видеть, на что уходит время медленного анализа. |
| `qualityGate` | Имя, `passed` или `failed` и каждое условие с фактическим значением и статусом; у условия без данных есть ещё `reason` и применённая политика `onNoData`. |
| `measures.overall` | Измерения проекта (см. ниже). |
| `measures.newCode` | Измерения нового кода или `null`, если точки сравнения нет. |
| `files` | По записи на каждый проанализированный файл. |
| `issues` | Все замечания. |
| `rules` | Включённые правила с полной документацией, действующей важностью и параметрами. У правил импортированных отчётов есть `plugin: "external"` и объект `external` (`tool`, `ruleId`, `helpUri`). |
| `duplications` | Группы дублирования и их вхождения. |
| `tests` | Импортированные наборы тестов или `null`. |
| `coverageReports` | Прочитанные отчёты о покрытии. |
| `externalIssueReports` | Прочитанные отчёты с внешними замечаниями, если есть. |
| `environment` | [Переменные окружения](environment-variables.html), которые нужны рабочему коду: `variables` (`name`, `hasDefault`, `isNew` и `references`, каждая с `path` и `line`) и `unnamedReads` — места, которые читают окружение, не указывая имени. Значений нет никогда. Отсутствует в отчётах старых версий. |
| `diagnostics` | Предупреждения и ошибки анализа (файлы, которые не удалось разобрать, неизвестные правила, несопоставленные пути покрытия…). |
| `fingerprint` | SHA-256 остальной части отчёта (см. ниже). Отсутствует в отчётах прежних версий. |

## Отпечаток

`fingerprint.value` идентифицирует данные отчёта: стоит изменить одно значение, и он перестаёт совпадать. Чтобы вычислить его, удалите поле `fingerprint`, запишите остальное как канонический JSON ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785): без пробелов, ключи по порядку) и возьмите SHA-256 текста в UTF-8. Переформатирование файла его не меняет.

Он говорит, что данные те же, но не говорит, кто и когда их получил. Тот, кто меняет отчёт, может записать в него и новый отпечаток, поэтому сравнивайте его с копией, хранящейся в другом месте: `qualis validate report.json --fingerprint <sha256>`.

`analysis.vcs.history` содержит число коммитов, ведущих к анализируемой ревизии (`commits` без слияний, `authors`, `authorDays`, `firstDay`, `lastDay`). Имён и адресов в нём нет; в неполном клоне (shallow) он отсутствует.

## Измерения

`measures.overall` содержит размер (`files`, `lines`, `ncloc`, `commentLines`, `commentLinesDensity`, `functions`, `classes`, `statements`), сложность (`complexity`, `cognitiveComplexity`, `complexityDensity`), `functionStats` (средние, максимумы, распределения сложности и сопровождаемости), `halstead` (объём, трудоёмкость, ожидаемые баги), `hotspots`, число `issues` по важности и типу, `ratings`, `technicalDebtMinutes`, `debtRatio`, `duplication`, `coverage` и `tests`. `measures.newCode` содержит подмножество, имеющее смысл для изменённых строк.

## Файлы

```json title="files[n]"
{
  "path": "src/orders/service.ts",
  "language": "typescript",
  "plugin": "typescript",
  "measures": { "lines": 120, "ncloc": 96, "complexity": 18, "cognitiveComplexity": 11, "issues": 2, "duplicatedLines": 0, "maintainabilityIndex": 41, "...": "…" },
  "functions": [
    { "name": "OrderService.place", "kind": "method", "range": { "startLine": 12, "startColumn": 3, "endLine": 40, "endColumn": 4 },
      "ncloc": 25, "parameters": 2, "complexity": 7, "cognitiveComplexity": 9, "maxNestingDepth": 3, "maintainabilityIndex": 48, "halstead": { "volume": 812.4, "...": "…" } }
  ],
  "newLines": [14, 15, 22],
  "coverage": { "coveredLines": [12, 13], "uncoveredLines": [22], "partialLines": [{ "line": 15, "covered": 1, "total": 2 }] }
}
```

`newLines` есть, только если задана точка сравнения нового кода; `coverage` — только если файл есть в отчёте о покрытии; `source` — только с `--include-sources`. `sha256` — это SHA-256 проанализированного содержимого (UTF-8, без метки порядка байтов): программа просмотра, читающая файл из папки проекта, сравнивает его, чтобы узнать, изменился ли файл после анализа.

## Замечания

```json title="issues[n]"
{
  "id": "4f1c2a9e0b7d36e85a12",
  "ruleId": "typescript:no-sql-injection",
  "type": "vulnerability",
  "characteristic": "security",
  "severity": "critical",
  "message": "Pass this value as a query parameter instead of inserting it into the SQL text.",
  "path": "src/orders/repository.ts",
  "range": { "startLine": 31, "startColumn": 22, "endLine": 31, "endColumn": 70 },
  "effortMinutes": 30,
  "tags": ["injection", "sql", "cwe-89"],
  "isNew": true
}
```

`id` — отпечаток, который сохраняется при сдвиге строк (см. [Новый код](new-code.html#stable-issues)). Правило, на которое указывает `ruleId`, находится в `rules` вместе с описанием, обоснованием, примерами и ссылками, поэтому программа просмотра может объяснить каждое замечание без других источников.

## SARIF

С `--format sarif` Qualis также записывает `report.sarif` (SARIF 2.1.0) с правилами и замечаниями — для code scanning в GitHub, Azure DevOps и редакторов. SARIF не содержит измерений, оценок и порога качества: для них используйте `report.json`.

## Другие схемы

| Схема | Описывает |
|---|---|
| [report.schema.json](schemas/report.schema.json) | Отчёт анализа. |
| [config.schema.json](schemas/config.schema.json) | `qualis.config.json`. |
| [plugin-manifest.schema.json](schemas/plugin-manifest.schema.json) | Что объявляет плагин: языки и правила. |
| [file-analysis.schema.json](schemas/file-analysis.schema.json) | Что плагин возвращает для каждого файла. |
| [plugin-protocol.schema.json](schemas/plugin-protocol.schema.json) | Параметры запросов протокола stdio. |
| [common.schema.json](schemas/common.schema.json) | Общие определения. |
