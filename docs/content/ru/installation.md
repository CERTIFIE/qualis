---
title: Установить CLI
description: Установите команду qualis из npm: глобально или как зависимость разработки проекта.
source: 8a214903d49db179
---
## Требования

- **Node.js 20.19** или новее.
- **git**, чтобы пропускать игнорируемые файлы и определять новый код.
- **.NET SDK 10**, необязательно: включает [пакет правил Roslyn](rules/roslyn.html), анализаторы Microsoft для C#. Без него C# всё равно анализируется (.NET не нужен).

## Установка на свой компьютер

Установите команду `qualis` из npm:

```bash
npm install --global {{npm-scope}}/qualis{{npm-tag}}
qualis --version
```

Пакет называется `{{npm-scope}}/qualis`, команда — `qualis`. Ни `.npmrc`, ни токен не нужны: пакеты общедоступны на [npmjs](https://www.npmjs.com/package/{{npm-scope}}/qualis). Чтобы обновить, выполните ту же команду ещё раз; чтобы удалить: `npm uninstall --global {{npm-scope}}/qualis`.

## Или добавление в проект

Чтобы у всех разработчиков и в CI была одна версия, добавьте Qualis как зависимость разработки (у официальных выпусков тег `latest`, у бета-сборок — `beta`):

```bash tab=npm
npm install --save-dev {{npm-scope}}/qualis{{npm-tag}}
npx qualis analyze
```

```bash tab=pnpm
pnpm add --save-dev {{npm-scope}}/qualis{{npm-tag}}
pnpm qualis analyze
```

## Без реестра: загрузка выпуска

Если компьютер не имеет доступа к npmjs, скачайте архив выпуска с [GitHub]({{release-url}}). В нём команда `qualis` со всеми зависимостями. Эта документация описывает Qualis {{version}}:

{{downloads}}

Распакуйте его и установите глобально:

```bash
tar -xzf qualis-{{version}}.tar.gz
npm install --global ./qualis-{{version}}
qualis --version
```

В Windows распакуйте `.zip` и выполните ту же команду `npm install --global` для распакованной папки.

## Из GitHub Packages

Те же пакеты есть и в [GitHub Packages]({{repo-url}}/packages): `{{npm-scope}}/qualis`, `{{npm-scope}}/qualis-core`, … GitHub Packages требует токен даже для общедоступных пакетов: создайте personal access token (classic) с областью `read:packages`, затем укажите npm, где находятся пакеты `{{npm-scope}}`, в файле `.npmrc` проекта (или в `~/.npmrc`):

```ini title=".npmrc"
{{npm-scope}}:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Из-за строки с областью npm берёт все пакеты `{{npm-scope}}` из GitHub Packages; команды установки выше не меняются. В GitHub Actions достаточно собственного `GITHUB_TOKEN` рабочего процесса с `permissions: packages: read`.

## Проверка установки

```bash
qualis --version
qualis rules
```

`qualis rules` перечисляет правила настроенных плагинов и показывает, включено ли каждое. Если правил Roslyn нет, выполните `qualis analyze --verbose` в проекте C#: в журнале будет указано, почему пакет правил пропущен.

Далее: [Проанализировать репозиторий](usage.html). Чтобы запустить Qualis из копии исходного кода, см. [Участие в разработке](contributing.html#build-from-source).

## Пакеты

CLI зависит от всех перечисленных ниже пакетов, поэтому они устанавливаются вместе с ней. В исходном коде они называются `@qualis/*`; на npmjs и в GitHub Packages они опубликованы в области `{{npm-scope}}`, а их зависимости друг от друга — псевдонимы npm, поэтому код по-прежнему импортирует `@qualis/*`.

| Пакет | Опубликован как | Назначение |
|---|---|---|
| [`qualis`]({{tree-url}}/packages/cli) | `{{npm-scope}}/qualis` (на npmjs также `qualis`) | Интерфейс командной строки; зависит от встроенных плагинов. |
| [`@qualis/core`]({{tree-url}}/packages/core) | `{{npm-scope}}/qualis-core` | Ядро анализа, можно использовать как библиотеку (`Analyzer.analyze()`, `ReportWriter.write()`). |
| [`@qualis/schema`]({{tree-url}}/packages/schema) | `{{npm-scope}}/qualis-schema` | JSON Schema и типы TypeScript для отчёта, конфигурации и протокола плагинов. |
| [`@qualis/plugin-api`]({{tree-url}}/packages/plugin-api) | `{{npm-scope}}/qualis-plugin-api` | Контракт и вспомогательные функции для [написания плагинов](plugins.html). |
| [`@qualis/plugin-typescript`]({{tree-url}}/plugins/typescript) | `{{npm-scope}}/qualis-plugin-typescript` | Плагин TypeScript и JavaScript. |
| [`@qualis/plugin-csharp`]({{tree-url}}/plugins/csharp) | `{{npm-scope}}/qualis-plugin-csharp` | Плагин C# (tree-sitter, .NET не нужен). |
| [`@qualis/plugin-ruby`]({{tree-url}}/plugins/ruby) | `{{npm-scope}}/qualis-plugin-ruby` | Плагин Ruby, ERB и Ruby on Rails (tree-sitter, Ruby не нужен). |
| [`@qualis/plugin-eslint`]({{tree-url}}/plugins/eslint) | `{{npm-scope}}/qualis-plugin-eslint` | Пакет правил: рекомендуемые правила ESLint и typescript-eslint. |
| [`@qualis/plugin-roslyn`]({{tree-url}}/plugins/roslyn) | `{{npm-scope}}/qualis-plugin-roslyn` | Пакет правил: правила анализа кода Microsoft .NET (CA), которые выполняет вспомогательная программа на .NET. |
| [`@qualis/plugin-rubocop`]({{tree-url}}/plugins/rubocop) | `{{npm-scope}}/qualis-plugin-rubocop` | Пакет правил: проверки RuboCop, которые выполняет установленный RuboCop. |
| [`@qualis/plugin-brakeman`]({{tree-url}}/plugins/brakeman) | `{{npm-scope}}/qualis-plugin-brakeman` | Пакет правил: проверки безопасности Brakeman для Ruby on Rails, которые выполняет установленный Brakeman. По умолчанию не включён. |
| [`@qualis/ui`]({{tree-url}}/packages/ui) | `{{npm-scope}}/qualis-ui`, `{{ui-image}}` | [Qualis UI](ui-install.html) с командой `qualis-ui`, а также в виде образа контейнера. Не зависимость CLI: устанавливается отдельно. |
