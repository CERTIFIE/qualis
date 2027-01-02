---
title: Dependencias vulnerables
description: Comprueba las versiones de los paquetes de los lockfiles con OSV.dev, la GitHub Advisory Database y NIST NVD.
source: ff7d0f92ee872f18
---
`qualis analyze` lee las versiones de paquetes que fija el proyecto y comprueba cada una en tres bases de datos públicas de avisos. Cada vulnerabilidad encontrada es una incidencia de tipo **vulnerabilidad** en la línea del lockfile (o del archivo de proyecto) que declara la versión, así que cuenta en la calificación de seguridad, el quality gate, el informe, SARIF y la UI web. La pestaña **Dependencias** de la UI las enumera con las versiones afectadas y corregidas.

## Qué se lee

| Ecosistema | Manifiestos (primero el más preciso) |
| --- | --- |
| npm | `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml` (de v5 a v9), `yarn.lock` (classic y Berry) |
| NuGet | `packages.lock.json`; `obj/project.assets.json` después de `dotnet restore` (paquetes transitivos incluidos); si no, las versiones `PackageReference` de `*.csproj`/`*.fsproj`/`*.vbproj` con `Directory.Packages.props`; `packages.config` |
| RubyGems | `Gemfile.lock` (o `gems.locked`) |

Un proyecto que es miembro de un workspace de npm, pnpm o yarn no suele tener lockfile propio: Qualis lo busca entonces en las carpetas superiores, hasta la raíz del workspace (una carpeta con `workspaces` en su `package.json` o un `pnpm-workspace.yaml`) y nunca por encima del árbol de trabajo de git, y lee de él solo los paquetes que usa este proyecto: sus dependencias, las de los paquetes del workspace de los que depende y las de estas, de forma transitiva. Las incidencias se sitúan en el `package.json` del proyecto, en la línea de la dependencia directa que trae el paquete.

Los enlaces, los miembros del workspace, las dependencias `file:` y las de git no son paquetes publicados y se omiten. Nada más se omite en silencio: un `package.json` sin lockfile, un `Gemfile` sin `Gemfile.lock`, un intervalo de versiones de NuGet (`[3.0,4.0)`) o un manifiesto que no se puede leer es una advertencia en los diagnósticos.

## Las fuentes

