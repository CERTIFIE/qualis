---
title: Интеграция с CI
description: Запустите анализ в конвейере, остановите сборку, если порог качества не пройден, и опубликуйте SARIF.
source: 977dcd6f7d995b7a
---
CLI завершается с кодом, на который может реагировать конвейер:

| Код завершения | Значение |
|---|---|
| `0` | Порог качества пройден, или указан `--no-fail`. |
| `1` | Порог качества не пройден. |
| `2` | Анализ не удалось выполнить (неверная конфигурация, сбой плагина, нет точки сравнения), или папка содержит несколько проектов, а ни конфигурация, ни `--as` не говорят, как её анализировать. |

Для монорепозитория или решения .NET с несколькими проектами выбор должен быть сохранён в `qualis.config.json` (`"layout": "project"` или раздел `solution`, как его пишет `qualis init`), либо в конвейере нужен `--as project|solution`: CI не может ответить на вопрос, который задаёт терминал. См. [Несколько проектов в одной папке](several-projects.html).

В pull request новый код определяется автоматически: Qualis читает целевую ветку из `GITHUB_BASE_REF` (GitHub Actions), `SYSTEM_PULLREQUEST_TARGETBRANCH` (Azure DevOps) или `CI_MERGE_REQUEST_TARGET_BRANCH_NAME` (GitLab). Конвейер должен загрузить достаточно истории, чтобы `git merge-base` нашёл общего предка: при неполном клоне Qualis предупреждает, что новый код определить нельзя (см. [Извлечение кода в CI](new-code.html#ci-checkouts)).

В CI запускайте анализ с `--strict`: тогда условия порога качества без данных (нет нового кода из-за способа извлечения, отчёт о покрытии или тестах отсутствует или не называет ни одного из проанализированных файлов) не дают порогу пройти, вместо того чтобы остаться непроверенными. См. [Нет данных](quality-gate.html#no-data).

## GitHub Actions

```yaml title=".github/workflows/quality.yml"
name: quality
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  qualis:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test -- --coverage
      - run: npx qualis analyze . --strict --format json,sarif --coverage coverage/lcov.info
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: .qualis/report.sarif
```

Рабочий процесс запускает `qualis` из зависимостей разработки проекта (см. [Установить CLI](installation.html#or-add-it-to-a-project)): он берётся с npmjs, поэтому для `npm ci` не нужны ни настройка реестра, ни токен.

## Azure DevOps

```yaml title="azure-pipelines.yml"
steps:
  - checkout: self
    fetchDepth: 0
  - task: UseDotNet@2
    inputs:
      version: 8.x
  - script: dotnet test --logger trx --collect "XPlat Code Coverage"
    displayName: Tests
  - script: npx qualis analyze . --strict --tests "**/*.trx" --coverage "**/coverage.cobertura.xml"
    displayName: Qualis
```

Другой вариант: перечислите команды тестов в [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) файла `qualis.config.json` и выполните `qualis analyze --trust` (или задайте `QUALIS_TRUST=1`): тогда Qualis запускает их сам, и одна и та же конфигурация работает и на компьютере разработчика, и в конвейере. Без `--trust` конвейер их не запускает, потому что конфигурация приходит из репозитория. Никогда не доверяйте pull request из форков: см. [Анализ pull request в CI](security.html#analysing-pull-requests-in-ci).

## Сохранение отчёта

Сохраняйте `.qualis/report.json` как артефакт сборки: в нём есть всё, что нужно для просмотра, а сравнение двух отчётов показывает, как меняется качество. Добавьте `--include-sources`, если программа просмотра не имеет доступа к репозиторию; такой отчёт содержит исходный код, поэтому публикуйте его только там, где код можно читать.
