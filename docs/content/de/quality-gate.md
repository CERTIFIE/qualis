---
title: Quality Gate
description: Die Bedingungen, die entscheiden, ob eine Analyse besteht, das Standard-Gate und wie du dein eigenes definierst.
source: a9e98195f069107d
---
Das Quality Gate ist eine Liste von Bedingungen für Metriken. Die Analyse **besteht nicht**, wenn mindestens eine Bedingung nicht erfüllt ist; die CLI endet dann mit Code 1.

## Standard-Gate

| Metrik | Geltungsbereich | Nicht bestanden, wenn |
|---|---|---|
| Befunde | Neuer Code | über 0 |
| Sicherheits-Hotspots | Neuer Code | über 0 |
| Abdeckung | Neuer Code | unter 80 % |
| Duplizierte Zeilen | Neuer Code | über 3 % |
| Sicherheitsbewertung | Gesamt | schlechter als C: eine kritische oder blockierende Schwachstelle im Code oder in einer Abhängigkeit |
| Fehlgeschlagene Tests | Gesamt | über 0 |
| Nicht analysierte Dateien | Gesamt | über 0 |

Das Standard-Gate konzentriert sich auf neuen Code: Ein altes Projekt kann Qualis einführen, ohne zuerst seine Vergangenheit zu bereinigen, während jede Änderung sauber sein muss, ohne neue Befunde und ohne neue Sicherheits-Hotspots. Drei Bedingungen für den gesamten Code gelten überall, auch auf dem Standardbranch, wo es keinen neuen Code gibt: Eine kritische Schwachstelle (auch eine bekannte kritische CVE in einer Abhängigkeit), ein fehlgeschlagener Test und eine Datei, die nicht analysiert werden konnte, lassen das Gate scheitern. Die Ziele für Abdeckung und Duplikate sind Teamkonventionen; passe sie an dein Projekt an.

## Keine Daten

Eine Bedingung, deren Metrik nicht verfügbar ist, hat **keine Daten**. Der Bericht nennt den Grund (`reason`) und die angewendete Regelung (`onNoData`), und die Zusammenfassung gibt beides unter der Bedingung aus. Typische Gründe:

