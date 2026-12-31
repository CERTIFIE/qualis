---
title: Installare Qualis UI
description: Esegui Qualis UI da npm, dalla sua immagine container o da una copia del repository, e le impostazioni che legge.
source: 1a6f1aa980b71ece
---
Qualis UI è un'applicazione web che mostra i risultati del comando `qualis`. È facoltativa: la CLI funziona anche senza. Una volta avviata, [collega i tuoi repository](web-ui.html).

## Con npm

Serve **Node.js 20.19** o successivo. Installa il comando `qualis-ui` e avvialo in un repository analizzato con `qualis analyze`:

```bash
npm install --global {{npm-scope}}/qualis-ui{{npm-tag}}
cd ~/projects/my-app
qualis-ui start
```

Risponde su http://127.0.0.1:3000, o sulla prima porta libera successiva, con i progetti della cartella: la cartella stessa se contiene `.qualis/`, i progetti al suo interno, e una [soluzione](web-ui.html#solutions) per una cartella analizzata come tale (`.qualis/solution.json` più recente del suo report). Legge le cartelle `.qualis` a ogni visita e non scrive nulla. Si ferma con Ctrl+C. Con la CLI installata, `qualis ui` esegue lo stesso comando.

Installata in un progetto (`npm install --save-dev {{npm-scope}}/qualis-ui`, poi `npx qualis-ui start` da qualsiasi cartella del progetto), mostra quel progetto; installata globalmente (`npm install --global`, oppure `npx {{npm-scope}}/qualis-ui start` senza installarla), la cartella corrente.

| Opzione | Significato |
|---|---|
| `[dir...]` | Cartelle di cui si mostrano i progetti (predefinita: il progetto in cui è installata, altrimenti la cartella corrente). |
| `-p, --port <n>` | Porta (predefinita: 3000, o la prima libera successiva). |
| `--host <address>` | Indirizzo su cui ascoltare (predefinito `127.0.0.1`: solo questo computer). `0.0.0.0` la rende raggiungibile da altri computer, che vedono così questi progetti e il loro codice. |
| `--browse-root <dir>` | Mostra anche ogni progetto sotto questa cartella. |
| `--open` | Apre il browser. |

Per aggiornarla, esegui di nuovo lo stesso `npm install`.

## Con Docker

Ogni release pubblica Qualis UI come immagine container, `{{ui-image}}` (tag `latest` per le release ufficiali, `beta` per le versioni beta, o la versione esatta `{{version}}`). Monta la cartella che contiene i tuoi repository sotto `/workspace`: viene mostrato ogni progetto analizzato al suo interno.

```bash
docker run -d --name qualis-ui -p 127.0.0.1:3000:3000 \
  -v ~/projects:/workspace:ro \
  {{ui-image}}:latest
```

Apri http://localhost:3000. Basta l'accesso in sola lettura a `/workspace`: la UI non scrive nulla. Il container gira con un utente diverso da root e risponde ai controlli di stato su `/api/health`.

La UI non ha un login: chi la raggiunge vede il codice e i report delle cartelle montate. `-p 127.0.0.1:3000:3000` la pubblica solo su questo computer. Dentro il container ascolta su ogni interfaccia, come serve a Docker; pubblicala in rete (`-p 3000:3000`) solo su una rete di cui ti fidi, e aggiungi a `QUALIS_ALLOWED_HOSTS` i nomi host che le persone digitano.

Per aggiornarla, scarica la nuova immagine e riavvia il container: la UI non conserva alcuno stato proprio.

```bash
docker pull {{ui-image}}:latest
docker rm -f qualis-ui
# then the same docker run as above
```

## Dal codice sorgente

Da una [copia del repository](contributing.html#build-from-source):

```bash
pnpm install
pnpm ui
```

Risponde su http://127.0.0.1:3000 (solo questo computer; `QUALIS_HOST=0.0.0.0` la rende disponibile in rete) con i progetti della copia stessa, o delle cartelle indicate (`pnpm ui ~/projects`). `pnpm ui:dev` avvia invece il server di sviluppo di Next.js.

Per costruire tu l'immagine, dalla radice del repository (l'immagine copia le pagine della documentazione, quindi generale prima):

```bash
pnpm docs:build
docker build -f packages/ui/Dockerfile -t qualis-ui .
```

## Impostazioni

| Variabile | Predefinito | Significato |
|---|---|---|
| `QUALIS_FOLDERS` | le cartelle di `qualis-ui start` e di `pnpm ui` | Cartelle di cui si mostrano i progetti, separate come in `PATH`. |
| `QUALIS_BROWSE_ROOT` | nessuna (`--browse-root` con `qualis-ui start`), `/workspace` in Docker | Una cartella di cui si mostrano tutti i progetti; i link simbolici non possono uscirne. |
| `QUALIS_SCAN_INTERVAL_MS` | `2000` | Tempo minimo tra due letture delle cartelle dei progetti. |
| `QUALIS_DOCS_DIR` | `/app/docs` in Docker, `docs/site/data` del repository con `pnpm ui` | Le pagine della documentazione mostrate in **Docs**. |
| `PORT` | `3000` | Porta HTTP (`--port` con `qualis-ui start`). |
| `QUALIS_HOST` | `127.0.0.1` con `pnpm ui` | Indirizzo su cui ascolta `pnpm ui` (`--host` con `qualis-ui start`). |
| `QUALIS_ALLOWED_HOSTS` | nessuno | Nomi host a cui la UI risponde oltre a `localhost` e agli indirizzi IP, separati da virgole (`*`: qualsiasi). Impostala quando la UI si raggiunge con un nome proprio, per esempio dietro un reverse proxy. Vedi [Modello di sicurezza](security.html#the-web-ui). |

Prossimo passo: [Usare Qualis UI](web-ui.html).
