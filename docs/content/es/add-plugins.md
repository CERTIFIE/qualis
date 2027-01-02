---
title: Añadir plugins
description: Los plugins que vienen con el comando qualis, sus opciones, y cómo instalar y activar otros.
source: 3fa01ea7ce503393
---
Los plugins enseñan un lenguaje a Qualis, o le añaden reglas. La CLI incluye seis, instalados y activados de forma predeterminada: si tu código es TypeScript, JavaScript, C# o Ruby, no hay nada que hacer.

## Plugins incluidos

| Plugin | Tipo | Analiza |
|---|---|---|
| `@qualis/plugin-typescript` | lenguaje | TypeScript y JavaScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`), con información de tipos |
| `@qualis/plugin-csharp` | lenguaje | C# (`.cs`) y el marcado de las páginas Razor (`.cshtml .razor`), con tree-sitter: sin necesidad de .NET |
| `@qualis/plugin-ruby` | lenguaje | Ruby (`.rb .rake .gemspec .ru`) y plantillas ERB (`.erb`), con tree-sitter: sin necesidad de Ruby. Sus reglas de Ruby on Rails se ejecutan donde el proyecto usa Rails |
| `@qualis/plugin-eslint` | paquete de reglas | Añade a TypeScript y JavaScript las reglas recomendadas de ESLint y typescript-eslint, otras reglas suyas sobre errores y legibilidad, y las de React sobre los hooks |
| `@qualis/plugin-roslyn` | paquete de reglas | Añade a C# las reglas de análisis de código de Microsoft .NET (CA); necesita el .NET SDK 10 |
| `@qualis/plugin-rubocop` | paquete de reglas | Añade a Ruby los controles de RuboCop sobre errores, seguridad, Ruby on Rails y rendimiento; necesita [RuboCop](#the-tools-for-ruby) |
| `@qualis/plugin-brakeman` | paquete de reglas | Añade a las aplicaciones Ruby on Rails los controles de seguridad de Brakeman; **no activado de forma predeterminada**, necesita [Brakeman](#the-tools-for-ruby) |

Un plugin de **lenguaje** es el dueño de los archivos con sus extensiones y los mide; un **paquete de reglas** añade las reglas de un analizador existente a los archivos de un plugin de lenguaje. Las reglas de cada plugin están en [Reglas](rules/index.html). Para escribir el tuyo, sigue [Escribir un plugin](plugins.html) y sus tutoriales.

## Añadir un plugin

**Paso 1.** Instala el plugin en el repositorio, si es un paquete npm:

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

Un plugin también puede ser cualquier programa del disco, escrito en cualquier lenguaje: entonces no hay nada que instalar con npm.

**Paso 2.** Inclúyelo en `qualis.config.json`. La lista `plugins` **sustituye** a la predeterminada, así que incluye también los plugins de serie que quieras conservar:

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    "@qualis/plugin-eslint",
    "qualis-plugin-yaml",
    { "command": "python3", "args": ["tools/qualis_python.py"] }
  ]
}
```

Cada entrada es el nombre de un paquete, un paquete con opciones (`{ "module": "…", "options": { … } }`) o un comando que inicia un plugin ejecutado como programa aparte (`{ "command": "…", "args": [ … ], "options": { … } }`). Los nombres de los paquetes se resuelven desde la instalación de la CLI, que contiene los plugins incluidos. Los módulos indicados con una ruta, los comandos y los paquetes instalados solo en el repositorio son código del proyecto: se cargan únicamente cuando el proyecto es de confianza (`qualis analyze --trust`, `QUALIS_TRUST=1`, o un sí cuando Qualis pregunta en la terminal), y entonces se busca primero en el `node_modules` del proyecto. Consulta [Modelo de seguridad](security.html).

**Paso 3.** Comprueba el resultado:

```bash
qualis rules
```

Enumera las reglas de los plugins configurados e indica si cada una está activada. Después ejecuta `qualis analyze` como siempre.

## Opciones de los plugins

