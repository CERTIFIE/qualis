---
title: Compliance-Nachweise
description: Ein Dokument für Kunden und Prüfer, durch einen Fingerabdruck an die Daten der Analyse gebunden, mit den Berührungspunkten zu NIS2 und anderen Regelwerken.
source: a9cce867990684a4
---
`qualis evidence` macht aus der neuesten Analyse ein Dokument, das du Kunden oder Prüfern geben kannst: das Ergebnis, was es zu den Anforderungen von NIS2 und anderen Texten zeigt, die Grenzen der Analyse und den SHA-256-Fingerabdruck der Daten, aus denen es stammt.

```bash
qualis analyze
qualis evidence
```

Der Befehl schreibt einen Ordner in `.qualis/evidence/`, der nach dem Fingerabdruck benannt ist:

| Datei | Inhalt |
|---|---|
| `evidence.pdf`, `evidence.html` | Das Dokument. |
| `report.json` | Die Daten, zu denen der Fingerabdruck gehört. Liefere sie mit dem Dokument aus. |

Das PDF braucht Chrome, Chromium oder Edge auf dem Rechner. `QUALIS_BROWSER=<program>` nennt einen Browser, den Qualis nicht findet; mit `--format html` geht es ohne. Die Optionen stehen unter [Befehlszeile](cli.html#qualis-evidence).

## Nachweise im Zeitverlauf ansehen

Eine spätere Analyse überschreibt nie einen Nachweis: Jeder hat seinen eigenen Ordner. Hat ein Projekt Nachweise, zeigt [Qualis UI](web-ui.html) eine Seite **Nachweise** mit dem neuesten Dokument vorn und den früheren dahinter. Beim Zurückgehen in der Zeit, mit den Schaltflächen, den Pfeiltasten links und rechts oder einem Datum auf der Zeitachse, kommt jedes nach vorn. Von dort kannst du das Dokument öffnen und das PDF und `report.json` herunterladen.

Die Seite Nachweise einer Solution zeigt die Dokumente aller ihrer Projekte auf einer Zeitachse. Nachweise, die mit `--output` an einen anderen Ort geschrieben wurden, findet die UI nicht.

## Was es beweist und was nicht

Das Dokument ist **kein Konformitätszertifikat**, und keine akkreditierte Stelle stellt es aus. Es sammelt Nachweise für eine Beurteilung, die jemand anderes vornimmt. Der Fingerabdruck beweist, dass sich `report.json` seit der Erstellung des Dokuments nicht geändert hat. Er beweist nicht, wer die Analyse ausgeführt hat oder wann.

Analysiere einen Commit ohne lokale Änderungen: Dann nennt das Dokument die Version des Codes, um die es geht. Es weist darauf hin, wenn es das nicht kann.

## Ein Dokument prüfen

```bash
qualis validate report.json --fingerprint <the fingerprint printed on the document>
```

Der Befehl endet mit `2`, wenn es andere Daten sind. [Die Berechnung des Fingerabdrucks](report-format.html#fingerprint) ist öffentlich, also können ihn auch andere Werkzeuge prüfen.

## Die Anforderungen

Jede Anforderung hat einen Status, der sagt, wie weit die Analyse sie abgedeckt hat, nicht, ob das Ergebnis gut ist. Das Ergebnis steht in Zahlen daneben. Das Dokument ist auf Englisch, ebenso die Namen der Status.

| Status | Bedeutung |
|---|---|
| Evidence (Nachweis) | Die Analyse hat den Punkt abgedeckt. |
| Partial evidence (teilweiser Nachweis) | Sie hat einen Teil abgedeckt: Einige Pakete wurden nicht geprüft, oder die Anforderung verlangt auch etwas, das eine Codeanalyse nicht sehen kann. |
| No evidence (kein Nachweis) | Sie hat keine Daten zu dem Punkt. |

| Text | Anforderungen mit einem Berührungspunkt |
|---|---|
| [NIS2, Richtlinie (EU) 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj) | Art. 21 Abs. 2 Buchst. d und e |
| [Durchführungsverordnung (EU) 2024/2690](https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj), für die dort genannten digitalen Anbieter | Anhang, 6.2, 6.5 und 6.10 |
| [Basismaßnahmen der ACN](https://www.acn.gov.it/portale/nis), NIS2 in Italien | PR.PS-06, ID.RA-01, ID.RA-08, ID.AM-02, GV.SC-07 |
| [Cyber Resilience Act, Verordnung (EU) 2024/2847](https://eur-lex.europa.eu/eli/reg/2024/2847/oj) | Anhang I, Teil I Nr. 2 Buchst. a, Teil II Nr. 1 und 3 |
| [DORA, Delegierte Verordnung (EU) 2024/1774](https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj) | Art. 16 Abs. 3 und 8 |
| [ISO/IEC 27001:2022](https://www.iso.org/standard/27001) | A.5.21, A.8.8, A.8.25, A.8.28, A.8.29 |

Die Verweise wurden am 30. Dezember 2026 geprüft. Die übrigen Anforderungen dieser Texte, etwa Umgang mit Vorfällen, Backups, Zugriffskontrolle und Schulung, liegen außerhalb einer Codeanalyse.

## Geschätzte Kosten einer Neuentwicklung

`--estimate` fügt einen eigenen Abschnitt hinzu: was es kosten könnte, die Software mit einem herkömmlichen Team von Grund auf neu zu schreiben. Das ist weder der Marktwert der Software noch ein Compliance-Nachweis. Dieselben Daten und derselbe Satz ergeben immer dieselben Zahlen.

- **COCOMO II.2000**, Post-Architecture-Modell mit jedem Faktor auf dem Nennwert: Personenmonate = 2,94 × (Größe / 1.000)^1,0997, mit 19 Tagen zu 8 Stunden im Monat ([Handbuch zur Modelldefinition](https://student.cs.uwaterloo.ca/~cs430/CII_modelman2000.0.pdf)). Das Modell zählt logische Anweisungen mit ihren Deklarationen. Qualis zählt ausführbare Anweisungen, das sind weniger, und Codezeilen, das sind mehr; das Ergebnis ist daher eine Spanne zwischen beiden. Testcode bleibt außen vor.
- **Die git-Historie**, zum Vergleich: Ein Personentag ist ein Tag, an dem ein Autor mindestens einen Commit gemacht hat. Bei einem flachen Klon (shallow) fehlt der Vergleich.

Der Satz beträgt 500 Dollar pro Tag; `--day-rate 650` ändert ihn. Mehr Zeilen ergeben eine höhere Schätzung, auch wenn der Code schlechter ist, und generierter Code, von einem Werkzeug oder von KI, erhöht sie stark: Ein großer Abstand zur git-Historie kann ein Zeichen dafür sein.

## Deine eigene Vorlage

`--template <file>` verwendet eine andere HTML-Seite, mit deiner Marke. Geh von [der Vorlage von Qualis]({{tree-url}}/packages/cli/templates/evidence.html) aus. Die Syntax ist eine kleine Teilmenge von Mustache, und eine Vorlage führt keinen Code aus:

| Tag | |
|---|---|
| `{{project.name}}` | Schreibt einen Wert. Jeder Wert wird maskiert. |
| `{{#findings.issues}}…{{/findings.issues}}` | Wiederholt den Inhalt für jedes Element einer Liste oder zeigt ihn, wenn der Wert vorhanden ist. |
| `{{^analysis.commit}}…{{/analysis.commit}}` | Zeigt den Inhalt, wenn der Wert fehlt, leer oder null ist. |

Ein unbekannter Name bricht den Befehl mit einem Fehler ab. Behalte den Fingerabdruck und den Satz, dass das Dokument kein Zertifikat ist.
