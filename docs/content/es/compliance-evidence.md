---
title: Evidencias de cumplimiento
description: Un documento para clientes y auditores, vinculado por una huella a los datos del análisis, con los puntos de contacto con NIS2 y otros marcos.
source: a9cce867990684a4
---
`qualis evidence` convierte el último análisis en un documento que puedes entregar a un cliente o a un auditor: el resultado, lo que muestra respecto a los requisitos de NIS2 y otros textos, los límites del análisis y la huella SHA-256 de los datos de los que procede.

```bash
qualis analyze
qualis evidence
```

Escribe una carpeta en `.qualis/evidence/`, con el nombre de la huella:

| Archivo | Contenido |
|---|---|
| `evidence.pdf`, `evidence.html` | El documento. |
| `report.json` | Los datos a los que corresponde la huella. Entrégalo junto con el documento. |

El PDF necesita Chrome, Chromium o Edge en el equipo. `QUALIS_BROWSER=<program>` indica uno que Qualis no encuentra; con `--format html` no hace falta. Las opciones están en [Línea de comandos](cli.html#qualis-evidence).

## Recorrer las evidencias en el tiempo

Un análisis posterior nunca sobrescribe una evidencia: cada una tiene su propia carpeta. Cuando un proyecto tiene alguna, [Qualis UI](web-ui.html) muestra una página **Evidencias** con el último documento delante y los anteriores detrás. Al ir atrás en el tiempo, con los botones, las flechas izquierda y derecha o una fecha de la línea, cada uno pasa adelante. Desde ahí puedes abrir el documento y descargar el PDF y `report.json`.

La página Evidencias de una solución pone los documentos de todos sus proyectos en una sola línea. La UI no encuentra las evidencias escritas en otro lugar con `--output`.

## Qué prueba y qué no

El documento **no es un certificado de conformidad**, y no lo emite ningún organismo acreditado. Reúne evidencias para una evaluación que hace otra persona. La huella prueba que `report.json` no ha cambiado desde que se creó el documento. No prueba quién ejecutó el análisis ni cuándo.

Analiza un commit sin cambios locales: así el documento indica la versión del código de la que trata. Cuando no puede hacerlo, lo advierte.

## Verificar un documento

```bash
qualis validate report.json --fingerprint <the fingerprint printed on the document>
```

El comando termina con `2` cuando los datos son otros. [El cálculo de la huella](report-format.html#fingerprint) es público, así que otras herramientas también pueden comprobarla.

## Los requisitos

Cada requisito tiene un estado que indica hasta qué punto lo cubrió el análisis, no si el resultado es bueno. El resultado está al lado, en cifras. El documento está en inglés, y también los nombres de los estados.

| Estado | Significado |
|---|---|
| Evidence (evidencia) | El análisis cubrió el punto. |
| Partial evidence (evidencia parcial) | Cubrió una parte: algunos paquetes no se comprobaron, o el requisito pide también lo que un análisis de código no puede ver. |
| No evidence (sin evidencia) | No tiene datos sobre el punto. |

| Texto | Requisitos con un punto de contacto |
|---|---|
| [NIS2, Directiva (UE) 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj) | Art. 21, apdo. 2, letras d) y e) |
| [Reglamento de Ejecución (UE) 2024/2690](https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj), para los proveedores digitales que enumera | Anexo, 6.2, 6.5 y 6.10 |
| [Medidas básicas de la ACN](https://www.acn.gov.it/portale/nis), NIS2 en Italia | PR.PS-06, ID.RA-01, ID.RA-08, ID.AM-02, GV.SC-07 |
| [Cyber Resilience Act, Reglamento (UE) 2024/2847](https://eur-lex.europa.eu/eli/reg/2024/2847/oj) | Anexo I, parte I, punto 2, letra a), parte II, puntos 1 y 3 |
| [DORA, Reglamento Delegado (UE) 2024/1774](https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj) | Art. 16, apdos. 3 y 8 |
| [ISO/IEC 27001:2022](https://www.iso.org/standard/27001) | A.5.21, A.8.8, A.8.25, A.8.28, A.8.29 |

Las referencias se comprobaron el 30 de diciembre de 2026. Los demás requisitos de estos textos, como la gestión de incidentes, las copias de seguridad, el control de acceso y la formación, quedan fuera de un análisis de código.

## Coste estimado de reconstrucción

`--estimate` añade una sección aparte: cuánto podría costar volver a escribir el software desde cero con un equipo tradicional. No es el valor de mercado del software ni una evidencia de cumplimiento. Los mismos datos y la misma tarifa dan siempre las mismas cifras.

- **COCOMO II.2000**, modelo Post-Architecture con todos los factores en su valor nominal: meses-persona = 2,94 × (tamaño / 1000)^1,0997, con 19 días de 8 horas al mes ([manual de definición del modelo](https://student.cs.uwaterloo.ca/~cs430/CII_modelman2000.0.pdf)). El modelo cuenta las sentencias lógicas con sus declaraciones. Qualis cuenta las sentencias ejecutables, que son menos, y las líneas de código, que son más, así que el resultado es un intervalo entre ambas. El código de pruebas queda fuera.
- **El historial de git**, como comparación: un día-persona es un día en el que un autor hizo al menos un commit. Un clon superficial (shallow) no tiene comparación.

La tarifa es de 500 dólares al día; `--day-rate 650` la cambia. Más líneas dan una estimación más alta aunque el código sea peor, y el código generado, por una herramienta o por IA, la sube mucho: una gran diferencia con el historial de git puede ser una señal de ello.

## Tu propia plantilla

`--template <file>` usa otra página HTML, con tu marca. Parte de [la plantilla de Qualis]({{tree-url}}/packages/cli/templates/evidence.html). La sintaxis es un pequeño subconjunto de Mustache, y una plantilla no ejecuta código:

| Etiqueta | |
|---|---|
| `{{project.name}}` | Escribe un valor. Todos los valores se escapan. |
| `{{#findings.issues}}…{{/findings.issues}}` | Repite su contenido para cada elemento de una lista, o lo muestra cuando el valor existe. |
| `{{^analysis.commit}}…{{/analysis.commit}}` | Muestra su contenido cuando el valor falta, está vacío o es cero. |

Un nombre desconocido detiene el comando con un error. Conserva la huella y la frase que dice que el documento no es un certificado.
