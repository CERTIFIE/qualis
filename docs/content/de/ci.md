---
title: CI-Integration
description: Führe die Analyse in einer Pipeline aus, stoppe den Build bei nicht bestandenem Quality Gate und veröffentliche SARIF.
source: 977dcd6f7d995b7a
---
Die CLI endet mit einem Code, auf den eine Pipeline reagieren kann:

| Exit-Code | Bedeutung |
|---|---|
| `0` | Das Quality Gate ist bestanden, oder `--no-fail` wurde angegeben. |
| `1` | Das Quality Gate ist nicht bestanden. |
| `2` | Die Analyse konnte nicht laufen (ungültige Konfiguration, Plugin-Fehler, fehlende Referenz), oder der Ordner enthält mehrere Projekte und weder die Konfiguration noch `--as` sagt, wie er zu analysieren ist. |

Bei einem Monorepo oder einer .NET-Solution mit mehreren Projekten muss die Wahl in `qualis.config.json` eingecheckt sein (`"layout": "project"` oder ein Abschnitt `solution`, wie `qualis init` ihn schreibt), oder die Pipeline braucht `--as project|solution`: Die CI kann die Frage nicht beantworten, die ein Terminal stellt. Siehe [Mehrere Projekte in einem Ordner](several-projects.html).

Neuer Code wird bei Pull Requests automatisch erkannt: Qualis liest den Ziel-Branch aus `GITHUB_BASE_REF` (GitHub Actions), `SYSTEM_PULLREQUEST_TARGETBRANCH` (Azure DevOps) oder `CI_MERGE_REQUEST_TARGET_BRANCH_NAME` (GitLab). Die Pipeline muss genug Historie laden, damit `git merge-base` den gemeinsamen Vorfahren findet: Bei einem flachen Klon warnt Qualis, dass neuer Code nicht bestimmt werden kann (siehe [CI-Checkouts](new-code.html#ci-checkouts)).

Führe die Analyse in der CI mit `--strict` aus: Bedingungen des Quality Gates ohne Daten (kein neuer Code wegen des Checkouts, ein Abdeckungs- oder Testbericht, der fehlt oder keine der analysierten Dateien nennt) lassen das Gate dann scheitern, statt ungeprüft durchzugehen. Siehe [Keine Daten](quality-gate.html#no-data).

## GitHub Actions

```yaml title=".github/workflows/quality.yml"
name: quality
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  qualis:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test -- --coverage
      - run: npx qualis analyze . --strict --format json,sarif --coverage coverage/lcov.info
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: .qualis/report.sarif
```

Der Workflow führt das `qualis` aus den Entwicklungsabhängigkeiten des Projekts aus (siehe [Die CLI installieren](installation.html#or-add-it-to-a-project)): Es kommt von npmjs, `npm ci` braucht also weder Registry-Konfiguration noch Token.

## Azure DevOps

```yaml title="azure-pipelines.yml"
steps:
  - checkout: self
    fetchDepth: 0
  - task: UseDotNet@2
    inputs:
      version: 8.x
  - script: dotnet test --logger trx --collect "XPlat Code Coverage"
    displayName: Tests
  - script: npx qualis analyze . --strict --tests "**/*.trx" --coverage "**/coverage.cobertura.xml"
    displayName: Qualis
```

Alternativ führe die Testbefehle in [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) von `qualis.config.json` auf und starte `qualis analyze --trust` (oder setze `QUALIS_TRUST=1`): Qualis führt sie dann selbst aus, und dieselbe Konfiguration funktioniert auf dem Rechner eines Entwicklers und in der Pipeline. Ohne `--trust` führt eine Pipeline sie nicht aus, weil die Konfiguration aus dem Repository stammt. Vertraue niemals Pull Requests aus Forks: siehe [Pull Requests in der CI analysieren](security.html#analysing-pull-requests-in-ci).

## Den Bericht aufbewahren

Archiviere `.qualis/report.json` als Build-Artefakt: Er enthält alles, was ein Betrachter braucht, und der Vergleich zweier Berichte zeigt, wie sich die Qualität entwickelt. Ergänze `--include-sources`, wenn der Betrachter ohne Zugriff auf das Repository läuft; ein solcher Bericht enthält den Quellcode, veröffentliche ihn also nur dort, wo der Code gelesen werden darf.