| Plugin | Opciones |
|---|---|
| `@qualis/plugin-typescript` | `tsconfig`: ruta de la configuración de TypeScript (predeterminada: `tsconfig.json`). `typeCheck`: `false` desactiva las reglas que usan los tipos. |
| `@qualis/plugin-ruby` | `rails`: `true` o `false` activa o desactiva las reglas de Ruby on Rails en todos los archivos. De forma predeterminada se ejecutan cuando un `Gemfile`, `Gemfile.lock`, `gems.rb`, `gems.locked` o `*.gemspec` de la carpeta del archivo, o de una superior, nombra `rails` o `railties`, y cuando el proyecto no tiene ninguno de estos archivos. |
| `@qualis/plugin-eslint` | `typeChecked`: ejecuta las reglas de typescript-eslint que usan los tipos (predeterminado: cuando `tsconfig.json` existe en la raíz del proyecto). `dependencyCheck`: `false` desactiva la comprobación de dependencias ausentes (ver más abajo). |
| `@qualis/plugin-roslyn` | `solution` o `projects`: qué cargar (predeterminado: el `.slnx`/`.sln` de la raíz o, si no lo hay, cada `.csproj`). `restore`: `false` omite el `dotnet restore` automático de los proyectos que nunca se restauraron (una restauración se detiene a los 10 minutos). `timeoutMinutes`: cuánto puede durar el análisis completo (predeterminado: 30); lo que se carga debe estar dentro de la carpeta analizada. |
| `@qualis/plugin-rubocop` | `timeoutMinutes`: cuánto puede durar RuboCop (predeterminado 10). |
| `@qualis/plugin-brakeman` | `confidence`: cuánta certeza debe tener Brakeman, `high`, `medium` (predeterminado) o `weak`. `timeoutMinutes`: cuánto puede durar en cada aplicación (predeterminado 15). |

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## Las herramientas para Ruby

Los paquetes para Ruby ejecutan la herramienta instalada en la máquina, que se busca en las carpetas de `PATH`:

```bash
gem install rubocop rubocop-rails rubocop-performance
gem install brakeman
```

- **RuboCop** 1.72 o posterior. Si falta, o falta una de sus extensiones, un aviso lo dice y las demás reglas se ejecutan. Los controles sobre el estilo del código quedan fuera. Los que encuentran el mismo problema que una regla de `@qualis/plugin-ruby` empiezan desactivados; activar uno sustituye esa regla.
- **Brakeman** sigue los datos de una petición por la aplicación, desde el controlador hasta la consulta o la página. Es [gratuito para uso no comercial](https://github.com/presidentbeef/brakeman) y no forma parte de Qualis: comprueba que su licencia te sirve, instálalo y añade el plugin a la lista.

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-ruby",
    "@qualis/plugin-rubocop",
    { "module": "@qualis/plugin-brakeman", "options": { "confidence": "high" } }
  ]
}
```

Ninguna de las dos lee su configuración del proyecto analizado, porque `.rubocop.yml` y `config/brakeman.yml` pueden nombrar código que cargar: activa y desactiva las reglas en `qualis.config.json`. Los comentarios `# rubocop:disable` y los avisos aceptados en `config/brakeman.ignore` cuentan. Para usar la configuración del proyecto, ejecuta tú la herramienta e [importa su informe](external-issues.html).

## Instalar antes las dependencias

Las reglas que usan los tipos necesitan los tipos de los paquetes que importa el código. Analiza un proyecto JavaScript o TypeScript **después** de instalar sus dependencias (`npm ci`, `pnpm install`): sin ellas, todo valor importado tiene el tipo `any`, y reglas como `ts-no-unsafe-call` o `ts-no-unsafe-member-access` señalarían código correcto a millares.

El plugin de ESLint lo comprueba antes del análisis. Cuando faltan paquetes importados o los tipos que el código necesita (`@types/node` para el código de Node.js, los `types` de `tsconfig.json`), escribe una sola advertencia que los nombra y omite las reglas que señalan valores de tipo `any` (`ts-no-unsafe-*`, `ts-no-redundant-type-constituents`, `ts-restrict-template-expressions` y algunas más). Las demás reglas se ejecutan como siempre. Instala las dependencias y analiza de nuevo para recuperar esas reglas. Los alias no se toman por paquetes: cada archivo se mira con el `tsconfig.json` más cercano que lo contiene, con lo que este `extends` y `references`.

## Resultados de otras herramientas

Para importar los resultados de linters que ya usas (SARIF o JSON de ESLint) no necesitas un plugin: consulta [Incidencias externas](external-issues.html). Para escribir tu propio plugin, consulta [Escribir un plugin](plugins.html).
