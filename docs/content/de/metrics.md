---
title: Metriken
description: Was jede Metrik misst, wie sie berechnet wird und wie man sie liest.
source: e5b857232a87f6f9
---
Metriken beschreiben den Code, ohne ihn zu beurteilen; das tun die Regeln und das Quality Gate. Jede der folgenden Metriken wird vom Sprach-Plugin für jede Datei und jede Funktion berechnet und vom Kern zusammengefasst. Plugins von Dritten folgen denselben Definitionen, die Teil des [Plugin-Vertrags](plugins.html) sind.

## Umfang

| Metrik | Definition |
|---|---|
| Zeilen | Physische Zeilen. Ein abschließender Zeilenumbruch beginnt keine neue Zeile. |
| Codezeilen (`ncloc`) | Zeilen mit mindestens einem Token, das kein Kommentar ist. Leerzeilen und reine Kommentarzeilen sind ausgenommen. |
| Kommentarzeilen | Zeilen mit Kommentartext, der mindestens einen Buchstaben oder eine Ziffer enthält. Zierzeilen wie `/*` oder `// -----` zählen nicht. |
| Kommentardichte | Kommentarzeilen ÷ (Codezeilen + Kommentarzeilen) × 100. |
| Funktionen | Funktionsartige Elemente mit Rumpf: Funktionen, Methoden, Konstruktoren, Accessoren, lokale Funktionen und Lambdas. |
| Klassen | Klassen (TypeScript, JavaScript, Ruby) sowie Klassen, Structs und Records (C#). |
| Anweisungen | Ausführbare Anweisungen; Blöcke und leere Anweisungen zählen nicht. |

## Zyklomatische Komplexität

Die zyklomatische Komplexität nach McCabe zählt die linear unabhängigen Pfade durch eine Funktion. Das ist zugleich die Mindestzahl der Testfälle, die alle Pfade abdecken. Für eine Funktion ist sie **1 + die Zahl der Entscheidungspunkte**:

| Sprache | Entscheidungspunkte |
|---|---|
| TypeScript, JavaScript | `if`, `?:`, `for`, `for…in`, `for…of`, `while`, `do`, jedes `case` (nicht `default`), `catch`, `&&`, `\|\|`, `??`, `&&=`, `\|\|=`, `??=` |
| C# | `if`, `?:`, `for`, `foreach`, `while`, `do`, jedes `case`-Label, jeder Zweig eines switch-Ausdrucks außer dem Discard `_`, `catch`, `&&`, `\|\|`, `??`, `??=` |
| Ruby | `if`, `unless`, `elsif`, `?:`, `while`, `until`, `for`, jeder Wert eines `when`, jedes `in`-Muster außer dem, das alles annimmt, `rescue`, `&&`, `\|\|`, `and`, `or`, `&&=`, `\|\|=` |

Die Komplexität einer Datei ist die Summe über ihre Funktionen plus die Entscheidungspunkte außerhalb von Funktionen. NIST SP 500-235 empfiehlt ein Limit von 10 je Funktion; ISO/IEC 5055 beanstandet Funktionen über 20. Qualis ordnet Funktionen in die Stufen des SEI-C4-Referenzleitfadens ein:

| Stufe | Komplexität | Bedeutung |
|---|---|---|
| Niedrig | 1–10 | Einfach, geringes Risiko |
| Mittel | 11–20 | Komplexer, mittleres Risiko |
| Hoch | 21–50 | Komplex, hohes Risiko |
| Sehr hoch | über 50 | Sehr hohes Risiko, schwer zu testen |

Die **Komplexitätsdichte** ist die zyklomatische Komplexität je 1000 Codezeilen; damit lassen sich Projekte unterschiedlicher Größe vergleichen.

## Kognitive Komplexität

Die kognitive Komplexität schätzt, wie schwer eine Funktion zu *verstehen* ist, nicht wie schwer sie zu testen ist. Sie folgt der Definition von G. Ann Campbell:

- **+1 für jede Unterbrechung des linearen Ablaufs**: `if`, `else if`, `else`, `?:`, `switch`, Schleifen, `catch`, `break`/`continue` mit Label (TypeScript), `goto` (C#), jede Folge gleicher logischer Operatoren (`a && b && c` zählt 1, `a && b || c` zählt 2) und jeder rekursive Aufruf.
- **+1 je Verschachtelungsebene** für die Strukturen, die verschachteln (`if`, `?:`, `switch`, Schleifen, `catch`), aber nicht für `else if` und `else`.
- **Die Verschachtelung steigt** innerhalb dieser Strukturen und innerhalb verschachtelter Funktionen und Lambdas; deren Strukturen zählen zur umgebenden Funktion. In Ruby steht `case` für `switch` und `rescue` für `catch`; ein gewöhnlicher Block erhöht die Verschachtelung, ohne eine eigene Funktion zu sein.
- **Kurzschreibweisen sind frei**: `?.` und `??` zählen nicht.

Ein `switch` mit vielen Fällen kostet 1 statt eins je Fall. Deshalb kann er eine hohe zyklomatische, aber eine niedrige kognitive Komplexität haben.

## Verschachtelungstiefe und Parameter

Die **maximale Verschachtelungstiefe** ist die tiefste Verschachtelung von `if`, Schleifen, `switch` und `try` in einer Funktion (eine `else if`-Kette zählt als eine Ebene). **Parameter** ist die Zahl der deklarierten Parameter (ohne den `this`-Parameter von TypeScript). ISO/IEC 5055 verwendet 7 Parameter als Schwelle, die von den Regeln `too-many-parameters` durchgesetzt wird.

## Halstead-Maße

Halsteads „Software Science“ zählt die Tokens eines Programms als **Operatoren** (Schlüsselwörter, Satzzeichen, Operatoren) und **Operanden** (Bezeichner, Literale, `this`, `true`, `null`…). Schließende Klammern zählen einmal zusammen mit ihrer öffnenden Klammer.

| Messwert | Formel |
|---|---|
| Vokabular *n* | n₁ + n₂ (verschiedene Operatoren + verschiedene Operanden) |
| Länge *N* | N₁ + N₂ (alle Operatoren + alle Operanden) |
| Volumen *V* | N × log₂ n |
| Schwierigkeit *D* | (n₁ ÷ 2) × (N₂ ÷ n₂) |
| Aufwand *E* | D × V |
| Zeit *T* | E ÷ 18 Sekunden |
| Erwartete Bugs *B* | E^(2/3) ÷ 3000 |

Das Volumen wächst mit der Informationsmenge im Code; die Schwierigkeit wächst, wenn wenige Operanden von vielen Operatoren wiederverwendet werden. Die Schätzungen für Zeit und Bugs sind grobe, historische Modelle: Vergleiche sie zwischen Funktionen, lies sie nicht als absolute Werte.

## Wartbarkeitsindex

Der Wartbarkeitsindex verbindet Volumen, Komplexität und Umfang zu einem Wert zwischen 0 und 100. Qualis verwendet die für Visual Studio dokumentierte Variante:

```text
MI = max(0, (171 − 5.2 × ln(V) − 0.23 × CC − 16.2 × ln(LOC)) × 100 ÷ 171)
```

Dabei ist *V* das Halstead-Volumen, *CC* die zyklomatische Komplexität und *LOC* die Zahl der Codezeilen der Funktion.

| Stufe | Bereich | Bedeutung |
|---|---|---|
| Hoch | 20–100 | Gut wartbar |
| Mittel | 10–19 | Mäßig wartbar |
| Niedrig | 0–9 | Schlecht wartbar |

Der Wartbarkeitsindex einer Datei im Bericht ist der niedrigste Index ihrer Funktionen: Mit der schwächsten Funktion wird sich herumschlagen, wer den Code pflegt.

## Brennpunkte

Der Bericht nennt die zehn Funktionen mit der höchsten zyklomatischen Komplexität, die zehn mit der höchsten kognitiven Komplexität und die zehn mit dem niedrigsten Wartbarkeitsindex. Sie sind der beste Ausgangspunkt für ein Refactoring.
