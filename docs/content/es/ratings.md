---
title: Calificaciones y deuda técnica
description: Cómo las incidencias se convierten en calificaciones de A a E de seguridad, fiabilidad y mantenibilidad, y cómo se estima la deuda técnica.
source: e54965b5cd846124
---
Cada incidencia tiene un **tipo** y una **gravedad**. El tipo decide a qué característica de calidad afecta; los nombres de las características siguen el modelo de calidad del producto ISO/IEC 25010.

| Tipo | Característica | Efecto |
|---|---|---|
| Vulnerabilidad | Seguridad | Baja la calificación de seguridad. |
| Hotspot de seguridad | Seguridad | Necesita una revisión manual; se cuenta, pero **no** baja la calificación. |
| Bug | Fiabilidad | Baja la calificación de fiabilidad. |
| Code smell | Mantenibilidad | Añade deuda técnica. |

Las gravedades son `blocker`, `critical`, `major`, `minor` e `info`. Cada regla tiene una gravedad predeterminada, que la [configuración](configuration.html#rules) puede cambiar.

## Calificaciones de seguridad y fiabilidad

La calificación depende de la peor incidencia:

| Calificación | Peor vulnerabilidad (seguridad) o bug (fiabilidad) |
|---|---|
| A | ninguna, o solo `info` |
| B | al menos una `minor` |
| C | al menos una `major` |
| D | al menos una `critical` |
| E | al menos una `blocker` |

## Deuda técnica

Cada regla estima el tiempo necesario para corregir una incidencia (`effortMinutes`, que se muestra en la página de cada regla; algunas reglas lo ajustan, por ejemplo según cuánto supera una función el límite de complejidad). La **deuda técnica** es la suma de las estimaciones de corrección de las incidencias de mantenibilidad. Expresar la calidad como un coste de corrección es la idea del método SQALE (Letouzey).

## Calificación de mantenibilidad

La **ratio de deuda** compara la deuda con el coste estimado de escribir el código:

```text
debt ratio = technical debt ÷ (lines of code × development cost per line) × 100
```

| Calificación | Ratio de deuda (umbrales predeterminados) |
|---|---|
| A | ≤ 5 % |
| B | ≤ 10 % |
| C | ≤ 20 % |
| D | ≤ 50 % |
| E | por encima del 50 % |

> [!WARNING]
> El coste de desarrollo por línea (30 minutos) y los umbrales son convenciones, no valores fijados por un estándar. Cámbialos con `ratings.developmentCostMinutesPerLine` y `ratings.maintainabilityThresholds` si tu equipo estima de otra forma; mantenlos estables en el tiempo para que las calificaciones sigan siendo comparables.

## En código nuevo

Las mismas calificaciones se calculan con las incidencias del [código nuevo](new-code.html), usando como tamaño las líneas de código nuevas, para poder juzgar un cambio por sí solo.
