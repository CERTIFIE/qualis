---
title: Secretos y datos personales
description: Encuentra claves, contraseñas y datos de personas reales en los archivos que git no ignora.
source: d48a5d0a1cef441f
---
`qualis analyze` busca secretos (claves de API, claves privadas, contraseñas, certificados) y datos personales (códigos fiscales, cuentas bancarias, nombres, direcciones, correos) en el repositorio. Ninguno debe estar en el control de versiones: quien tiene una copia del repositorio también los tiene, y el historial de git los conserva cuando el archivo ya no está.

## Qué archivos se leen

Todos los archivos que git no ignora, sea cual sea su lenguaje: los que git rastrea, también cuando `.gitignore` los nombra, y los nuevos que tomaría el próximo `git add`. Los archivos de `build`, `dist` y las demás carpetas excluidas del análisis del código también se leen cuando están en el repositorio.

Se respetan los patrones `exclude` de la [configuración](configuration.html#files). Los archivos de más de 2 MB no se leen, y un aviso los enumera. Fuera de un árbol de trabajo de git no se busca nada, y los diagnósticos del informe lo dicen.

## Qué se encuentra

Ocho reglas, activadas de forma predeterminada:

| Regla | Qué encuentra | Tipo |
| --- | --- | --- |
| [`sensitive-data:private-key`](rules/sensitive-data/private-key.html) | Claves privadas PEM, OpenSSH, PGP y PuTTY | Vulnerabilidad, bloqueante |
| [`sensitive-data:api-token`](rules/sensitive-data/api-token.html) | Claves y tokens de servicios conocidos | Vulnerabilidad, crítica |
| [`sensitive-data:written-credential`](rules/sensitive-data/written-credential.html) | Contraseñas en archivos de configuración, cadenas de conexión y direcciones | Vulnerabilidad, crítica |
| [`sensitive-data:secret-file`](rules/sensitive-data/secret-file.html) | `.env`, almacenes de claves, estados de Terraform y archivos similares | Security hotspot, crítico |
| [`sensitive-data:certificate`](rules/sensitive-data/certificate.html) | Certificados X.509 | Security hotspot, menor |
| [`sensitive-data:personal-identifier`](rules/sensitive-data/personal-identifier.html) | Códigos fiscales, IBAN, tarjetas de pago, con sus dígitos de control | Security hotspot, crítico |
| [`sensitive-data:personal-record`](rules/sensitive-data/personal-record.html) | Nombres y direcciones postales en registros, tablas y SQL | Security hotspot, mayor |
| [`sensitive-data:contact-data`](rules/sensitive-data/contact-data.html) | Correos y números de teléfono de personas | Security hotspot, menor |

Aquí una vulnerabilidad es crítica o peor, así que hace fallar el [quality gate](quality-gate.html) predeterminado. Un hotspot debe revisarse, porque solo una persona distingue los datos reales de los inventados: hace fallar el gate cuando está en código nuevo. Los datos personales producen una incidencia por archivo, con el número de valores.

## Los valores quedan fuera del informe

Una incidencia dice qué se encontró y dónde, nunca el valor. Con `--include-sources`, los valores encontrados se sustituyen por `*` en las fuentes del informe. La comprobación se ejecuta en tu ordenador y no envía nada.

## Cuando se encuentra un secreto

1. **Revócalo** en el servicio que lo emitió y crea uno nuevo. Quitarlo del archivo no basta: sigue en el historial de git.
2. Guarda el nuevo fuera del repositorio: una variable de entorno, los secretos de la pipeline, un almacén de secretos.
3. Añade el archivo a `.gitignore` y deja de rastrearlo con `git rm --cached <file>`.
4. Si el repositorio se compartió, considera reescribir su historial. Para los datos personales suele ser la única forma de borrarlos.

## Aceptar un resultado

Las reglas admiten los mismos [ajustes](configuration.html#rules) que las demás. En el código de pruebas se buscan claves y tokens, pero no contraseñas ni datos personales, salvo que `scope` lo indique:

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:contact-data": "off",
    "sensitive-data:personal-record": { "scope": "all" },
    "sensitive-data:private-key": { "exclude": ["test/certs/**"] }
  }
}
```

Un comentario `qualis-ignore-next-line` [suprime una incidencia](configuration.html#suppressing-an-issue) en los archivos que tienen comentarios.

## Límites

- El historial de git no se lee: solo los archivos tal como están ahora.
- Un nombre en texto libre no se reconoce, solo en un campo, una columna o un elemento que diga qué es.
- Una contraseña sin un nombre que la delate, o formada por una sola palabra, puede pasar inadvertida.
- En una [solución](several-projects.html), los archivos que no pertenecen a ningún proyecto (un `.env` en la raíz) no están en ningún informe: el comando imprime un aviso de seguridad por cada resultado, que no cambia el quality gate.
