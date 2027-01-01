---
title: Duplikate
description: Wie duplizierter Code erkannt und gemessen wird.
source: 888c0500fed9e77c
---
Duplizierter Code ist eine Schwäche der Wartbarkeit (CWE-1041, Use of Redundant Code): Eine Korrektur an einer Kopie wird in den anderen leicht vergessen.

## Erkennung

Qualis findet **Klone vom Typ 1** nach der Klassifikation von Roy und Cordy: identische Codefragmente, unabhängig von Layout und Kommentaren.

1. Jedes Plugin wandelt eine Datei in eine Folge von Tokens um. Kommentare und Leerraum sind keine Tokens; Import-Deklarationen (TypeScript), `using`-Direktiven (C#) und `require`-Zeilen (Ruby) bleiben außen vor, weil ähnliche Importlisten keine Duplikate sind.
2. Der Kern bildet über alle Dateien den Hash jedes Fensters von `minTokens` aufeinanderfolgenden Tokens (rollierender Hash nach Karp-Rabin).
3. Übereinstimmende Fenster werden zu den längsten gemeinsamen Blöcken erweitert und Token für Token überprüft.
4. Ein Block wird gemeldet, wenn er mindestens `minTokens` Tokens hat (Standard 100) und sich an jeder Fundstelle über mindestens `minLines` Zeilen erstreckt (Standard 10). Fundstellen, die sich in derselben Datei überlappen, werden verworfen.

## Messwerte

| Messwert | Definition |
|---|---|
| Duplizierte Blöcke | Zahl der Fundstellen duplizierter Blöcke. |
| Duplizierte Zeilen | Zeilen, die zu mindestens einer Fundstelle gehören. |
| Duplizierte Dateien | Dateien mit mindestens einer duplizierten Zeile. |
| Dichte duplizierter Zeilen | Duplizierte Zeilen ÷ Zeilen × 100. |

Jede Duplikatgruppe im Bericht nennt ihre Fundstellen mit Datei und Zeilenbereich.

Verglichen wird nur Produktivcode: Testcode (`tests.sources`) und `duplication.exclude` bleiben außen vor, und in einer Solution wird jedes Projekt mit sich selbst verglichen, nicht mit den anderen Projekten. Eine Dichte von 0 % bedeutet, dass sich kein Block von mindestens `minTokens` Tokens und `minLines` Zeilen wiederholt; die UI zeigt, welche Schwellen galten und wie viele Dateien die Analyse verglichen hat. Kopien kürzerer Hilfsfunktionen (eine Funktion mit 20 Zeilen hat oft weniger als 100 Tokens) brauchen ein niedrigeres `minTokens`. Ist `duplication.enabled` false, sagt die UI, dass die Erkennung ausgeschaltet ist, statt 0 % anzuzeigen.

## Feineinstellung

Erhöhe `duplication.minTokens`, um nur große Kopien zu melden; trage generierten oder fremden Code in `duplication.exclude` ein, damit er in der Analyse bleibt, aber nicht in die Duplikatwerte eingeht.
