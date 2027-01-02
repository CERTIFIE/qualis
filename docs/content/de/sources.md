---
title: Quellen
description: Alle maßgeblichen Quellen, die von Regeln, Metriken und Formaten zitiert werden, und wie sie ausgewählt werden.
source: 97b3d0c69d5470e2
---
Eine Regel gibt es in Qualis nur, wenn offizielle Dokumentation das Problem beschreibt, das sie erkennt. Diese Seite führt alle Quellen auf: {{source-count}} von den Regeln zitierte Seiten, dazu die Verweise hinter den Metriken und Dateiformaten.

## Wie Quellen ausgewählt werden

- **Maßgebliche Stellen zuerst.** Schwachstellenkataloge und Standards (MITRE CWE, NIST, RFCs der IETF, ISO/IEC, OMG), Sicherheitsleitfäden (OWASP) und die Dokumentation der Plattform, für die die Regel gilt (MDN für JavaScript, Node.js, Microsoft Learn für .NET, das TypeScript-Handbuch).
- **Genaue Aussagen.** Jeder Verweis zeigt auf die Seite, und wenn möglich auf den Abschnitt, der die Regel stützt. Jeder Link wurde mit der veröffentlichten Seite abgeglichen; stützte eine Seite eine Aussage nicht, wurde die Regel umformuliert oder eine andere Quelle verwendet.
- **Eigene Worte.** Die Regelseiten fassen die Quellen zusammen; sie kopieren sie nicht.
- **Eingebundene Analysatoren.** Die Regeln der Pakete für ESLint und Roslyn laufen unverändert; jede verlinkt die offizielle Seite ihrer Maintainer (eslint.org, typescript-eslint.io, Microsoft Learn), und Regeln zu Sicherheit und Zuverlässigkeit nennen auch die passende CWE, sofern es eine gibt. Ihre Standardprofile gehen von denen der Maintainer aus: den empfohlenen Konfigurationen von ESLint und typescript-eslint und dem Analysemodus Recommended von Microsoft mit den Regeln, die das .NET SDK standardmäßig als Warnung meldet. Das ESLint-Paket ergänzt weitere ihrer Regeln zu Fehlern und Lesbarkeit und die beiden von React zu Hooks (react.dev).
- **Schwellen sind gekennzeichnet.** Stammt eine Zahl aus einem Standard (10 für die zyklomatische Komplexität in NIST SP 500-235, 7 Parameter und 1000 Zeilen je Datei in ISO/IEC 5055), sagt das die Regel; ist sie eine Konvention (das Standardziel der Abdeckung im Quality Gate, die Entwicklungskosten je Zeile), sagt auch das die Dokumentation.

{{sources}}