- kein Abdeckungs- oder Testbericht ist konfiguriert, das konfigurierte Muster trifft keine Datei, oder die Berichte nennen keine der analysierten Dateien (falsche Pfade);
- neuer Code lässt sich nicht bestimmen: Das Projekt liegt nicht in einem git-Arbeitsverzeichnis, der Klon ist flach, oder der Zielbranch des Pull Requests wurde nicht geholt (siehe [Neuer Code](new-code.html#ci-checkouts));
- nicht alle Abhängigkeiten konnten auf Schwachstellen geprüft werden (die Quellen der Sicherheitshinweise waren nicht erreichbar, oder `--offline` ohne zwischengespeicherte Antworten). Dann hat eine Gesamtbedingung `securityRating` oder `vulnerabilities`, die bestehen würde, **unvollständige Daten**: Sie behält ihren Wert, wird aber wie eine Bedingung ohne Daten behandelt, weil sie nur für den Code und die geprüften Pakete besteht. Eine Bedingung, die ohnehin nicht erfüllt ist, bleibt nicht erfüllt.

Was eine solche Bedingung bewirkt, legt `onNoData` fest, für das ganze Gate oder je Bedingung:

| `onNoData` | Wirkung |
|---|---|
| `"warn"` (Standard außerhalb der CI und überall bei fehlenden Tests und fehlender Abdeckung) | Die Bedingung bleibt **ohne Daten** und lässt das Gate nicht scheitern; Zusammenfassung und Diagnosen warnen, dass sie nicht ausgewertet wurde. |
| `"fail"` (Standard in der CI für die anderen Bedingungen) | Die Bedingung ist **nicht bestanden**, und damit auch das Gate. |
| `"ignore"` | Die Bedingung bleibt **ohne Daten**, ohne Warnung. |

```json title="qualis.config.json"
{
  "qualityGate": {
    "onNoData": "fail",
    "conditions": [
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 80 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0, "onNoData": "ignore" }
    ]
  }
}
```

`qualis analyze --strict` wendet `"fail"` auf jede Bedingung ohne eigenes `onNoData` an, ohne die Konfiguration zu ändern. In der CI (die Variable `CI` ist gesetzt, wie bei GitHub Actions, GitLab und den meisten Diensten, oder Azure Pipelines, Jenkins, TeamCity, Buildkite) ist das der Standard, wenn die Konfiguration kein `qualityGate.onNoData` setzt: Niemand liest die Warnungen einer Pipeline, die besteht. Fehlende Testergebnisse und fehlende Abdeckung sind die Ausnahme: Sie ergeben auch in der CI nur eine Warnung, weil ein Projekt keine Tests haben kann. Mit `--strict` oder `"onNoData": "fail"` lassen sie das Gate scheitern. `--no-strict` behält dort `"warn"` bei.

`--quiet` verbirgt nicht, was nicht gemessen wurde: Bedingungen ohne Daten, Analysefehler (nicht analysierte Dateien) und Sicherheitswarnungen werden weiterhin auf stderr ausgegeben.

Manche Bedingungen gelten für eine Analyse nicht und scheitern nie an fehlenden Daten: Bedingungen für neuen Code auf dem Referenzbranch selbst (es gibt keinen neuen Code zu beurteilen) oder bei ausgeschalteter Erkennung, und Abdeckung oder Duplikate im neuen Code, wenn die Änderung keine Codezeile hinzufügt.

Ein Abdeckungs- oder Testbericht auf der Befehlszeile (`--coverage`, `--tests`), der keine Datei trifft, beendet die Analyse mit Exit-Code 2: Die Pipeline hat genau diese Datei verlangt. Ein Muster der Konfiguration (`coverage.reports`, `tests.reports`), das keine Datei trifft, ergibt dagegen keine Daten, weil dieselbe Konfiguration auch für Läufe ohne Tests dient (auf dem Rechner einer Entwicklerin oder eines Entwicklers): Das Gate scheitert daran nur mit `--strict` oder `"onNoData": "fail"`, auch in der CI.

## Eigenes Gate

```json title="qualis.config.json"
{
  "qualityGate": {
    "name": "Release",
    "conditions": [
      { "metric": "securityRating", "scope": "overall", "operator": "gt", "threshold": "A" },
      { "metric": "securityHotspots", "scope": "new", "operator": "gt", "threshold": 0 },
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 90 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0 }
    ]
  }
}
```

- `operator` ist `gt` (nicht bestanden, wenn der Wert größer oder die Bewertung schlechter ist) oder `lt` (nicht bestanden, wenn der Wert kleiner ist).
- `threshold` ist eine Zahl oder, bei Bewertungsmetriken, der Buchstabe einer Bewertung.
- `scope` ist `overall` (Standard) oder `new`.

## Metriken

| Metrik | Gesamt | Neuer Code |
|---|---|---|
| `reliabilityRating`, `securityRating`, `maintainabilityRating` | ja | ja |
| `issues`, `blockerIssues`, `criticalIssues`, `majorIssues` | ja | ja |
| `bugs`, `vulnerabilities`, `securityHotspots`, `codeSmells` | ja | ja |
| `technicalDebtMinutes`, `debtRatio` | ja | ja |
| `coverage`, `lineCoverage`, `branchCoverage` | ja | ja |
| `duplicatedLinesDensity` | ja | ja |
| `testFailures` (fehlgeschlagen + Fehler), `testSuccessDensity` | ja | nein |
| `failedFiles`: Dateien, die ein Plugin nicht analysieren konnte und die in jedem anderen Messwert fehlen | ja | nein |
| `uncheckedDependencies`: Paketversionen, die keine Quelle für Sicherheitshinweise prüfen konnte (keine Daten, wenn die Prüfung ausgeschaltet ist) | ja | nein |

Eine widersprüchliche Bedingung (ein Buchstabe für eine Zahlenmetrik, eine Testmetrik für neuen Code) beendet die Analyse mit Exit-Code 2.
