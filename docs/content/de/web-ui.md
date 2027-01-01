---
title: Qualis UI verwenden
description: Zeige die mit dem Befehl qualis analysierten Repositorys: ihre Ergebnisse, die Solutions, zu denen sie gehören, und Favoriten.
source: d5c29abf9e7a4385
---
Qualis UI zeigt die Ergebnisse des Befehls `qualis`: Projekte, Quality Gates, Befunde, Code, Regeln und Verlauf. Es liest dasselbe [Berichtsformat](report-format.html), das jedes andere Werkzeug lesen kann. Zur Installation siehe [Qualis UI installieren](ui-install.html).

## Ein Repository verbinden

**Schritt 1.** Analysiere das Repository mit der [CLI](usage.html). Sie schreibt `.qualis/report.json` und bewahrt die früheren Analysen in `.qualis/history/` auf:

```bash
cd ~/projects/my-app
qualis analyze
```

**Schritt 2.** Führe im Ordner des Repositorys `qualis-ui start` aus ([über npm installiert](ui-install.html#with-npm)): Es öffnet sich mit den Projekten dieses Ordners. Mit Docker binde den Ordner mit deinen Repositorys unter `/workspace` ein: Jedes analysierte Projekt darunter wird gezeigt.

**Schritt 3.** Das war's: Die UI liest `.qualis/` bei jedem Besuch, jede neue `qualis analyze` erscheint also von selbst, mit dem Verlauf der früheren. Die UI schreibt nie in den Ordner und auch nirgendwo sonst.

## Woher die Projekte kommen

Qualis UI führt keine Projektliste: Bei jedem Besuch sucht es nach Ordnern namens `.qualis`, bis zu 4 Ebenen unterhalb

- der Ordner, mit denen es gestartet wurde: `qualis-ui start ~/projects/my-app ~/projects/shop` (`pnpm ui <folder>…` aus einem Checkout);
- des Stammordners `QUALIS_BROWSE_ROOT`, wenn er gesetzt ist (`/workspace` in Docker, `--browse-root` mit `qualis-ui start`).

Versteckte Ordner (wie `.git`) sowie `node_modules`, `bin`, `obj`, `dist`, `build`, `target` und `vendor` werden übersprungen. Schlüssel und Name eines Projekts stammen aus seinem neuesten Bericht; zwei Projekte mit demselben Schlüssel bekommen `-2`, `-3`. Ein Projekt, dessen Ordner entfernt wird, verschwindet beim nächsten Besuch.

Eine Analyse, die die UI nicht sehen kann, zum Beispiel aus der CI, wird gezeigt, sobald ihr Ordner `.qualis` in einen Ordner kopiert ist, den die UI liest.

## Designs

Das Zahnrad oben rechts öffnet die Einstellungen. Jedes Design zeigt dieselben Ergebnisse und hat dieselben Funktionen:

| Design | Was es ist |
|---|---|
| **Hero** | Eine Startseite mit den neuesten Projekten, die Seiten des Projekts an der Seite (auf dem Telefon unten), die Projekte in einer Tabelle, zuerst das, was das Quality Gate stoppt, und jeder Befund neben der Liste mit seinem Code und seiner Regel. Hell, dunkel oder wie das System. |
| **Read** | Eine Spalte mit Karten, schlicht, für alle, die die Ergebnisse lesen wollen und sonst nichts. Hell, dunkel oder wie das System. |

Die UI öffnet sich mit Hero, hell oder dunkel wie das System. **Bewegte Linien** schaltet die Linien ab, die auf der Startseite und, unter der Maus, im Band oben aufleuchten; sie bleiben auch still, wenn das System weniger Bewegung verlangt.

Die Auswahl wird in einem Cookie des Browsers gespeichert, `qualis-theme`, damit die Seite schon damit gezeichnet ankommt.

## Sprachen

Qualis UI und diese Dokumentation gibt es auf Englisch, Italienisch, Spanisch, Deutsch, Hindi, Russisch, Japanisch und vereinfachtem Chinesisch. Die Sprache wählst du oben rechts neben den Einstellungen; bis dahin folgt die UI der Sprache des Browsers oder ist auf Englisch, wenn Qualis diese Sprache nicht hat. Die Wahl wird in einem Cookie des Browsers gespeichert, `qualis-language`.

Auch die Namen und Seiten der mitgelieferten Regeln sind übersetzt; die Regeln anderer Plugins erscheinen so, wie ihre Autoren sie geschrieben haben. Der Befehl `qualis`, seine Berichte und die Meldungen der Befunde sind auf Englisch.

## Solutions

Eine Solution fasst zusammengehörige Projekte zusammen, zum Beispiel die Dienste und Apps eines Produkts. Ein Ordner, den `qualis analyze` als Solution analysiert hat (`--as solution`, siehe [Mehrere Projekte in einem Ordner](several-projects.html)), hat eine `.qualis/solution.json`: Die UI zeigt ihn als Solution der darin aufgeführten Projekte, mit ihrem Namen. Wird der Ordner wieder als ein Projekt analysiert, macht ihn seine neuere `report.json` wieder zu einem Projekt.

Karte und Seite einer Solution zeigen kombinierte Metriken aus den neuesten Analysen ihrer Projekte:

| Metrik | Wie sie kombiniert wird |
|---|---|
| Befunde, Codezeilen, technische Schuld | Summen |
| Abdeckung | Gewichtet nach abzudeckenden Zeilen |
| Duplikate | Gewichtet nach Zeilen |
| Schuldenquote | Gewichtet nach Codezeilen |
| Bewertungen | Die schlechteste der Projekte („schlechteste von N Projekten“) |
| Quality Gate | Eine Solution hat kein eigenes: Die Seite zählt die Gates ihrer Projekte („2 von 5 nicht bestanden“) und nennt die nicht bestandenen; die Karte sagt auch, warum, mit der Zahl der Projekte je Grund |
| Verlauf der Befunde | Die Summe der jeweils neuesten Werte aller Projekte an jedem Analysedatum, ab dem Tag, an dem jedes Projekt eine Analyse hat; nicht gezeigt, wenn ein Projekt keine hat |

Mit dem Design Read ist die Karte einer Solution auf der Seite Projekte eine Mappe: Ihr Etikett steht für die ganze Solution, ihre Blätter stehen für die Projekte, die nicht bestandenen zuerst. Wähle ein Blatt, um nur die Messwerte dieses Projekts zu sehen, mit einem Titel, der beide nennt, wie in **Platform / Platform API**; die Blätter behalten ihren Platz, und das Etikett der Mappe führt zurück zur ganzen Solution. Gibt es mehr Projekte als Blätter, öffnet das letzte die Liste aller Projekte mit einer Suche. Die Blätter lassen einen npm-Scope (`@acme/`) weg, den alle Namen gemeinsam haben.

Mit dem Design Read zeigt ein geöffnetes Projekt einer Solution den Pfad **Projekte › Solution › Projekt**.

## Favoriten

Das Lesezeichen an einem Projekt oder einer Solution (auf der Karte und neben dem Titel) markiert es als Favorit, und **Favoriten** auf der Seite Projekte zeigt nur diese. Mit dem Design Read:

- eine als Favorit markierte Solution wird als Ganzes gezeigt, mit ihren darin markierten Favoritenprojekten;
- ein Favoritenprojekt einer Solution, die selbst kein Favorit ist, wird für sich gezeigt, mit einem Link zu der Solution, zu der es gehört.

Mit dem Design Hero führt die Tabelle die Favoritenprojekte und die Projekte der Favoriten-Solutions auf.

Favoriten und die Auswahl Alle / Favoriten werden **im Browser** gespeichert (Local Storage): Die UI hat keine Benutzerkonten, jeder Browser behält also seine eigenen. Wo Local Storage nicht verfügbar ist, bleiben Favoriten bis zum Neuladen der Seite erhalten.

## Analysen im Rückstand zu ihrem Branch

Bei einem Projekt in einem git-Repository vergleicht die UI den Commit, auf dem eine Analyse gemacht wurde (`analysis.vcs` im Bericht), mit demselben Branch im Ordner jetzt. Nur Commits, die den Projektordner berühren, zählen, sodass die Projekte eines Monorepos nicht durch die Änderungen der anderen markiert werden.

- Auf der Karte eines Projekts oder in seiner Tabellenzeile steht in Bernstein **N Commits zurück** (oder **Branch verschoben**, wenn der analysierte Commit nach einem Rebase oder Reset nicht mehr auf dem Branch liegt), und **Aktuell**, wenn der Branch keinen neueren Commit im Ordner hat. Der Tooltip nennt beide Commits.
- Auf der Karte einer Solution steht **N von M im Rückstand**, mit den Projekten im Tooltip.
- In der Kopfzeile des Projekts sagt ein schmaler Streifen unter den Details, wie weit die gezeigte Analyse zurückliegt und wann der neueste Commit gemacht wurde, und kopiert den Befehl `qualis analyze` für den Ordner.

Nichts gezeigt wird bei Analysen ohne Branch oder Commit (losgelöster HEAD, kein git) oder bei einem Branch, den der Ordner nicht hat. Antworten werden 10 Sekunden lang aufbewahrt.

## Die Codeansicht

Berichte enthalten die Quellen standardmäßig nicht. Die Dateiansicht liest die Datei aus dem Projektordner und vergleicht sie mit dem `sha256` im Bericht:

- **unverändert**: Der Code wird mit Befunden, Abdeckung und duplizierten Zeilen gezeigt;
- **seit der Analyse geändert**: Die aktuelle Datei wird mit einer Warnung gezeigt, weil Zeilen verschoben sein können;
- **nicht verfügbar**: Die Datei ist weg: Befunde und Abdeckung werden nach Zeile aufgelistet.

Ein mit `--include-sources` (`output.includeSources`) analysierter Bericht enthält den Code selbst und braucht keine Quelldatei.

## Wer sie sehen kann

Die UI hat keine Anmeldung: Wer sie erreicht, sieht die Berichte und den Code der gezeigten Projekte. Sie lauscht nur auf diesem Computer, sofern du nichts anderes wählst. Zum Teilen nutze ein Netzwerk, in dem alle diese Projekte lesen dürfen, oder stelle sie hinter einen Reverse Proxy mit Anmeldung, und trage den Namen, den Leute eingeben, in `QUALIS_ALLOWED_HOSTS` ein: Anfragen für unbekannte Hostnamen werden abgelehnt. Siehe [Qualis UI installieren](ui-install.html#settings) für die Einstellungen und [Sicherheitsmodell](security.html#the-web-ui) dafür, was die UI ablehnt.

## Dokumentation

**Doku**, in der Kopfzeile oder an der Seite, öffnet diese Dokumentation in der UI, mit eigener Suche: Auf den Dokumentationsseiten durchsucht die Suche der Kopfzeile die Seiten und die Regeln. Das **?** neben Quality Gate, Bewertungen, Abdeckung, Tests, Duplikaten, technischer Schuld und Metriken öffnet die Seite, die sie erklärt, und das **?** neben dem Namen einer Regel öffnet die Seite der Regel.

Das veröffentlichte Image enthält sie bereits.

