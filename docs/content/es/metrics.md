---
title: Métricas
description: Qué mide cada métrica, cómo se calcula y cómo leerla.
source: e5b857232a87f6f9
---
Las métricas describen el código sin juzgarlo; quienes juzgan son las reglas y el quality gate. Cada métrica siguiente la calcula el plugin de lenguaje para cada archivo y cada función, y la agrega el núcleo. Los plugins de terceros siguen las mismas definiciones, que forman parte del [contrato de los plugins](plugins.html).

## Tamaño

| Métrica | Definición |
|---|---|
| Líneas | Líneas físicas. Un salto de línea final no empieza una línea nueva. |
| Líneas de código (`ncloc`) | Líneas que contienen al menos un token que no es un comentario. Se excluyen las líneas en blanco y las que solo tienen comentarios. |
| Líneas de comentario | Líneas que contienen texto de comentario con al menos una letra o un dígito. Las líneas decorativas como `/*` o `// -----` no se cuentan. |
| Densidad de comentarios | Líneas de comentario ÷ (líneas de código + líneas de comentario) × 100. |
| Funciones | Elementos similares a funciones con cuerpo: funciones, métodos, constructores, accesores, funciones locales y lambdas. |
| Clases | Clases (TypeScript, JavaScript, Ruby) y clases, structs y records (C#). |
| Sentencias | Sentencias ejecutables; los bloques y las sentencias vacías no se cuentan. |

## Complejidad ciclomática

La complejidad ciclomática de McCabe cuenta los caminos linealmente independientes de una función, que es también el número mínimo de casos de prueba que los cubren todos. Para una función es **1 + el número de puntos de decisión**:

| Lenguaje | Puntos de decisión |
|---|---|
| TypeScript, JavaScript | `if`, `?:`, `for`, `for…in`, `for…of`, `while`, `do`, cada `case` (no `default`), `catch`, `&&`, `\|\|`, `??`, `&&=`, `\|\|=`, `??=` |
| C# | `if`, `?:`, `for`, `foreach`, `while`, `do`, cada etiqueta `case`, cada rama de una expresión switch salvo el descarte `_`, `catch`, `&&`, `\|\|`, `??`, `??=` |
| Ruby | `if`, `unless`, `elsif`, `?:`, `while`, `until`, `for`, cada valor de un `when`, cada patrón `in` salvo el que lo acepta todo, `rescue`, `&&`, `\|\|`, `and`, `or`, `&&=`, `\|\|=` |

La complejidad de un archivo es la suma de la de sus funciones más los puntos de decisión fuera de ellas. NIST SP 500-235 recomienda un límite de 10 por función; ISO/IEC 5055 señala las funciones por encima de 20. Qualis agrupa las funciones en las franjas de la guía de referencia SEI C4:

| Franja | Complejidad | Lectura |
|---|---|---|
| Baja | 1–10 | Simple, riesgo bajo |
| Moderada | 11–20 | Más compleja, riesgo moderado |
| Alta | 21–50 | Compleja, riesgo alto |
| Muy alta | por encima de 50 | Riesgo muy alto, difícil de probar |

La **densidad de complejidad** es la complejidad ciclomática por cada 1000 líneas de código; permite comparar proyectos de distinto tamaño.

## Complejidad cognitiva

La complejidad cognitiva estima lo difícil que es *entender* una función, más que probarla. Sigue la definición de G. Ann Campbell:

- **+1 por cada ruptura del flujo lineal**: `if`, `else if`, `else`, `?:`, `switch`, bucles, `catch`, `break`/`continue` con etiqueta (TypeScript), `goto` (C#), cada secuencia de operadores lógicos iguales (`a && b && c` cuenta 1, `a && b || c` cuenta 2) y cada llamada recursiva.
- **+1 por nivel de anidamiento** para las estructuras que anidan (`if`, `?:`, `switch`, bucles, `catch`), pero no para `else if` ni `else`.
- **El anidamiento aumenta** dentro de esas estructuras y dentro de funciones anidadas y lambdas; sus estructuras cuentan para la función que las contiene. En Ruby `case` equivale a `switch` y `rescue` a `catch`; un bloque normal aumenta el anidamiento sin ser una función propia.
- **Las formas abreviadas son gratis**: `?.` y `??` no añaden nada.

Un `switch` con muchos casos cuesta 1 en lugar de uno por caso; por eso puede tener una complejidad ciclomática alta pero una cognitiva baja.

## Profundidad de anidamiento y parámetros

La **profundidad máxima de anidamiento** es el anidamiento más profundo de `if`, bucles, `switch` y `try` dentro de una función (una cadena de `else if` cuenta como un nivel). **Parámetros** es el número de parámetros declarados (sin contar el parámetro `this` de TypeScript). ISO/IEC 5055 usa 7 parámetros como umbral, que aplican las reglas `too-many-parameters`.

## Medidas de Halstead

La «software science» de Halstead cuenta los tokens de un programa como **operadores** (palabras clave, puntuación, operadores) y **operandos** (identificadores, literales, `this`, `true`, `null`…). Los paréntesis y corchetes de cierre se cuentan una vez junto con su apertura.

| Medida | Fórmula |
|---|---|
| Vocabulario *n* | n₁ + n₂ (operadores distintos + operandos distintos) |
| Longitud *N* | N₁ + N₂ (total de operadores + total de operandos) |
| Volumen *V* | N × log₂ n |
| Dificultad *D* | (n₁ ÷ 2) × (N₂ ÷ n₂) |
| Esfuerzo *E* | D × V |
| Tiempo *T* | E ÷ 18 segundos |
| Bugs previstos *B* | E^(2/3) ÷ 3000 |

El volumen crece con la cantidad de información del código; la dificultad crece cuando muchos operadores reutilizan pocos operandos. Las estimaciones de tiempo y bugs son modelos históricos y aproximados: compáralas entre funciones, no las leas como valores absolutos.

## Índice de mantenibilidad

El índice de mantenibilidad combina volumen, complejidad y tamaño en un valor entre 0 y 100. Qualis usa la variante documentada para Visual Studio:

```text
MI = max(0, (171 − 5.2 × ln(V) − 0.23 × CC − 16.2 × ln(LOC)) × 100 ÷ 171)
```

donde *V* es el volumen de Halstead, *CC* la complejidad ciclomática y *LOC* las líneas de código de la función.

| Franja | Intervalo | Lectura |
|---|---|---|
| Alta | 20–100 | Buena mantenibilidad |
| Moderada | 10–19 | Mantenibilidad moderada |
| Baja | 0–9 | Mantenibilidad baja |

El índice de mantenibilidad de un archivo en el informe es el más bajo de los de sus funciones: la función más débil es la que dará problemas a quien mantenga el código.

## Puntos críticos

El informe enumera las diez funciones con mayor complejidad ciclomática, las diez con mayor complejidad cognitiva y las diez con menor índice de mantenibilidad. Son el mejor punto de partida para una refactorización.
