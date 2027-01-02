---
title: Fuentes
description: Todas las fuentes autorizadas que citan las reglas, las métricas y los formatos, y cómo se eligen.
source: 97b3d0c69d5470e2
---
Una regla existe en Qualis solo si la documentación oficial describe el problema que detecta. Esta página enumera todas las fuentes: {{source-count}} páginas citadas por las reglas, más las referencias en que se basan las métricas y los formatos de archivo.

## Cómo se eligen las fuentes

- **Primero, las autoridades.** Catálogos de debilidades y estándares (MITRE CWE, NIST, RFC del IETF, ISO/IEC, OMG), guías de seguridad (OWASP) y la documentación de la plataforma a la que se aplica la regla (MDN para JavaScript, Node.js, Microsoft Learn para .NET, el manual de TypeScript).
- **Afirmaciones exactas.** Cada referencia apunta a la página, y cuando es posible a la sección, que respalda la regla. Cada enlace se comprobó con la página publicada; cuando una página no respaldaba una afirmación, se reformuló la regla o se usó otra fuente.
- **Palabras propias.** Las páginas de las reglas resumen las fuentes; no las copian.
- **Analizadores integrados.** Las reglas de los paquetes de ESLint y Roslyn se ejecutan sin cambios; cada una enlaza a la página oficial de sus mantenedores (eslint.org, typescript-eslint.io, Microsoft Learn), y las reglas de seguridad y fiabilidad citan también la CWE correspondiente cuando existe. Sus perfiles predeterminados parten de los de los propios mantenedores: las configuraciones recomendadas de ESLint y typescript-eslint, y el modo de análisis Recommended de Microsoft con las reglas que el SDK de .NET notifica como advertencias de forma predeterminada. El paquete de ESLint añade otras reglas suyas sobre errores y legibilidad, y las dos de React sobre los hooks (react.dev).
- **Los umbrales se identifican.** Cuando un número procede de un estándar (10 para la complejidad ciclomática en NIST SP 500-235, 7 parámetros y 1000 líneas por archivo en ISO/IEC 5055), la regla lo dice; cuando es una convención (el objetivo de cobertura predeterminado del quality gate, el coste de desarrollo por línea), también lo dice la documentación.

{{sources}}
