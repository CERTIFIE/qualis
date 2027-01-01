---
title: Was ist Qualis
description: Qualis ist ein offener statischer Codeanalysator mit Regeln samt Quellen, Metriken für Menschen, einem offenen Berichtsformat und Sprachen als Plugins.
source: 0108127c2e12b587
---
Qualis analysiert den Quellcode eines Repositorys und beantwortet eine Frage für das Team: **Ist diese Änderung gut genug zum Ausliefern?** Es prüft Sicherheit, Zuverlässigkeit und Wartbarkeit, liest Testergebnisse und Abdeckung, findet duplizierten Code und wertet ein Quality Gate aus, das den Build bestehen oder scheitern lässt. Jede Regel stammt aus einer offiziellen Quelle.

## Die drei Teile

| Teil | Was er tut | Brauchst du ihn? |
|---|---|---|
| **Qualis CLI** | Der Befehl `qualis`. Er analysiert ein Repository, gibt die Ergebnisse aus und speichert sie als JSON in `.qualis/`. | Ja |
| **Plugins** | Bringen der CLI eine Sprache bei. TypeScript, JavaScript, C# und Ruby sind enthalten. | Enthalten; füge weitere hinzu, wenn du sie brauchst |
| **Qualis UI** | Eine Webanwendung, die die Ergebnisse deiner Repositorys zeigt: Quality Gate, Befunde, Code, Abdeckung, Verlauf. | Optional |

## Von null zu Ergebnissen

1. **[Installiere die CLI](installation.html)**: `npm install --global {{npm-scope}}/qualis`.
2. **[Analysiere ein Repository](usage.html)**: Führe `qualis analyze` im Stammverzeichnis des Repositorys aus und lies die Ergebnisse im Terminal.
3. **[Füge Plugins hinzu](add-plugins.html)**, falls die mitgelieferten deine Sprachen nicht abdecken.
4. **Nutze die Ergebnisse**: `.qualis/report.json` folgt einem [veröffentlichten JSON-Format](report-format.html), du kannst also eigene Seiten oder Werkzeuge darauf aufbauen, oder…
5. **[Installiere Qualis UI](ui-install.html)** und **[verbinde das Repository](web-ui.html)**, um die Ergebnisse zu durchstöbern.

Du willst Qualis erweitern? Siehe [Ein Plugin schreiben](plugins.html) und [Mitwirken](contributing.html).

```text title="Terminal"
$ qualis analyze
Quality gate "Qualis default": FAILED
  ✗ issues (new code) = 3  fails when > 0
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     A  0 bugs
  Maintainability A  12 code smells, debt 2.1h (0.4%)
  Coverage        81.4%  lines 84.0%, branches 72.5%
  Duplications     1.2%  3 blocks, 41 lines

Report: .qualis/report.json
```

## Funktionen

```features
Regeln mit Quellen | {{rule-count}} Regeln für TypeScript, JavaScript, C# und Ruby: Qualis-Regeln auf Grundlage von CWE, OWASP, NIST, MDN und Microsoft Learn, dazu die Analysatoren ESLint, typescript-eslint und Microsoft .NET.
Metriken für Menschen | Zyklomatische und kognitive Komplexität, Verschachtelung, Halstead und Wartbarkeitsindex für jede Funktion, mit den Brennpunkten, die man zuerst ansehen sollte.
Quality Gate | Bedingungen für Bewertungen, Abdeckung, Duplikate und Tests. Ein nicht bestandenes Gate endet mit Code 1 und stoppt den Build.
Neuer Code | Zeilen, die seit dem Referenz-Branch hinzugefügt oder geändert wurden, werden für sich gemessen, damit das Gate die Änderung beurteilt.
Offener Bericht | report.json folgt einem veröffentlichten JSON Schema: Jedes Werkzeug kann es lesen. Die SARIF-Ausgabe speist das Code-Scanning.
Jede Sprache | Sprachen sind Plugins: ein JavaScript-Modul oder eine beliebige ausführbare Datei, die JSON-RPC über stdio spricht.
```

## So funktioniert es

1. **Dateien finden.** Von git verfolgte (oder zu `include` passende) Dateien werden dem Plugin zugeordnet, das ihre Endung behandelt.
2. **Analysieren.** Jedes Sprach-Plugin liefert Befunde, Messwerte, Metriken je Funktion und Tokens für die Duplikaterkennung; Regelpakete (ESLint, Roslyn) ergänzen die Befunde ihrer Analysatoren.
3. **Zusammenführen.** Der Kern erkennt Duplikate, importiert Abdeckungs- und Testberichte, berechnet die Zeilen des neuen Codes aus git und die Bewertungen.
4. **Entscheiden.** Das Quality Gate wertet seine Bedingungen aus; der Bericht wird als JSON (und SARIF) geschrieben.

## Grundsätze

- **Jede Regel hat eine Quelle.** Eine Regel gibt es nur, wenn offizielle Dokumentation das Problem beschreibt. Die Seite der Regel fasst die Quelle in unseren eigenen Worten zusammen und verlinkt sie; siehe [Quellen](sources.html).
- **Ehrliche Zahlen.** Wo ein Schwellenwert eine Konvention und kein Standard ist (zum Beispiel das vorgegebene Abdeckungsziel), sagt die Dokumentation das, und der Wert ist konfigurierbar.
- **Offene Verträge.** Bericht, Konfiguration und Plugin-Protokoll sind JSON Schemas unter der Lizenz Apache-2.0.
