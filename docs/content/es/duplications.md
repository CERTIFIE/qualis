---
title: Duplicaciones
description: Cómo se detecta y se mide el código duplicado.
source: 888c0500fed9e77c
---
El código duplicado es una debilidad de mantenibilidad (CWE-1041, Use of Redundant Code): una corrección aplicada a una copia se olvida fácilmente en las demás.

## Detección

Qualis encuentra **clones de tipo 1** en la clasificación de Roy y Cordy: fragmentos de código idénticos, sin tener en cuenta el formato ni los comentarios.

1. Cada plugin convierte un archivo en una secuencia de tokens. Los comentarios y los espacios no son tokens; las declaraciones de importación (TypeScript), las directivas `using` (C#) y las líneas `require` (Ruby) se dejan fuera, porque las listas de importaciones parecidas no son duplicación.
2. El núcleo calcula el hash de cada ventana de `minTokens` tokens consecutivos (hash rodante de Karp-Rabin) en todos los archivos.
3. Las ventanas coincidentes se amplían hasta los bloques comunes más largos y se verifican token a token.
4. Se informa de un bloque cuando tiene al menos `minTokens` tokens (100 de forma predeterminada) y abarca al menos `minLines` líneas (10 de forma predeterminada) en cada aparición. Las apariciones que se solapan en el mismo archivo se descartan.

## Medidas

| Medida | Definición |
|---|---|
| Bloques duplicados | Número de apariciones de bloques duplicados. |
| Líneas duplicadas | Líneas que pertenecen al menos a una aparición. |
| Archivos duplicados | Archivos con al menos una línea duplicada. |
| Densidad de líneas duplicadas | Líneas duplicadas ÷ líneas × 100. |

Cada grupo de duplicación del informe enumera sus apariciones con el archivo y el intervalo de líneas.

Solo se compara el código de producción: el código de pruebas (`tests.sources`) y `duplication.exclude` quedan fuera, y en una solución cada proyecto se compara consigo mismo, no con los demás. Una densidad del 0 % significa que no se repite ningún bloque de al menos `minTokens` tokens y `minLines` líneas; la UI indica qué umbrales y cuántos archivos comparó el análisis. Las copias de funciones auxiliares más cortas (una función de 20 líneas suele tener menos de 100 tokens) necesitan un `minTokens` menor. Cuando `duplication.enabled` es false, la UI dice que la detección está desactivada en lugar de mostrar 0 %.

## Ajustes

Aumenta `duplication.minTokens` para informar solo de copias grandes; incluye en `duplication.exclude` el código generado o de terceros para mantenerlo en el análisis pero fuera de las medidas de duplicación.
