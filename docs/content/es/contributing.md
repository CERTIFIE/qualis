---
title: Contribuir
description: Haz un fork del repositorio, compílalo desde el código fuente y abre una pull request con una corrección, una regla, un plugin o documentación.
source: 1c89c29b834b1feb
---
Qualis es libre y de código abierto bajo la licencia Apache 2.0. Los informes de errores, la documentación, las reglas y los plugins son bienvenidos. La guía completa, con las reglas de estilo y el proceso de publicación, es [CONTRIBUTING.md]({{repo-url}}/blob/main/CONTRIBUTING.md).

## Formas de ayudar

- **Informa de un bug o propón una función** en las [issues]({{repo-url}}/issues). Un falso positivo o una incidencia no detectada también es un bug: incluye el id de la regla y un pequeño fragmento de código.
- **Mejora la documentación**: las páginas están en `docs/content/`, en Markdown.
- **Corrige un bug o añade una regla** a un plugin incluido.
- **Escribe un plugin**, aquí o en tu propio repositorio: consulta [Escribir un plugin](plugins.html).

## Compilar desde el código fuente

Necesitas Node.js 20.19 o posterior, pnpm 10 (`corepack enable` instala la versión que pide el repositorio) y git. .NET SDK 10 es opcional, para el paquete de reglas de Roslyn.

```bash
git clone {{repo-url}}.git qualis
cd qualis
pnpm install
pnpm build
pnpm test
```

Para usar tu copia como comando `qualis` en cualquier carpeta:

```bash
npm install --global ./packages/cli
```

npm enlaza el comando con la copia: después de `git pull` y `pnpm build` ejecuta el código nuevo sin reinstalar. Sin la instalación global, ejecuta `pnpm qualis analyze ~/projects/my-app` desde la raíz de la copia. `pnpm ui` inicia [Qualis UI](ui-install.html#from-the-source-code) desde la copia.

## Abrir una pull request

**Paso 1.** Haz un fork del repositorio en GitHub y clona tu fork.

**Paso 2.** Crea una rama a partir de `main`: `git switch -c fix-my-bug`.

**Paso 3.** Haz el cambio, con pruebas y documentación. El ejemplo no conforme de cada regla debe activar la regla y el conforme no: las pruebas ejecutan los ejemplos que se muestran en esta documentación.

**Paso 4.** Ejecuta `pnpm typecheck`, `pnpm check` y `pnpm test:coverage`.

**Paso 5.** Sube la rama a tu fork y abre una pull request contra `main` de [{{repo-url}}]({{repo-url}}). Explica qué cambia y por qué. La canalización ejecuta las mismas comprobaciones y el quality gate de Qualis sobre su propio código, sin las reglas que necesitan `--trust`; un mantenedor la revisa y la fusiona.

Al abrir una pull request aceptas que tu contribución se publique bajo la licencia Apache 2.0.

## Forks

Puedes hacer un fork de Qualis y darle el nombre que quieras. Un fork redistribuido debe conservar LICENSE y NOTICE, con el reconocimiento a Qualis y el enlace al proyecto. Si tu fork corrige algo, una pull request de vuelta ayuda a todos.
