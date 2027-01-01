---
title: Sicherheitsmodell
description: Was Qualis beim Analysieren eines Repositorys ausführt und liest, und wie du Code analysierst, dem du nicht vertraust.
source: ff328e2a5ffec498
---
Qualis liest ein Repository, um es zu messen. Das Lesen darf dem Repository keine Kontrolle über den Rechner geben, denn meist kannst du ihm nicht ohne Weiteres vertrauen: ein Pull Request aus einem Fork, ein zur Bewertung heruntergeladenes Projekt, eine Abhängigkeit, die du prüfst. Diese Seite sagt, was Qualis standardmäßig tut und was du mit `--trust` erlaubst.

## Code des analysierten Projekts läuft nur, wenn du ihm vertraust

Fünf Dinge in einem Repository sind Code, den Qualis ausführen könnte:

| Was | Beispiel in `qualis.config.json` | Ohne Vertrauen | Mit Vertrauen |
|---|---|---|---|
| Die Befehle in [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) | `"tests": { "run": "npm test" }` | Werden nicht ausgeführt. Eine Warnung in `diagnostics` des Berichts führt sie auf. | Laufen in der System-Shell, im Stammverzeichnis des Projekts. |
| Per Pfad oder Befehl angegebene Plugins | `{ "module": "./tools/plugin.js" }`, `{ "command": "python3", "args": ["tools/plugin.py"] }` | Die Analyse bricht mit einem Fehler ab, der das Plugin nennt (Exit-Code 2). | Werden geladen oder gestartet. |
| Im Projekt installierte Plugin-Pakete | `node_modules/@qualis/plugin-typescript` im Repository oder ein Plugin, das nur in den Abhängigkeiten des Projekts steht | Werden ignoriert: Paketnamen werden nur aus der Installation von Qualis aufgelöst. Ein Paket, das es nur im Projekt gibt, bricht die Analyse mit einem Fehler ab. | `node_modules` des Projekts wird zuerst durchsucht, wie es Node.js täte. |
| Eine ausführbare Linter-Konfiguration | `eslint.config.js`, `oxlint.config.ts` | Wird nicht gelesen: Die Qualis-Regeln, die sich mit ihr überschneiden, laufen nicht, und eine Warnung sagt das (siehe [Der Linter des Projekts entscheidet](configuration.html#the-projects-linter-decides)). | Der im Projekt installierte Linter berechnet ihre Regeln. |
| Der Build eines .NET-Projekts für die Roslyn-Regeln | `Directory.Build.props`/`.targets`, Targets und Eigenschaftsfunktionen der `.csproj`, Feeds aus `nuget.config` und die Build-Dateien ihrer Pakete, Quellgeneratoren | Das Roslyn-Regelpaket startet nicht: Es würde `dotnet restore` ausführen und die Projekte mit MSBuild laden, das all dies ausführt. Stattdessen laufen die syntaktischen C#-Regeln, und eine Warnung sagt das. | `dotnet restore` und MSBuild laden die Projekte, und die Roslyn-Regeln laufen. |

Die mitgelieferten Plugins und jedes neben der CLI installierte Plugin brauchen zum Laden kein Vertrauen. Ein mitgeliefertes Plugin, das das Projekt bauen müsste (Roslyn), baut es aber nur, wenn das Projekt vertrauenswürdig ist. Ein Plugin erfährt beim Erstellen, ob das Projekt vertrauenswürdig ist (`PluginFactoryContext.trustProject` in `@qualis/plugin-api`), und darf andernfalls den Code des Projekts nicht ausführen.

RuboCop und Brakeman, die von den Paketen für Ruby ausgeführt werden, lesen den Code des Projekts nur und brauchen kein Vertrauen: Sie laufen außerhalb des Projekts, ohne dessen `.rubocop.yml` und `config/brakeman.yml`, die zu ladenden Code nennen können.

Einem Projekt vertraust du auf eine von drei Arten:

- `qualis analyze --trust` (auch `qualis rules --trust`);
- die Umgebungsvariable `QUALIS_TRUST=1`, zum Beispiel in einer Pipeline, die nur deine eigenen Branches baut;
- in einem Terminal fragt Qualis, bevor es etwas ausführt, das die Konfiguration nennt, das Projekt baut oder eine ausführbare Linter-Konfiguration liest. Es führt alles genau auf, in Anführungszeichen und mit Steuerzeichen als Escape-Sequenzen (`\x1b`), damit der Text keinen Teil von sich verbergen kann. In einer Pipeline (`CI` gesetzt) oder wenn die Eingabe kein Terminal ist, kann niemand antworten, also ist das Projekt nicht vertrauenswürdig. Dasselbe gilt, wenn die Eingabe vor der Antwort endet (Ctrl+D): Das Projekt ist nicht vertrauenswürdig, und nichts wird gespeichert.

Die im Terminal gegebene Antwort wird für diesen Ordner unter seinem tatsächlichen Pfad in deiner eigenen `qualis.config.json` gespeichert: `~/.config/qualis/` (`$XDG_CONFIG_HOME/qualis/`, wenn dort ein absoluter Pfad steht, `%APPDATA%\qualis\` unter Windows), die nur du lesen kannst. Sie gilt, solange das, was ausgeführt würde, gleich bleibt: Ändert sich ein `tests.run`-Befehl, ein Plugin oder sein Code, ein Build oder der Inhalt einer ausführbaren Linter-Konfiguration, fragt Qualis erneut. `qualis trust list` zeigt die gespeicherten Antworten, `qualis trust revoke [dir]` vergisst eine. `--trust` und `QUALIS_TRUST=1` gelten für einen Lauf und speichern nichts.

Der Code eines Plugins ist sein Ordner, oder sein Paket, wenn darüber eine `package.json` liegt, dazu die Dateien und Ordner des Projekts, die sein Code mit einem relativen Pfad nennt (`"../shared/x.js"`), und die Pakete, die es importiert, mit deren Paketen. Auch die projekteigene Kopie eines mitgelieferten Plugins zählt, weil ein vertrauenswürdiges Projekt sie zuerst lädt. Lege ein Plugin in einen eigenen Ordner: Im Stammverzeichnis des Projekts zählt jede Datei, also führt jede Änderung zu einer neuen Frage. Lässt sich der Code nicht vollständig lesen, fragt Qualis jedes Mal und sagt, dass die Antwort nicht gespeichert wird: bei einem Befehl, der keine Datei nennt (`python3 -m plugin`), bei einem Link oder Import, der den analysierten Ordner verlässt, oder bei mehr als 10.000 Dateien oder 128 MB.

Zwei Dinge verfolgt die gespeicherte Antwort nicht. Prüfe sie, wenn du ein Repository aktualisierst, dem du vertraut hast:

- **Die Skripte hinter einem `tests.run`-Befehl** und die Dateien, die eine ausführbare Linter-Konfiguration importiert: Bei `npm test` zählt der Text des Befehls, nicht das Skript `test` in `package.json` und auch nicht die Tests, die es ausführt.
- **Code, den ein Plugin über einen berechneten Namen findet**, außerhalb seines Ordners: ein zur Laufzeit zusammengesetzter Pfad, ein Paket, das in keinem `import` oder `require` steht.

Vertrauen wird nie aus dem analysierten Repository gelesen: Ein Schlüssel `trust` in der `qualis.config.json` eines Projekts macht die Konfiguration ungültig, und die Analyse bricht ab.

Befehle, die du selbst mit `--run-tests <command>` übergibst, laufen immer: Sie kommen von dir, nicht aus dem Repository. `--no-run-tests` überspringt trotzdem jeden Befehl.

## Du erfährst es jedes Mal

Qualis schützt dich nie stillschweigend: Jedes Mal, wenn es etwas aus dem Repository ablehnt, sagt es das.

- Jeder der obigen Fälle und jeder unten beschriebene übersprungene Link ist eine **Sicherheitswarnung** in `diagnostics` des Berichts (`"source": "security"`, mit der Datei, falls es eine gibt).
- Die CLI gibt diese Warnungen nach der Analyse auf stderr aus, auch mit `--quiet`, und die Zusammenfassung zählt sie. In GitHub Actions ist jede zusätzlich eine `::warning`-Anmerkung, sichtbar am Lauf und am Pull Request.
- Ein abgelehntes Plugin bricht die Analyse mit einem Fehler ab, der es nennt (Exit-Code 2), in GitHub Actions auch als `::error`-Anmerkung.
- Eine im Projekt gefundene Kopie eines mitgelieferten Plugins (zum Beispiel ein ins Repository committetes `node_modules/@qualis/plugin-typescript`) wird nicht geladen und gemeldet: Eine Plugin-Kopie in einem Repository kann beliebigen Code ausführen, prüfe also, woher sie kommt.
- Qualis UI zeigt die Sicherheitswarnungen oben in der Übersicht des Projekts.

## Die git-Konfiguration des Repositorys führt nichts aus

Qualis führt `git` aus, um die Dateien aufzulisten, den neuen Code zu finden und die Revision zu beschreiben. Die `.git/config` eines Ordners gehört zu dem, was du analysierst, nicht zu deinem Rechner: Ein heruntergeladenes Archiv oder ein gemeinsam genutztes Arbeitsverzeichnis kann `core.fsmonitor`, Filtertreiber (`filter.<name>.clean`, `process`), Diff-Treiber (`textconv`, `diff.external`), Hooks oder den Transport eines partiellen Klons setzen, die git ausführen würde. Jeder git-Aufruf von Qualis, in der Analyse und in der Web-UI, setzt sie außer Kraft, liest ein Submodul nur anhand seines Commits, lädt nichts herunter und hält keinen Projektordner, der wie ein git-Ordner aufgebaut ist, für ein Repository; also läuft nichts davon. Lässt sich ein Treiber nicht abschalten (sein Name enthält `=`), wird git für diesen Ordner nicht verwendet. Außerdem wird `git` nur in `PATH` gesucht, nie im analysierten Ordner (unter Windows würde sonst eine ins Projekt committete `git.exe` laufen).

## Dateien außerhalb des Projekts werden nie gelesen oder geschrieben

Die Analyse liest nur reguläre Dateien im analysierten Ordner. Einem symbolischen Link folgt sie nur, wenn auch sein Ziel im Ordner liegt; ein Link, der hinausführt (zu `~/.ssh/id_rsa`, zu `/proc/self/environ` mit den Geheimnissen der Pipeline), wird mit einer Sicherheitswarnung übersprungen, damit sein Inhalt nicht in den Bericht gelangt, auch nicht mit `--include-sources`. Für Abdeckungs-, Test- und Linter-Berichte, die zur Konfiguration passen, gilt dieselbe Regel, und auch die in diesen Berichten genannten Dateipfade müssen im Projekt liegen.

Beim Schreiben gilt für ein nicht vertrauenswürdiges Projekt dieselbe Regel. Der Ausgabeordner seiner Konfiguration (`output.dir`), ein als Link committeter Ordner `.qualis` oder `.qualis/history` und `dependencies.cacheDir` müssen ins Projekt führen:

- Ein Ausgabeordner, der hinausführt, bricht die Analyse ab, bevor etwas geschrieben wird (Exit-Code 2): Wähle den Ordner selbst mit `--output <dir>` oder übergib `--trust`;
- ein Cache-Ordner, der hinausführt, wird mit einer Sicherheitswarnung durch den Standardordner ersetzt.

## Was die Prüfung der Abhängigkeiten sendet

Die [Prüfung der Abhängigkeiten](dependencies.html) sendet Namen und Versionen der Pakete an OSV.dev, die GitHub Advisory Database und NVD. Pakete aus einer privaten Registry werden nie gesendet: solche, deren `resolved`-URL in der Lockfile nicht die öffentliche npm-Registry ist, und solche, deren Scope (oder ganzen Ordner) `.npmrc` oder `.yarnrc.yml` auf eine andere Registry lenkt. Ein Hinweis führt sie auf. Setze `dependencies.privatePackages` auf `"check"`, um sie trotzdem zu senden, trage weitere Namen in `dependencies.exclude` ein oder schalte die Prüfung mit `--no-dependencies` aus.

- Das GitHub-Token (`GITHUB_TOKEN`, `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) wird nur an die GitHub-API gesendet: Einem Paginierungslink auf einen anderen Host wird nicht gefolgt. Ein Token, das GitHub ablehnt, wird für diesen Lauf mit einer Warnung verworfen, und die anonyme API wird verwendet.
- Der Text der Sicherheitshinweise wird als reiner Text angezeigt (Escape-Sequenzen des Terminals werden entfernt), und nur `https://`-Links bleiben erhalten.

## Pull Requests in der CI analysieren

- Führe die Analyse in einem Job ohne Geheimnisse und mit einem Token nur für Lesezugriff aus, auf GitHub mit `on: pull_request`. Checke den Code des Pull Requests nie in einem `pull_request_target`-Workflow oder in einem Job mit Geheimnissen aus: Build und Tests des Pull Requests führen seinen Code aus, egal was Qualis tut.
- Führe deine Tests in einem eigenen Schritt aus, mit den Befehlen deines Workflows, und gib Qualis die Berichte (`--tests`, `--coverage`). Verlass dich nicht auf `tests.run` aus der Konfiguration des Pull Requests: Ein Fork kann sie ändern. Setze bei Pull Requests aus Forks weder `--trust` noch `QUALIS_TRUST`.
- Installiere die CLI aus der Pipeline (in einer festgelegten Version) statt aus der Lockfile des Pull Requests, wenn dieser aus einem Fork kommen kann: `npm ci` mit der Lockfile eines Forks führt bereits Code aus, den der Fork gewählt hat.
- `--include-sources` kopiert die analysierten Dateien in den Bericht. Veröffentliche solche Berichte nur dort, wo der Quellcode gelesen werden darf.

## Die Web-UI

Qualis UI hat keine Anmeldung: Sie zeigt die Projekte ihrer Ordner samt Code jedem, der sie erreichen kann. Sie schreibt nichts. Deshalb:

- Sie lauscht standardmäßig auf `127.0.0.1` (`qualis-ui start`, `pnpm ui`). Eine andere Adresse (`--host 0.0.0.0`, `QUALIS_HOST`) gibt allen im Netzwerk denselben Zugriff.
- Sie beantwortet nur Anfragen an `localhost`, eine Loopback- oder IP-Adresse oder einen in `QUALIS_ALLOWED_HOSTS` genannten Namen. Das verhindert DNS-Rebinding, bei dem eine Webseite ihren eigenen Namen auf deinen Rechner umlenkt, um die UI zu lesen.
- Anfragen, die nicht nur lesen, müssen vom eigenen Origin der UI kommen, sodass eine andere Webseite sie nicht senden kann (Cross-Site-Request-Forgery).
- Sie führt nur ihre eigenen Skripte aus (eine Content-Security-Policy mit einer Nonce je Anfrage). Die Dokumente der [Compliance-Nachweise](compliance-evidence.html) stammen aus dem Projekt; deshalb werden sie in einem Rahmen gezeigt, der kein Skript ausführt und nichts lädt.
- Ihre Seiten lassen sich nicht in den Frame einer anderen Website einbetten.
- `pnpm ui` in einem Checkout baut die UI neu, wenn ihre Quellen neuer sind als der Build, damit kein alter Build ohne diese Schutzmaßnahmen ausgeliefert wird.

Hinter einem Reverse Proxy oder unter einem eigenen Hostnamen (das Docker-Image auf einem Server) setzt du `QUALIS_ALLOWED_HOSTS` auf diesen Namen und schützt die UI mit der Authentifizierung des Proxys, wenn nicht nur du sie erreichen kannst.

## Grenzen

Die Sicherheitsregeln sind syntaktisch: Sie finden gefährliche Aufrufe und Muster, ohne Daten von ihrem Eintritt ins Programm bis zu ihrer Verwendung zu verfolgen. Eine Sicherheitsbewertung A bedeutet, dass keines dieser Muster gefunden wurde, nicht dass der Code sicher ist. Verwende zusätzlich ein spezielles SAST-Werkzeug, wenn Sicherheit wichtig ist.

## Eine Schwachstelle melden

Siehe [SECURITY.md](https://github.com/CERTIFIE/qualis/blob/main/SECURITY.md).
