---
title: Usar Qualis UI
description: Muestra los repositorios analizados con el comando qualis: sus resultados, las soluciones a las que pertenecen y los favoritos.
source: d5c29abf9e7a4385
---
Qualis UI muestra los resultados del comando `qualis`: proyectos, quality gates, incidencias, código, reglas e historial. Lee el mismo [formato de informe](report-format.html) que puede leer cualquier otra herramienta. Para instalarla, consulta [Instalar Qualis UI](ui-install.html).

## Conectar un repositorio

**Paso 1.** Analiza el repositorio con la [CLI](usage.html). Escribe `.qualis/report.json` y conserva los análisis anteriores en `.qualis/history/`:

```bash
cd ~/projects/my-app
qualis analyze
```

**Paso 2.** En la carpeta del repositorio ejecuta `qualis-ui start` ([instalado desde npm](ui-install.html#with-npm)): se abre con los proyectos de esa carpeta. Con Docker, monta en `/workspace` la carpeta que contiene tus repositorios: se muestran todos los proyectos analizados que hay en ella.

**Paso 3.** Eso es todo: la UI lee `.qualis/` en cada visita, así que cada nuevo `qualis analyze` aparece solo, con el historial de los anteriores. La UI nunca escribe en la carpeta, ni en ningún otro sitio.

## De dónde vienen los proyectos

Qualis UI no guarda ninguna lista de proyectos: en cada visita busca carpetas `.qualis`, hasta 4 niveles por debajo de

- las carpetas con las que se inició: `qualis-ui start ~/projects/my-app ~/projects/shop` (`pnpm ui <folder>…` desde una copia del repositorio);
- la carpeta raíz `QUALIS_BROWSE_ROOT` cuando está definida (`/workspace` en Docker, `--browse-root` con `qualis-ui start`).

Se omiten las carpetas ocultas (como `.git`) y `node_modules`, `bin`, `obj`, `dist`, `build`, `target` y `vendor`. La clave y el nombre de un proyecto son los de su último informe; dos proyectos con la misma clave reciben `-2`, `-3`. Un proyecto cuya carpeta se elimina desaparece en la siguiente visita.

Un análisis hecho donde la UI no puede verlo, por ejemplo en la CI, se muestra cuando su carpeta `.qualis` se copia en una carpeta que la UI lee.

## Temas

El engranaje de arriba a la derecha abre los ajustes. Todos los temas muestran los mismos resultados y tienen las mismas funciones:

| Tema | Qué es |
|---|---|
| **Hero** | Una página de inicio con los últimos proyectos, las páginas del proyecto a un lado (abajo en un teléfono), los proyectos en una tabla, primero lo que detiene el quality gate, y cada incidencia junto a la lista con su código y su regla. Claro, oscuro o como el sistema. |
| **Read** | Una columna de tarjetas, sencilla, para quien quiere leer los resultados y nada más. Claro, oscuro o como el sistema. |

La UI se abre con Hero, claro u oscuro como el sistema. **Líneas en movimiento** apaga las líneas que se iluminan en la página de inicio y, bajo el ratón, en la franja superior; también se quedan quietas cuando el sistema pide menos movimiento.

La elección se guarda en una cookie del navegador, `qualis-theme`, para que la página llegue ya dibujada con ella.

## Idiomas

Qualis UI y esta documentación están en inglés, italiano, español, alemán, hindi, ruso, japonés y chino simplificado. El idioma se elige arriba a la derecha, junto a los ajustes; hasta entonces la UI sigue el idioma del navegador, o está en inglés cuando Qualis no tiene ese idioma. La elección se guarda en una cookie del navegador, `qualis-language`.

También están traducidos los nombres y las páginas de las reglas incluidas; las reglas de otros plugins se leen tal como las escribieron sus autores. El comando `qualis`, sus informes y los mensajes de las incidencias están en inglés.

## Soluciones

Una solución agrupa proyectos relacionados, por ejemplo los servicios y las aplicaciones de un producto. Una carpeta que `qualis analyze` analizó como solución (`--as solution`, consulta [Varios proyectos en una carpeta](several-projects.html)) tiene un `.qualis/solution.json`: la UI la muestra como una solución de los proyectos que enumera, con su nombre. Cuando la carpeta se analiza de nuevo como un solo proyecto, su `report.json` más reciente la convierte otra vez en un proyecto.

La tarjeta y la página de una solución muestran métricas combinadas de los últimos análisis de sus proyectos:

| Métrica | Cómo se combina |
|---|---|
| Incidencias, líneas de código, deuda técnica | Sumas |
| Cobertura | Ponderada por las líneas que cubrir |
| Duplicaciones | Ponderadas por las líneas |
| Ratio de deuda | Ponderada por las líneas de código |
| Calificaciones | La peor de los proyectos («la peor de N proyectos») |
| Quality gate | Una solución no tiene uno propio: la página cuenta los gates de sus proyectos («2 de 5 no superados») y nombra los no superados; la tarjeta dice también por qué, con el número de proyectos de cada motivo |
| Evolución de las incidencias | La suma del último valor de cada proyecto en cada fecha de análisis, desde la fecha en que todos los proyectos tienen un análisis; no se muestra cuando un proyecto no tiene ninguno |

Con el tema Read, la tarjeta de una solución en la página Proyectos es una carpeta: su etiqueta representa toda la solución y sus hojas los proyectos, primero los no superados. Elige una hoja para ver solo las medidas de ese proyecto, con un título que nombra ambos, como en **Platform / Platform API**; las hojas mantienen su sitio, y la etiqueta de la carpeta vuelve a toda la solución. Cuando hay más proyectos que hojas, la última abre la lista de todos, con un buscador. Las hojas omiten un scope de npm (`@acme/`) común a todos los nombres.

Con el tema Read, al abrir un proyecto de una solución se ve la ruta **Proyectos › Solución › Proyecto**.

## Favoritos

El marcador de un proyecto o una solución (en su tarjeta y junto a su título) lo marca como favorito, y **Favoritos** en la página Proyectos muestra solo esos. Con el tema Read:

- una solución favorita se muestra entera, con sus proyectos favoritos marcados en ella;
- un proyecto favorito de una solución que no lo es se muestra por separado, con un enlace a la solución a la que pertenece.

Con el tema Hero, la tabla enumera los proyectos favoritos y los de las soluciones favoritas.

Los favoritos y la elección Todos / Favoritos se guardan **en el navegador** (local storage): la UI no tiene cuentas de usuario, así que cada navegador guarda los suyos. Donde el local storage no está disponible, los favoritos duran hasta que se recarga la página.

## Análisis atrasados respecto a su rama

En un proyecto de un repositorio git, la UI compara el commit sobre el que se hizo un análisis (`analysis.vcs` en el informe) con la misma rama en la carpeta ahora. Solo cuentan los commits que tocan la carpeta del proyecto, de modo que los proyectos de un monorepo no quedan marcados por los cambios de los demás.

- En la tarjeta de un proyecto, o en su línea de la tabla, un aviso ámbar **N commits por detrás** (o **Rama movida**, cuando el commit analizado ya no está en la rama tras un rebase o un reset), y **Al día** cuando la rama no tiene commits más nuevos en la carpeta. La descripción emergente nombra ambos commits.
- En la tarjeta de una solución, **N de M atrasados**, con los proyectos en la descripción emergente.
- En la cabecera del proyecto, una franja fina bajo los detalles dice cuánto atraso tiene el análisis mostrado y cuándo se hizo el commit más reciente, y copia el comando `qualis analyze` para la carpeta.

No se muestra nada en los análisis sin rama ni commit (HEAD desacoplado, sin git), ni para una rama que la carpeta no tiene. Las respuestas se conservan 10 segundos.

## La vista del código

De forma predeterminada, los informes no incluyen las fuentes. La vista de archivo lee el archivo de la carpeta del proyecto y lo compara con el `sha256` registrado en el informe:

- **sin cambios**: el código se muestra con las incidencias, la cobertura y las líneas duplicadas;
- **modificado desde el análisis**: el archivo actual se muestra con una advertencia, porque las líneas pueden no coincidir;
- **no disponible**: el archivo ya no está: las incidencias y la cobertura se enumeran por línea.

Un informe analizado con `--include-sources` (`output.includeSources`) lleva el propio código y no necesita ningún archivo fuente.

## Quién puede verla

La UI no tiene inicio de sesión: quien llega a ella ve los informes y el código de los proyectos que muestra. Solo escucha en este ordenador, salvo que elijas otra cosa. Para compartirla, usa una red en la que todos puedan leer esos proyectos, o ponla detrás de un proxy inverso que pida iniciar sesión, y añade a `QUALIS_ALLOWED_HOSTS` el nombre que la gente escribe: las peticiones con nombres de host desconocidos se rechazan. Consulta [Instalar Qualis UI](ui-install.html#settings) para los ajustes y [Modelo de seguridad](security.html#the-web-ui) para lo que la UI rechaza.

## Documentación

**Docs**, en la cabecera o a un lado, abre esta documentación dentro de la UI, con su propia búsqueda: en las páginas de la documentación, la búsqueda de la cabecera recorre las páginas y las reglas. El **?** junto al quality gate, las calificaciones, la cobertura, las pruebas, las duplicaciones, la deuda técnica y las métricas abre la página que los explica, y el **?** junto al nombre de una regla abre la página de la regla.

La imagen publicada ya las contiene.

