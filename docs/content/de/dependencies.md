---
title: Verwundbare Abhängigkeiten
description: Die Paketversionen der Lockfiles mit OSV.dev, der GitHub Advisory Database und NIST NVD abgleichen.
source: ff7d0f92ee872f18
---
`qualis analyze` liest die Paketversionen, die das Projekt festschreibt, und prüft jede gegen drei öffentliche Datenbanken für Sicherheitshinweise. Jede gefundene Schwachstelle ist ein Befund vom Typ **Schwachstelle** auf der Zeile der Lockfile (oder Projektdatei), die die Version angibt. Sie zählt also in der Sicherheitsbewertung, im Quality Gate, im Bericht, in SARIF und in der Web-UI. Der Tab **Abhängigkeiten** der UI zeigt sie mit den betroffenen und den korrigierten Versionen.

## Was gelesen wird

| Ökosystem | Manifeste (das genaueste zuerst) |
| --- | --- |
| npm | `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml` (v5 bis v9), `yarn.lock` (Classic und Berry) |
| NuGet | `packages.lock.json`; `obj/project.assets.json` nach `dotnet restore` (transitive Pakete eingeschlossen); sonst die `PackageReference`-Versionen aus `*.csproj`/`*.fsproj`/`*.vbproj` mit `Directory.Packages.props`; `packages.config` |
| RubyGems | `Gemfile.lock` (oder `gems.locked`) |

Ein Projekt, das zu einem npm-, pnpm- oder yarn-Workspace gehört, hat meist keine eigene Lockfile: Qualis sucht sie dann in den übergeordneten Ordnern bis zum Stamm des Workspace (ein Ordner mit `workspaces` in seiner `package.json` oder einer `pnpm-workspace.yaml`), nie oberhalb des git-Arbeitsverzeichnisses, und liest daraus nur die Pakete, die dieses Projekt verwendet: seine eigenen Abhängigkeiten, die der Workspace-Pakete, von denen es abhängt, und transitiv deren Abhängigkeiten. Die Befunde stehen dann in der `package.json` des Projekts, auf der Zeile der direkten Abhängigkeit, die das Paket mitbringt.

Links, Workspace-Mitglieder, `file:`- und git-Abhängigkeiten sind keine veröffentlichten Pakete und werden übersprungen. Sonst wird nichts stillschweigend übersprungen: Eine `package.json` ohne Lockfile, eine `Gemfile` ohne `Gemfile.lock`, ein NuGet-Versionsbereich (`[3.0,4.0)`) oder ein nicht lesbares Manifest ergibt eine Warnung in den Diagnosen.

## Die Quellen

