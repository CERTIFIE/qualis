---
title: Проанализировать репозиторий
description: Подготовьте репозиторий, выполните qualis analyze и прочитайте результаты в терминале и в папке .qualis.
source: 2b5c5e9d44dca54e
---
Эта страница проводит репозиторий от первого анализа до результатов, которыми можно пользоваться. Все параметры перечислены в разделе [Командная строка](cli.html).

## Подготовка репозитория

Qualis работает без настройки: языки определяются по расширению файлов, а файлы, которые игнорирует git, пропускаются. И всё же в корне репозитория стоит один раз сделать небольшой шаг: создайте файл конфигурации, чтобы потом менять порог качества, набор анализируемых файлов, правила или [плагины](add-plugins.html):

```bash
qualis init
```

Команда записывает `qualis.config.json` с порогом качества по умолчанию, обычными расположениями отчётов о покрытии и тестах и выводом SARIF и никогда не перезаписывает существующий файл. В репозитории git она также добавляет папку результатов `.qualis/` в `.gitignore`, потому что её перезаписывает каждый анализ. Если вы не используете `qualis init`, добавьте эту строку сами. Все настройки описаны в разделе [Конфигурация](configuration.html).

Если Qualis — [зависимость разработки](installation.html#or-add-it-to-a-project) проекта, добавьте ещё и скрипт:

```json title="package.json"
{
  "scripts": {
    "analyze": "qualis analyze"
  }
}
```

Параметры добавляются после скрипта: `pnpm analyze --issues`, а в npm — `npm run analyze -- --issues`.

## Запуск анализа

Выполните `qualis analyze` в корне репозитория или укажите папку:

```bash
cd ~/projects/my-app
qualis analyze
```

Qualis определяет языки по расширению файлов (TypeScript, JavaScript, C# и Ruby со встроенными плагинами), пропускает файлы, которые игнорирует git, и анализирует остальные. Для первого запуска настройка не нужна.

## Чтение сводки

Команда сначала выводит порог качества, затем оценки, покрытие, дублирование и сложность:

```text title="Terminal"
my-app  1 files, 12 lines of code, 813 ms

Quality gate "Qualis default": PASSED
  – issues (new code) = no data  fails when > 0
  – coverage (new code) = no data  fails when < 80
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     C  1 bugs
  Maintainability A  0 code smells, debt 0min (0%)
  Coverage        –  no coverage report
  Duplications     0.0%  0 blocks, 0 lines

Complexity
  Cyclomatic      5 total, 2.5 avg/function, max 4
  Cognitive       7 total, 3.5 avg/function, max 7
  Most complex functions:
      4  total  src/app.ts:1

Report: .qualis/report.json
Report: .qualis/history/20261105T204734603Z.json
```

- Условие порога отмечено **✓**, если оно выполнено, **✗**, если нет, и **–**, если данных нет. У условий для нового кода нет данных в ветке по умолчанию, где ничего нового нет, и без git; см. [Новый код](new-code.html).
- Оценки идут от A (лучшая) до E. Как они вычисляются, объясняет раздел [Оценки и технический долг](ratings.html).
- Последний список — [переменные окружения](environment-variables.html), которые читает код, с отметкой о тех, что добавил новый код: перед развёртыванием убедитесь, что у всех есть значение.
- Код завершения сообщает скриптам итог: `0` — порог пройден, `1` — не пройден, `2` — анализ не удалось выполнить.

## Просмотр замечаний

Добавьте `--issues`, чтобы вывести все замечания, по одному в строке, с местом, важностью, сообщением и правилом:

```bash
qualis analyze --issues
```

```text title="Terminal"
src/app.ts:11:18  critical Do not hard-code the value of "password"; load it from the environment or a secret store.  typescript:no-hardcoded-credentials
src/app.ts:12:32  major    Await this promise or handle its rejection with .catch().  typescript:no-floating-promises
```

Каждое правило описано в разделе [Правила](rules/index.html) вместе с официальным источником, из которого оно взято. Чтобы перечислить правила, действующие в вашем проекте, выполните `qualis rules`. Как подавить замечание на месте или отключить правило, см. [Конфигурация](configuration.html).

## Результаты в .qualis

Каждый анализ пишет в папку `.qualis/` репозитория:

| Файл | Содержимое |
|---|---|
| `.qualis/report.json` | Последний анализ: порог качества, измерения, файлы, замечания, правила, дублирование, тесты. |
| `.qualis/history/<timestamp>.json` | По копии каждого недавнего анализа, включая последний; хранятся 20 самых новых (`--history`). |
| `.qualis/report.sarif` | SARIF 2.1.0, если среди форматов есть `sarif` (`--format json,sarif` или конфигурация, созданная `qualis init`). |

Что с ними делать:

- **Создавайте собственные страницы и инструменты.** `report.json` соответствует [опубликованной JSON Schema](report-format.html), типы TypeScript есть в `@qualis/schema`; `qualis validate` проверяет файл по схеме.
- **Просматривайте их в Qualis UI.** [Установите Qualis UI](ui-install.html) и [подключите репозиторий](web-ui.html): приложение читает `.qualis/` при каждом посещении, поэтому новые анализы появляются сами.
- **Показывайте их в code scanning.** Загрузите `report.sarif` в GitHub или Azure DevOps (см. [Интеграция с CI](ci.html)).

## Добавление покрытия и результатов тестов

Qualis не запускает ваши тесты: он читает отчёты, которые пишет программа запуска тестов. Сначала выполните тесты с покрытием, затем анализ:

```bash tab=Node.js
npx vitest run --coverage --coverage.reporter=lcov --reporter=junit --outputFile=reports/junit.xml
qualis analyze --coverage coverage/lcov.info --tests reports/junit.xml
```

```bash tab=.NET
dotnet test --logger trx --collect "XPlat Code Coverage;Format=opencover"
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
```

Отчёты о покрытии могут быть в форматах LCOV, Cobertura, OpenCover, JaCoCo, Clover или профилей покрытия Go, отчёты о тестах — JUnit XML или TRX. `--coverage` и `--tests` можно повторять, они принимают шаблоны glob; укажите их в `qualis.config.json`, чтобы не повторять. Исходные файлы, которых нет в отчёте о покрытии, считаются непокрытыми: см. [Покрытие и тесты](coverage-and-tests.html).

## Сравнение с веткой

В рабочей ветке Qualis сравнивает код с веткой, от которой она отошла, и применяет условия порога для нового кода только к изменённым строкам. Точка сравнения определяется автоматически; укажите её, если нужна другая:

```bash
qualis analyze --new-code origin/main
```

## Запуск в CI

Код завершения останавливает конвейер, если порог не пройден. Запишите SARIF, чтобы показать замечания в code scanning GitHub или Azure DevOps:

```bash
qualis analyze --format json,sarif
```

В разделе [Интеграция с CI](ci.html) есть готовые конвейеры для GitHub Actions и Azure DevOps.
