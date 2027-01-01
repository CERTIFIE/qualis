---
title: Variables de entorno
description: Lista las variables de entorno que lee el código, y las que añade el código nuevo, antes de un despliegue.
source: f4ba1478b837d8ff
---
Un despliegue puede fallar porque una variable que lee el código no tiene valor en el nuevo entorno. `qualis analyze` las lista todas, para que puedas comprobarlas antes de desplegar.

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

La pestaña **Entorno** de la UI web muestra la misma lista con un enlace a cada punto, y **Copiar los nombres** la copia como líneas `NAME=` para un archivo `.env`. `qualis result --json` la ofrece a los scripts. La lista no cambia ni el quality gate ni el código de salida.

## Qué se lista

- **No default in the code** (sin valor predeterminado): al menos un punto lee la variable sin decir qué usar si falta. Un texto vacío (`?? ""`) y un error no son valores predeterminados.
- **With a default in the code** (con valor predeterminado): todos los puntos tienen uno, como en `process.env.PORT ?? "3000"`. Comprueba que sea correcto para el entorno de despliegue.
- **new** (nueva): el [código nuevo](new-code.html) añade la variable. Una que el código nuevo solo mueve, o lee en un punto más, no es nueva.

En una [solución](several-projects.html), el resumen reúne las variables de todos los proyectos, y el informe de cada proyecto tiene las suyas.

## Dónde se buscan

Los archivos son los de la [configuración](configuration.html#files) (`include`, `exclude`), menos el código de pruebas. Los lenguajes no necesitan un plugin.

| Lenguaje o archivo | Qué se reconoce |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | Líneas `NAME=` (solo los nombres) |
| `compose.yml`, `docker-compose.yml` | `$NAME`, `${NAME}`, `${NAME:-default}` |

## Los nombres, nunca los valores

El informe tiene el nombre de cada variable y los puntos que la leen. Los valores, también los predeterminados y los de `.env.example`, nunca entran en él, y Qualis no mira las variables de tu ordenador. Los archivos `.env` no se leen.

## Límites

- Un nombre que el código calcula, o el entorno completo pasado a una biblioteca (`schema.parse(process.env)`), no se puede listar: esos puntos se muestran aparte, para comprobarlos a mano. Pon las variables en `.env.example` y se encontrarán allí.
- La configuración que un framework asocia por sí mismo a variables, como las claves de `appsettings.json` en .NET, no se lista.
- Las variables que leen las dependencias no se listan.
- Las variables que dan el sistema, el terminal o la pipeline, como `PATH`, `HOME` o `CI`, se omiten.
