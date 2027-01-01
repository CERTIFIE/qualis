---
title: Instalar la CLI
description: Instala el comando qualis desde npm, de forma global o como dependencia de desarrollo de un proyecto.
source: 8a214903d49db179
---
## Requisitos

- **Node.js 20.19** o posterior.
- **git**, para omitir los archivos ignorados y detectar el código nuevo.
- **.NET SDK 10**, opcional: activa el [paquete de reglas Roslyn](rules/roslyn.html), los analizadores de Microsoft para C#. Sin él, C# se analiza igualmente (no hace falta .NET).

## Instalarla en tu ordenador

Instala el comando `qualis` desde npm:

```bash
npm install --global {{npm-scope}}/qualis{{npm-tag}}
qualis --version
```

El paquete es `{{npm-scope}}/qualis` y el comando es `qualis`. No hace falta `.npmrc` ni token: los paquetes son públicos en [npmjs](https://www.npmjs.com/package/{{npm-scope}}/qualis). Para actualizarlo, ejecuta de nuevo el mismo comando; para eliminarlo: `npm uninstall --global {{npm-scope}}/qualis`.

## O añadirla a un proyecto

Para que todos los desarrolladores y la CI tengan la misma versión, añade Qualis como dependencia de desarrollo (las versiones oficiales tienen la etiqueta `latest` y las beta, la etiqueta `beta`):

```bash tab=npm
npm install --save-dev {{npm-scope}}/qualis{{npm-tag}}
npx qualis analyze
```

```bash tab=pnpm
pnpm add --save-dev {{npm-scope}}/qualis{{npm-tag}}
pnpm qualis analyze
```

## Sin registro: descarga de la versión

Cuando el ordenador no puede acceder a npmjs, descarga el archivo de la versión desde [GitHub]({{release-url}}). Contiene el comando `qualis` con todas sus dependencias. Esta documentación describe Qualis {{version}}:

{{downloads}}

Extráelo e instálalo de forma global:

```bash
tar -xzf qualis-{{version}}.tar.gz
npm install --global ./qualis-{{version}}
qualis --version
```

En Windows, extrae el `.zip` y ejecuta el mismo `npm install --global` sobre la carpeta extraída.

## Desde GitHub Packages

Los mismos paquetes están también en [GitHub Packages]({{repo-url}}/packages) como `{{npm-scope}}/qualis`, `{{npm-scope}}/qualis-core`, … GitHub Packages pide un token también para los paquetes públicos: crea un personal access token (classic) con el permiso `read:packages` e indica a npm dónde están los paquetes `{{npm-scope}}`, en el `.npmrc` del proyecto (o en `~/.npmrc`):

```ini title=".npmrc"
{{npm-scope}}:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

La línea del ámbito hace que npm tome todos los paquetes `{{npm-scope}}` de GitHub Packages; los comandos de instalación anteriores no cambian. En GitHub Actions basta con el `GITHUB_TOKEN` del propio workflow, con `permissions: packages: read`.

## Comprobar la instalación

```bash
qualis --version
qualis rules
```

`qualis rules` enumera las reglas de los plugins configurados e indica si cada una está activada. Si faltan las reglas de Roslyn, ejecuta `qualis analyze --verbose` en un proyecto C#: el registro dice por qué se omitió el paquete de reglas.

Siguiente paso: [Analizar un repositorio](usage.html). Para ejecutar Qualis desde una copia de su código fuente, consulta [Contribuir](contributing.html#build-from-source).

## Paquetes

La CLI depende de todos los paquetes siguientes, así que al instalarla se instalan también. En el código fuente se llaman `@qualis/*`; en npmjs y GitHub Packages se publican con el ámbito `{{npm-scope}}`, y sus dependencias entre sí son alias de npm, de modo que el código sigue importando `@qualis/*`.

| Paquete | Publicado como | Finalidad |
|---|---|---|
| [`qualis`]({{tree-url}}/packages/cli) | `{{npm-scope}}/qualis` (también `qualis` en npmjs) | Interfaz de línea de comandos; depende de los plugins incluidos. |
| [`@qualis/core`]({{tree-url}}/packages/core) | `{{npm-scope}}/qualis-core` | Motor de análisis, utilizable como biblioteca (`Analyzer.analyze()`, `ReportWriter.write()`). |
| [`@qualis/schema`]({{tree-url}}/packages/schema) | `{{npm-scope}}/qualis-schema` | JSON Schemas y tipos de TypeScript del informe, la configuración y el protocolo de plugins. |
| [`@qualis/plugin-api`]({{tree-url}}/packages/plugin-api) | `{{npm-scope}}/qualis-plugin-api` | Contrato y utilidades para [escribir plugins](plugins.html). |
| [`@qualis/plugin-typescript`]({{tree-url}}/plugins/typescript) | `{{npm-scope}}/qualis-plugin-typescript` | Plugin de TypeScript y JavaScript. |
| [`@qualis/plugin-csharp`]({{tree-url}}/plugins/csharp) | `{{npm-scope}}/qualis-plugin-csharp` | Plugin de C# (tree-sitter, sin necesidad de .NET). |
| [`@qualis/plugin-ruby`]({{tree-url}}/plugins/ruby) | `{{npm-scope}}/qualis-plugin-ruby` | Plugin de Ruby, ERB y Ruby on Rails (tree-sitter, sin necesidad de Ruby). |
| [`@qualis/plugin-eslint`]({{tree-url}}/plugins/eslint) | `{{npm-scope}}/qualis-plugin-eslint` | Paquete de reglas: reglas recomendadas de ESLint y typescript-eslint. |
| [`@qualis/plugin-roslyn`]({{tree-url}}/plugins/roslyn) | `{{npm-scope}}/qualis-plugin-roslyn` | Paquete de reglas: reglas de análisis de código de Microsoft .NET (CA), ejecutadas por un programa auxiliar de .NET. |
| [`@qualis/plugin-rubocop`]({{tree-url}}/plugins/rubocop) | `{{npm-scope}}/qualis-plugin-rubocop` | Paquete de reglas: los controles de RuboCop, ejecutados por el RuboCop instalado. |
| [`@qualis/plugin-brakeman`]({{tree-url}}/plugins/brakeman) | `{{npm-scope}}/qualis-plugin-brakeman` | Paquete de reglas: los controles de seguridad de Brakeman para Ruby on Rails, ejecutados por el Brakeman instalado. No activado de forma predeterminada. |
| [`@qualis/ui`]({{tree-url}}/packages/ui) | `{{npm-scope}}/qualis-ui`, `{{ui-image}}` | [Qualis UI](ui-install.html) con el comando `qualis-ui`, y como imagen de contenedor. No es una dependencia de la CLI: se instala aparte. |
