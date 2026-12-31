---
title: Qualis UI installieren
description: Führe Qualis UI über npm, als Container-Image oder aus einem Checkout des Repositorys aus, und welche Einstellungen es liest.
source: 1a6f1aa980b71ece
---
Qualis UI ist eine Webanwendung, die die Ergebnisse des Befehls `qualis` zeigt. Sie ist optional: Die CLI funktioniert auch ohne sie. Sobald sie läuft, [verbinde deine Repositorys](web-ui.html).

## Mit npm

Du brauchst **Node.js 20.19** oder neuer. Installiere den Befehl `qualis-ui` und starte ihn in einem Repository, das du mit `qualis analyze` analysiert hast:

```bash
npm install --global {{npm-scope}}/qualis-ui{{npm-tag}}
cd ~/projects/my-app
qualis-ui start
```

Er liefert unter http://127.0.0.1:3000 oder dem nächsten freien Port die Projekte des Ordners aus: den Ordner selbst, wenn er `.qualis/` enthält, die Projekte darunter und eine [Solution](web-ui.html#solutions) für einen als solche analysierten Ordner (`.qualis/solution.json` neuer als der eigene Bericht). Er liest die Ordner `.qualis` bei jedem Besuch und schreibt nichts. Beenden mit Strg+C. Ist die CLI installiert, führt `qualis ui` denselben Befehl aus.

In einem Projekt installiert (`npm install --save-dev {{npm-scope}}/qualis-ui`, dann `npx qualis-ui start` aus einem beliebigen Ordner des Projekts), zeigt sie dieses Projekt; global installiert (`npm install --global`, oder `npx {{npm-scope}}/qualis-ui start` ohne Installation) den aktuellen Ordner.

| Option | Bedeutung |
|---|---|
| `[dir...]` | Ordner, deren Projekte gezeigt werden (Standard: das Projekt, in dem sie installiert ist, sonst der aktuelle Ordner). |
| `-p, --port <n>` | Port (Standard: 3000 oder der nächste freie). |
| `--host <address>` | Adresse, auf der gelauscht wird (Standard `127.0.0.1`: nur dieser Computer). `0.0.0.0` macht sie von anderen Computern aus erreichbar, die dann diese Projekte und ihren Code sehen. |
| `--browse-root <dir>` | Zeigt auch jedes Projekt unterhalb dieses Ordners. |
| `--open` | Öffnet den Browser. |

Zum Aktualisieren führe dasselbe `npm install` erneut aus.

## Mit Docker

Jedes Release veröffentlicht Qualis UI als Container-Image `{{ui-image}}` (Tag `latest` für offizielle Releases, `beta` für Beta-Builds oder die genaue Version `{{version}}`). Binde den Ordner mit deinen Repositorys unter `/workspace` ein: Jedes analysierte Projekt darunter wird gezeigt.

```bash
docker run -d --name qualis-ui -p 127.0.0.1:3000:3000 \
  -v ~/projects:/workspace:ro \
  {{ui-image}}:latest
```

Öffne http://localhost:3000. Lesezugriff auf `/workspace` genügt: Die UI schreibt nichts. Der Container läuft nicht als root und beantwortet Health-Checks unter `/api/health`.

Die UI hat keine Anmeldung: Wer sie erreicht, sieht den Code und die Berichte der eingebundenen Ordner. `-p 127.0.0.1:3000:3000` veröffentlicht sie nur auf diesem Computer. Im Container lauscht sie auf allen Schnittstellen, wie Docker es braucht; veröffentliche sie nur in einem Netzwerk, dem du vertraust (`-p 3000:3000`), und trage die Hostnamen, die Leute eingeben, in `QUALIS_ALLOWED_HOSTS` ein.

Zum Aktualisieren hole das neue Image und starte den Container neu: Die UI speichert keinen eigenen Zustand.

```bash
docker pull {{ui-image}}:latest
docker rm -f qualis-ui
# then the same docker run as above
```

## Aus dem Quellcode

Aus einem [Checkout des Repositorys](contributing.html#build-from-source):

```bash
pnpm install
pnpm ui
```

Er liefert unter http://127.0.0.1:3000 (nur dieser Computer; `QUALIS_HOST=0.0.0.0` öffnet sie für das Netzwerk) die Projekte des Checkouts selbst oder der angegebenen Ordner aus (`pnpm ui ~/projects`). `pnpm ui:dev` startet stattdessen den Entwicklungsserver von Next.js.

Um das Image selbst zu bauen, im Stammverzeichnis des Repositorys (das Image kopiert die Dokumentationsseiten, baue sie also vorher):

```bash
pnpm docs:build
docker build -f packages/ui/Dockerfile -t qualis-ui .
```

## Einstellungen

| Variable | Standard | Bedeutung |
|---|---|---|
| `QUALIS_FOLDERS` | die Ordner von `qualis-ui start` und `pnpm ui` | Ordner, deren Projekte gezeigt werden, getrennt wie bei `PATH`. |
| `QUALIS_BROWSE_ROOT` | keiner (`--browse-root` mit `qualis-ui start`), `/workspace` in Docker | Ein Ordner, dessen Projekte alle gezeigt werden; symbolische Links können ihn nicht verlassen. |
| `QUALIS_SCAN_INTERVAL_MS` | `2000` | Mindestzeit zwischen zwei Lesevorgängen der Projektordner. |
| `QUALIS_DOCS_DIR` | `/app/docs` in Docker, `docs/site/data` des Repositorys mit `pnpm ui` | Die Dokumentationsseiten, die unter **Doku** gezeigt werden. |
| `PORT` | `3000` | HTTP-Port (`--port` mit `qualis-ui start`). |
| `QUALIS_HOST` | `127.0.0.1` mit `pnpm ui` | Adresse, auf der `pnpm ui` lauscht (`--host` mit `qualis-ui start`). |
| `QUALIS_ALLOWED_HOSTS` | keine | Hostnamen, auf die die UI neben `localhost` und IP-Adressen antwortet, durch Kommas getrennt (`*`: alle). Setze sie, wenn die UI unter einem eigenen Namen erreichbar ist, z. B. hinter einem Reverse Proxy. Siehe [Sicherheitsmodell](security.html#the-web-ui). |

Weiter: [Qualis UI verwenden](web-ui.html).
