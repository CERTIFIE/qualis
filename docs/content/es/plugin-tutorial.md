---
title: Tutorial: plugin en TypeScript
description: Escribe, prueba, comprueba y publica un plugin de lenguaje de Qualis en TypeScript, desde una carpeta vacía, con el código completo de un plugin que funciona.
source: cee43cbb412e8051
---
Este tutorial escribe un plugin de lenguaje para los archivos `.properties` de Java, con dos reglas: una clave definida dos veces y un valor que termina en espacios. Al final tendrás un plugin que funciona, sus pruebas y un paquete para publicar. Cada archivo mostrado en esta página es el código que ejecutan las pruebas de Qualis, así que funciona tal como está escrito.

Necesitas Node.js 22.18 o posterior, que ejecuta directamente el código TypeScript como hace este tutorial, y npm. El paquete publicado del paso 6 es JavaScript y funciona con Node.js 20.19, como Qualis. La [Guía de plugins de lenguaje](language-plugins.html) es el contrato completo; esta página muestra las partes que necesita un primer plugin.

## 1. Crear el paquete

```bash
mkdir qualis-plugin-properties && cd qualis-plugin-properties
npm init -y
npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api
npm install --save-dev vitest
```

La API se instala con su nombre del código fuente, `@qualis/plugin-api`, para que las importaciones de más abajo funcionen sin cambios. Es una dependencia, no una dependencia de desarrollo: el plugin la usa cuando se ejecuta. Proporciona los tipos del contrato y algunas funciones auxiliares: `definePlugin`, `LineIndex` (posiciones de línea y columna), `Suppressions` (los comentarios `qualis-ignore-*`).

{{include:examples/properties-plugin/package.json}}

Edita el `package.json` que escribió `npm init` hasta que sea como este: `"type": "module"`, `exports` en lugar de `main`. `exports` apunta al código TypeScript, que Node.js ejecuta tal cual. Para publicar, consulta el [paso 6](#6-publish-it).

## 2. Describir el plugin y sus reglas

Un plugin es su **manifiesto** (id, nombre, versión, los lenguajes de los que se encarga y sus reglas) más las funciones que llama el host. El manifiesto es el objeto que se pasa a `definePlugin`, al final del archivo siguiente.

Cada regla declara qué notifica y por qué. Tres campos son los más importantes:

- `references`: al menos una fuente oficial del problema. Aquí, la documentación de `java.util.Properties.load`, que dice cómo se lee el archivo. El esquema rechaza una regla sin ninguna ([Las reglas necesitan fuentes](plugins.html#rules-need-sources)).
- `rationale`: el problema con tus propias palabras, no copiado de la fuente.
- `noncompliantExample` y `compliantExample`: un fragmento que activa la regla y otro que no. Los ejecutan las pruebas del paso 4 y `qualis plugin check`.

Los id de las reglas empiezan por el id del plugin (`properties:duplicate-key`); el tipo (`bug`, `vulnerability`, `security-hotspot`, `code-smell`) decide qué calificación baja una incidencia ([Calificaciones](ratings.html)).

## 3. Analizar un archivo

El host llama a `analyzeFile` una vez por archivo, con el archivo, su contenido y las reglas activadas. Devuelve un **análisis del archivo**:

- `issues`: una por problema, con el id de la regla, un mensaje y un intervalo. Las posiciones son líneas y columnas que empiezan en 1, y las columnas se cuentan en unidades de código UTF-16; la columna final es exclusiva ([Posiciones](language-plugins.html#positions)). Notifica solo las reglas que enumera la petición.
- `measures`: líneas, líneas de código, líneas de comentario, funciones, clases, sentencias y las dos complejidades, tal como se definen en [Métricas](metrics.html). Una línea de comentario cuenta solo cuando tiene una letra o una cifra, así que `# ----` no cuenta. Un archivo `.properties` no tiene funciones, por lo que la mayoría son 0 ([Lenguajes sin código](language-plugins.html#languages-without-code)).
- `codeLines`: las líneas con código, para que Qualis pueda medir el [código nuevo](new-code.html) línea a línea.
- `executableLines`: `[]`, porque en el archivo no se ejecuta nada; sin este campo, un proyecto con informes de cobertura contaría sus líneas como no cubiertas.

Los comentarios de supresión vienen gratis: `Suppressions.parse` lee las directivas `qualis-ignore-line`, `qualis-ignore-next-line` y `qualis-ignore-file` de los comentarios que le pasas (cada uno con sus líneas y su texto, incluido el `#`), e `isSuppressed` dice si una incidencia está suprimida.

El plugin es un solo archivo. Para dividirlo, importa los demás archivos con su extensión `.ts` (`import { RULES } from "./rules.ts"`): Node.js los ejecuta tal cual, y el `tsconfig.json` del paso 6 reescribe las importaciones a `.js`.

{{include:examples/properties-plugin/src/index.ts}}

## 4. Probarlo

Prueba cada regla con sus propios ejemplos y con los casos en que es fácil equivocarse: posiciones, líneas continuadas, supresiones. `analyzeProperties` es una función normal, así que las pruebas la llaman directamente.

{{include:examples/properties-plugin/test/plugin.test.ts}}

```bash
npx vitest run
```

## 5. Usarlo en un proyecto

En el proyecto que vas a analizar, indica el plugin por su ruta en `qualis.config.json`. Una ruta empieza por `./` o `../` (desde la raíz del proyecto) o es absoluta; un nombre sin ellos es un nombre de paquete:

```json title="qualis.config.json"
{
  "plugins": [{ "module": "../qualis-plugin-properties/src/index.ts" }]
}
```

```bash
qualis rules            # the two rules of the plugin are listed
qualis analyze --trust  # a plugin named by path is code of the project: Qualis asks before it runs it
```

Después haz que Qualis compruebe el plugin con el contrato: ejecuta los ejemplos de cada regla y comprueba cada resultado. `plugin check` acepta una ruta o un nombre de paquete y ejecuta el plugin sin preguntar, porque eres tú quien indica su propio código.

```bash
qualis plugin check ../qualis-plugin-properties/src/index.ts
```

## 6. Publicarlo

Un paquete npm distribuye JavaScript: compila el código con `tsc` y haz que `exports` apunte al resultado.

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "outDir": "dist",
    "declaration": true,
    "strict": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

En `package.json`, define `"exports": "./dist/index.js"`, añade `"files": ["dist"]` y un script `"build": "tsc"`, y luego ejecuta `npm publish`. Los usuarios instalan el paquete y lo indican en `plugins` por su nombre ([Añadir plugins](add-plugins.html)); un plugin instalado junto a la CLI no necesita confianza.

Siguiente: los mismos pasos para un plugin escrito en otro lenguaje, en [Tutorial: plugin en cualquier lenguaje](process-plugin-tutorial.html).
