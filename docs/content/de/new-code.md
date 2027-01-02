---
title: Neuer Code
description: Wie Qualis entscheidet, welche Zeilen neu sind, und was es daran misst.
source: 75193f25309c753a
---
Neuer Code ist jede Zeile, die seit der Referenz **hinzugefügt oder geändert** wurde, auch nicht committete Änderungen im Arbeitsverzeichnis. Dateien, die git noch nicht verfolgt, sind vollständig neu. Gelöschte Zeilen sind kein neuer Code.

## Die Referenz wählen

| `newCode.reference` | Verhalten |
|---|---|
| `"auto"` (Standard) | Bei einem Pull Request der Zielbranch aus den Variablen der CI (`GITHUB_BASE_REF`, `SYSTEM_PULLREQUEST_TARGETBRANCH`, `CI_MERGE_REQUEST_TARGET_BRANCH_NAME`). Sonst der Standardbranch: `origin/HEAD`, dann `origin/main`, `origin/master`, `main`, `master`. Hat `origin/HEAD` keinen gemeinsamen Commit mit `HEAD`, etwa nach dem Umschreiben der Historie, gilt der erste der anderen, der einen hat. Auf dem Standardbranch selbst gibt es keinen neuen Code. |
| `"origin/main"`, ein Tag oder ein Commit | Mit dieser Referenz vergleichen. Existiert sie nicht, schlägt die Analyse mit Exit-Code 2 fehl. |
| `null` | Erkennung von neuem Code ausschalten. |

Qualis vergleicht mit der **Merge-Base** von `HEAD` und der Referenz (`git merge-base`). Commits, die nach dem Anlegen des Branches zum Zielbranch hinzugekommen sind, zählen daher nicht als neu.

## Checkouts in der CI

Neuer Code braucht den Referenzbranch und genug Historie, um die Merge-Base zu finden. Viele CI-Checkouts sind **flach** (shallow; `actions/checkout` holt standardmäßig einen Commit) und haben beides nicht. Dann kann Qualis nicht erkennen, welche Zeilen neu sind: Es sagt das in einer Warnung (`New code cannot be determined: …`), hält den Grund in `analysis.newCodeStatus` des Berichts fest, und die Bedingungen des Quality Gates für neuen Code haben keine Daten (siehe [Keine Daten](quality-gate.html#no-data)). Erkannte Fälle:

- der von der CI-Variable genannte Zielbranch ist nicht im Klon;
- `HEAD` und die Referenz haben im Klon keinen gemeinsamen Commit (Historie durch `--depth` abgeschnitten);
- ein flacher Klon eines einzelnen Branches außer `main` oder `master`, bei dem `origin/HEAD` auf den geklonten Branch selbst zeigt;
- das Projekt liegt nicht in einem git-Arbeitsverzeichnis.

Hole die vollständige Historie (`fetch-depth: 0` mit `actions/checkout`, `fetchDepth: 0` bei Azure DevOps, `git fetch --unshallow`) oder setze `newCode.reference` ausdrücklich. Führe die Analyse mit `--strict` aus, damit ein fehlerhafter Checkout das Gate scheitern lässt, statt es ungeprüft zu bestehen.

## Was gemessen wird

| Messwert | Bedeutung |
|---|---|
| Zeilen, Codezeilen | Hinzugefügte oder geänderte Zeilen und diejenigen davon, die Code enthalten. |
| Befunde | Befunde, deren erste Zeile neu ist (`isNew: true` im Bericht). |
| Bewertungen, Schuld | Berechnet aus den neuen Befunden und den neuen Codezeilen. |
| Abdeckung | Abdeckung der neuen Zeilen, die der Abdeckungsbericht kennt. |
| Duplikate | Neue Zeilen, die zu einem duplizierten Block gehören. |

## Stabile Befunde

Jeder Befund hat einen Fingerabdruck aus der Regel, der Datei, dem Text der betroffenen Zeile und ihrem Rang unter gleichen Zeilen. Ein Befund behält dieselbe ID, wenn darüber andere Zeilen eingefügt werden. So können Anzeigen Befunde von einer Analyse zur nächsten verfolgen.