| Fuente | Se usa para |
| --- | --- |
| [OSV.dev](https://osv.dev/) | Encuentra las vulnerabilidades de cada versión de paquete (reúne GitHub, npm, NuGet y otras bases de datos; también señala paquetes maliciosos). |
| [GitHub Advisory Database](https://github.com/advisories) | Encuentra los avisos revisados de GitHub para cada versión de paquete, con gravedad, CVSS y primera versión corregida. |
| [NIST NVD](https://nvd.nist.gov/) | Confirma cada CVE encontrada por las otras dos y da su puntuación CVSS y sus CWE. NVD indexa los productos por CPE, no por nombre de paquete, así que preguntarle por paquete daría coincidencias falsas. |

La misma vulnerabilidad con varios id (CVE, GHSA, OSV) se une en una sola entrada que enumera cada id y las fuentes que la publican. La gravedad es la más alta que dan las fuentes; la versión corregida es la más alta de las primeras versiones corregidas que indica alguna fuente.

Gravedad de la incidencia: critical → critical, high → major, medium → minor, low → info, desconocida → major, paquete malicioso → blocker. Una gravedad definida para la regla `dependencies:vulnerable-dependency` en `rules` se aplica a todas; `"off"` mantiene la lista en el informe sin incidencias.

## Cuando no se puede acceder a una fuente

El informe siempre dice qué se comprobó. Cada fuente tiene un estado en `dependencies.sources` del informe (`ok`, `partial`, `failed`, `disabled`), y todo lo que no sea `ok` es una **advertencia** en los diagnósticos, que la CLI también muestra junto al resumen y que aparece en la pestaña Dependencias. Cuando una fuente no funciona se usan las respuestas en caché, si las hay, con una advertencia que indica su fecha.

## Caché, uso sin conexión y CI

Las respuestas se guardan 24 horas en la carpeta de caché del usuario (`$XDG_CACHE_HOME/qualis/advisories`, `~/.cache/qualis/advisories`, `%LOCALAPPDATA%\qualis\advisories`). En la CI, conserva esta carpeta entre ejecuciones (por ejemplo, con `actions/cache`) para ahorrar peticiones.

- `--offline` (o `"offline": true`) usa solo la caché: los paquetes que no están en ella se indican como no comprobados.
- `--no-dependencies` (o `"enabled": false`) omite la comprobación.
- Detrás de un proxy, Node.js usa `HTTPS_PROXY` solo con `NODE_USE_ENV_PROXY=1` (Node.js 22.21 o posterior).

Credenciales opcionales, leídas del entorno:

| Variable | Efecto |
| --- | --- |
| `GITHUB_TOKEN` (o `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) | Límite de GitHub de 5000 peticiones por hora en lugar de 60. Sirve cualquier token, sin ningún ámbito. |
| `NVD_API_KEY` | Límite de NVD de 50 peticiones en 30 segundos en lugar de 5 ([solicita una clave](https://nvd.nist.gov/developers/request-an-api-key)). Sin ella, un proyecto con muchas CVE tarda un rato la primera vez. |

## Datos de prueba, ejemplos y documentación

Los lockfiles de las carpetas de pruebas, fixtures, ejemplos, muestras y documentación (`**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/fixtures/**`, `**/__fixtures__/**`, `**/testdata/**`, `**/example(s)/**`, `**/sample(s)/**`, `**/docs/**`) describen lo que instala una prueba o un ejemplo, no lo que distribuye el proyecto: no se comprueban, y una nota los enumera. Define `dependencies.skipPaths` con otros globs, o con `[]` para comprobar todos los lockfiles.

Se informa de un `package.json` con dependencias cuando ningún lockfile las fija: ni el suyo ni uno de una carpeta superior que nombre su carpeta como miembro del workspace.

## Cuando no se pudo comprobar nada

Las versiones de paquetes que ninguna fuente pudo comprobar se cuentan en `measures.overall.uncheckedDependencies`. La calificación de seguridad abarca entonces solo el código y los paquetes comprobados, y el resumen lo dice. Una condición global `securityRating` o `vulnerabilities` del quality gate que se superaría tiene datos incompletos y sigue `onNoData`: una advertencia de forma predeterminada, un fallo con `--strict` y en la CI. Consulta [Quality gate](quality-gate.html#no-data).

## Privacidad

Los nombres y versiones de los paquetes se envían a OSV.dev y GitHub, y los id de las CVE a NVD; no se envía código fuente.

Los paquetes de un registro privado nunca se envían: aquellos cuya URL `resolved` en el lockfile no es el registro público de npm (`registry.npmjs.org`, `registry.yarnpkg.com`), y los que `.npmrc` (`@acme:registry=…`, `registry=…`) o `.yarnrc.yml` (`npmScopes`, `npmRegistryServer`) dirigen a otro registro. Tampoco se envían las gemas de una fuente distinta de `rubygems.org`. Una nota los nombra; no se comprueban. Define `privatePackages` como `"check"` para enviarlos de todos modos. Indica otros nombres privados en `exclude`.

El token de GitHub se envía solo a `api.github.com`. Un token que GitHub rechaza (HTTP 401) se descarta durante esa ejecución con una advertencia, y se usa la API anónima.

## Configuración

```json title="qualis.config.json"
{
  "dependencies": {
    "sources": ["osv", "github", "nvd"],
    "cacheHours": 24,
    "timeoutSeconds": 120,
    "exclude": ["@acme/*"],
    "ignore": [
      { "id": "CVE-2021-23337", "package": "lodash", "reason": "template() is never called", "until": "2027-03-31" }
    ]
  }
}
```

Una vulnerabilidad aceptada (`ignore`) sigue en el informe, marcada como aceptada y sin incidencia; después de `until` se vuelve a informar de ella, con una advertencia. Se señala toda entrada `ignore` que no coincide con nada, para que puedas quitarla.
