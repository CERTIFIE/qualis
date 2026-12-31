---
title: Bewertungen und technische Schuld
description: Wie aus Befunden Bewertungen von A bis E für Sicherheit, Zuverlässigkeit und Wartbarkeit werden und wie die technische Schuld geschätzt wird.
source: e54965b5cd846124
---
Jeder Befund hat einen **Typ** und einen **Schweregrad**. Der Typ bestimmt, welches Qualitätsmerkmal betroffen ist; die Namen der Merkmale folgen dem Produktqualitätsmodell ISO/IEC 25010.

| Typ | Merkmal | Wirkung |
|---|---|---|
| Schwachstelle | Sicherheit | Senkt die Sicherheitsbewertung. |
| Sicherheits-Hotspot | Sicherheit | Muss von Hand geprüft werden; wird gezählt, senkt die Bewertung aber **nicht**. |
| Bug | Zuverlässigkeit | Senkt die Zuverlässigkeitsbewertung. |
| Code smell | Wartbarkeit | Erhöht die technische Schuld. |

Die Schweregrade sind `blocker`, `critical`, `major`, `minor` und `info`. Jede Regel hat einen Standard-Schweregrad, den die [Konfiguration](configuration.html#rules) ändern kann.

## Bewertungen für Sicherheit und Zuverlässigkeit

Maßgeblich für die Bewertung ist der schlimmste Befund:

| Bewertung | Schlimmste Schwachstelle (Sicherheit) oder schlimmster Bug (Zuverlässigkeit) |
|---|---|
| A | keine oder nur `info` |
| B | mindestens ein `minor` |
| C | mindestens ein `major` |
| D | mindestens ein `critical` |
| E | mindestens ein `blocker` |

## Technische Schuld

Jede Regel schätzt die Zeit, die das Beheben eines Befunds braucht (`effortMinutes`, auf jeder Regelseite angegeben; manche Regeln skalieren sie, etwa danach, wie weit eine Funktion das Komplexitätslimit überschreitet). Die **technische Schuld** ist die Summe der geschätzten Behebungszeiten der Wartbarkeitsbefunde. Qualität als Behebungskosten auszudrücken ist die Idee hinter der SQALE-Methode (Letouzey).

## Wartbarkeitsbewertung

Die **Schuldenquote** vergleicht die Schuld mit den geschätzten Kosten, den Code zu schreiben:

```text
debt ratio = technical debt ÷ (lines of code × development cost per line) × 100
```

| Bewertung | Schuldenquote (Standardschwellen) |
|---|---|
| A | ≤ 5 % |
| B | ≤ 10 % |
| C | ≤ 20 % |
| D | ≤ 50 % |
| E | über 50 % |

> [!WARNING]
> Die Entwicklungskosten je Zeile (30 Minuten) und die Schwellen sind Konventionen, keine durch eine Norm festgelegten Werte. Ändere sie mit `ratings.developmentCostMinutesPerLine` und `ratings.maintainabilityThresholds`, wenn dein Team anders schätzt; halte sie über die Zeit stabil, damit die Bewertungen vergleichbar bleiben.

## Für neuen Code

Dieselben Bewertungen werden für die Befunde im [neuen Code](new-code.html) berechnet, mit den neuen Codezeilen als Umfang, sodass sich eine einzelne Änderung für sich beurteilen lässt.