| Quelle | Verwendet für |
| --- | --- |
| [OSV.dev](https://osv.dev/) | Findet die Schwachstellen jeder Paketversion (vereint GitHub, npm, NuGet und andere Datenbanken; meldet auch schädliche Pakete). |
| [GitHub Advisory Database](https://github.com/advisories) | Findet die geprüften GitHub-Sicherheitshinweise zu jeder Paketversion, mit Schweregrad, CVSS und erster korrigierter Version. |
| [NIST NVD](https://nvd.nist.gov/) | Bestätigt jede von den anderen beiden gefundene CVE und liefert ihren CVSS-Wert und ihre CWEs. NVD indiziert Produkte nach CPE, nicht nach Paketnamen; eine Abfrage nach Paket ergäbe falsche Treffer. |

Dieselbe Schwachstelle mit mehreren IDs (CVE, GHSA, OSV) wird zu einem Eintrag zusammengeführt, der alle IDs und die meldenden Quellen nennt. Als Schweregrad gilt der höchste, den die Quellen angeben; als korrigierte Version die höchste erste korrigierte Version, die eine Quelle nennt.

Schweregrad des Befunds: critical → critical, high → major, medium → minor, low → info, unbekannt → major, schädliches Paket → blocker. Ein für die Regel `dependencies:vulnerable-dependency` in `rules` gesetzter Schweregrad gilt für alle; `"off"` behält die Liste im Bericht, ohne Befunde.

## Wenn eine Quelle nicht erreichbar ist

Der Bericht sagt immer, was geprüft wurde. Jede Quelle hat einen Status in `dependencies.sources` des Berichts (`ok`, `partial`, `failed`, `disabled`), und alles außer `ok` ist eine **Warnung** in den Diagnosen, die auch die CLI neben der Zusammenfassung ausgibt und die im Tab Abhängigkeiten erscheint. Ist eine Quelle ausgefallen, werden zwischengespeicherte Antworten verwendet, falls es welche gibt, mit einer Warnung, die ihr Datum nennt.

## Cache, Offline-Betrieb und CI

Antworten bleiben 24 Stunden im Cache-Ordner des Benutzers (`$XDG_CACHE_HOME/qualis/advisories`, `~/.cache/qualis/advisories`, `%LOCALAPPDATA%\qualis\advisories`). Bewahre diesen Ordner in der CI zwischen den Läufen auf (zum Beispiel mit `actions/cache`), um Anfragen zu sparen.

- `--offline` (oder `"offline": true`) verwendet nur den Cache: Pakete, die nicht darin sind, werden als nicht geprüft gemeldet.
- `--no-dependencies` (oder `"enabled": false`) überspringt die Prüfung.
- Hinter einem Proxy verwendet Node.js `HTTPS_PROXY` nur mit `NODE_USE_ENV_PROXY=1` (Node.js 22.21 oder neuer).

Optionale Zugangsdaten, aus der Umgebung gelesen:

| Variable | Wirkung |
| --- | --- |
| `GITHUB_TOKEN` (oder `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) | GitHub-Limit von 5.000 statt 60 Anfragen pro Stunde. Jedes Token genügt, ein Scope ist nicht nötig. |
| `NVD_API_KEY` | NVD-Limit von 50 statt 5 Anfragen in 30 Sekunden ([Schlüssel anfordern](https://nvd.nist.gov/developers/request-an-api-key)). Ohne ihn dauert es bei einem Projekt mit vielen CVEs beim ersten Mal eine Weile. |

## Testdaten, Beispiele und Dokumentation

Lockfiles in Ordnern für Tests, Fixtures, Beispiele, Muster und Dokumentation (`**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/fixtures/**`, `**/__fixtures__/**`, `**/testdata/**`, `**/example(s)/**`, `**/sample(s)/**`, `**/docs/**`) beschreiben, was ein Test oder Beispiel installiert, nicht was das Projekt ausliefert: Sie werden nicht geprüft, und ein Hinweis führt sie auf. Setze `dependencies.skipPaths` auf andere Globs oder auf `[]`, um jede Lockfile zu prüfen.

Eine `package.json` mit Abhängigkeiten wird gemeldet, wenn keine Lockfile sie festschreibt: weder ihre eigene noch eine übergeordnete, die ihren Ordner als Workspace-Mitglied nennt.

## Wenn nichts geprüft werden konnte

Paketversionen, die keine Quelle prüfen konnte, werden in `measures.overall.uncheckedDependencies` gezählt. Die Sicherheitsbewertung umfasst dann nur den Code und die geprüften Pakete, und die Zusammenfassung sagt das. Eine Gesamtbedingung `securityRating` oder `vulnerabilities` des Quality Gates, die bestehen würde, hat unvollständige Daten und folgt `onNoData`: standardmäßig eine Warnung, mit `--strict` und in der CI ein Scheitern. Siehe [Quality Gate](quality-gate.html#no-data).

## Datenschutz

Die Namen und Versionen der Pakete gehen an OSV.dev und GitHub, die CVE-IDs an NVD; Quellcode wird nicht gesendet.

Pakete aus einer privaten Registry werden nie gesendet: solche, deren `resolved`-URL in der Lockfile nicht die öffentliche npm-Registry ist (`registry.npmjs.org`, `registry.yarnpkg.com`), und solche, die `.npmrc` (`@acme:registry=…`, `registry=…`) oder `.yarnrc.yml` (`npmScopes`, `npmRegistryServer`) auf eine andere Registry lenkt. Das gilt auch für Gems aus einer anderen Quelle als `rubygems.org`. Ein Hinweis nennt sie; sie werden nicht geprüft. Setze `privatePackages` auf `"check"`, um sie trotzdem zu senden. Weitere private Namen trägst du in `exclude` ein.

Das GitHub-Token wird nur an `api.github.com` gesendet. Ein Token, das GitHub ablehnt (HTTP 401), wird für diesen Lauf mit einer Warnung verworfen, und die anonyme API wird verwendet.

## Konfiguration

```json title="qualis.config.json"
{
  "dependencies": {
    "sources": ["osv", "github", "nvd"],
    "cacheHours": 24,
    "timeoutSeconds": 120,
    "exclude": ["@acme/*"],
    "ignore": [
      { "id": "CVE-2021-23337", "package": "lodash", "reason": "template() is never called", "until": "2027-03-31" }
    ]
  }
}
```

Eine akzeptierte Schwachstelle (`ignore`) bleibt im Bericht, als akzeptiert markiert und ohne Befund; nach `until` wird sie wieder gemeldet, mit einer Warnung. Auf einen `ignore`-Eintrag, der nichts trifft, wird hingewiesen, damit du ihn entfernen kannst.
