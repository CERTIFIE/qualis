---
title: Mitwirken
description: Forke das Repository, baue es aus dem Quellcode und öffne einen Pull Request mit einer Korrektur, einer Regel, einem Plugin oder Dokumentation.
source: 1c89c29b834b1feb
---
Qualis ist frei und Open Source unter der Apache License 2.0. Fehlerberichte, Dokumentation, Regeln und Plugins sind willkommen. Die vollständige Anleitung mit den Stilregeln und dem Release-Ablauf ist [CONTRIBUTING.md]({{repo-url}}/blob/main/CONTRIBUTING.md).

## So kannst du helfen

- **Melde einen Bug oder schlage eine Funktion vor**, in den [Issues]({{repo-url}}/issues). Auch ein falscher Treffer oder ein übersehener Befund ist ein Bug: Nenne die Regel-ID und ein kurzes Stück Code.
- **Verbessere die Dokumentation**: Die Seiten liegen in `docs/content/`, in Markdown.
- **Behebe einen Bug oder ergänze eine Regel** in einem mitgelieferten Plugin.
- **Schreibe ein Plugin**, hier oder in deinem eigenen Repository: siehe [Ein Plugin schreiben](plugins.html).

## Aus dem Quellcode bauen

Du brauchst Node.js 20.19 oder neuer, pnpm 10 (`corepack enable` installiert die vom Repository verlangte Version) und git. Das .NET SDK 10 ist optional, für das Roslyn-Regelpaket.

```bash
git clone {{repo-url}}.git qualis
cd qualis
pnpm install
pnpm build
pnpm test
```

So verwendest du deinen Checkout in jedem Ordner als Befehl `qualis`:

```bash
npm install --global ./packages/cli
```

npm verknüpft den Befehl mit dem Checkout: Nach `git pull` und `pnpm build` läuft der neue Code ohne Neuinstallation. Ohne die globale Installation führst du `pnpm qualis analyze ~/projects/my-app` im Stammverzeichnis des Checkouts aus. `pnpm ui` startet [Qualis UI](ui-install.html#from-the-source-code) aus dem Checkout.

## Einen Pull Request öffnen

**Schritt 1.** Forke das Repository auf GitHub und klone deinen Fork.

**Schritt 2.** Erstelle einen Branch von `main`: `git switch -c fix-my-bug`.

**Schritt 3.** Mache die Änderung, mit Tests und Dokumentation. Das nicht konforme Beispiel jeder Regel muss die Regel auslösen, das konforme darf es nicht: Die Tests führen die in dieser Dokumentation gezeigten Beispiele aus.

**Schritt 4.** Führe `pnpm typecheck`, `pnpm check` und `pnpm test:coverage` aus.

**Schritt 5.** Pushe den Branch in deinen Fork und öffne einen Pull Request gegen `main` von [{{repo-url}}]({{repo-url}}). Erkläre, was er ändert und warum. Die Pipeline führt dieselben Prüfungen und das Quality Gate von Qualis auf dem eigenen Code aus, ohne die Regeln, die `--trust` brauchen; ein Maintainer prüft ihn und führt ihn zusammen.

Mit dem Öffnen eines Pull Requests stimmst du zu, dass dein Beitrag unter der Apache License 2.0 lizenziert ist.

## Forks

Du darfst Qualis forken und deinem Fork einen beliebigen Namen geben. Ein weiterverbreiteter Fork muss LICENSE und NOTICE behalten, mit der Nennung von Qualis und dem Link zum Projekt. Wenn dein Fork etwas behebt, hilft ein Pull Request zurück allen.
