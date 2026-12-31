---
title: Contribuire
description: Fai un fork del repository, compilalo dai sorgenti e apri una pull request con una correzione, una regola, un plugin o documentazione.
source: 1c89c29b834b1feb
---
Qualis è libero e open source con licenza Apache 2.0. Segnalazioni di bug, documentazione, regole e plugin sono tutti benvenuti. La guida completa, con le regole di stile e il processo di rilascio, è [CONTRIBUTING.md]({{repo-url}}/blob/main/CONTRIBUTING.md).

## Modi per aiutare

- **Segnala un bug o proponi una funzionalità** nelle [issue]({{repo-url}}/issues). Anche un falso positivo o una segnalazione mancata è un bug: indica l'id della regola e un piccolo frammento di codice.
- **Migliora la documentazione**: le pagine sono in `docs/content/`, in Markdown.
- **Correggi un bug o aggiungi una regola** a un plugin incluso.
- **Scrivi un plugin**, qui o in un tuo repository: vedi [Scrivere un plugin](plugins.html).

## Compilare dai sorgenti

Servono Node.js 20.19 o successivo, pnpm 10 (`corepack enable` installa la versione richiesta dal repository) e git. .NET SDK 10 è facoltativo, per il pacchetto di regole Roslyn.

```bash
git clone {{repo-url}}.git qualis
cd qualis
pnpm install
pnpm build
pnpm test
```

Per usare la tua copia come comando `qualis` in qualunque cartella:

```bash
npm install --global ./packages/cli
```

npm collega il comando alla copia: dopo `git pull` e `pnpm build` esegue il codice nuovo senza reinstallare. Senza l'installazione globale, esegui `pnpm qualis analyze ~/projects/my-app` dalla radice della copia. `pnpm ui` avvia [Qualis UI](ui-install.html#from-the-source-code) dalla copia.

## Aprire una pull request

**Passo 1.** Fai un fork del repository su GitHub e clona il tuo fork.

**Passo 2.** Crea un ramo da `main`: `git switch -c fix-my-bug`.

**Passo 3.** Fai la modifica, con test e documentazione. L'esempio non conforme di ogni regola deve far scattare la regola e quello conforme no: i test eseguono gli esempi mostrati in questa documentazione.

**Passo 4.** Esegui `pnpm typecheck`, `pnpm check` e `pnpm test:coverage`.

**Passo 5.** Fai il push del ramo sul tuo fork e apri una pull request verso `main` di [{{repo-url}}]({{repo-url}}). Spiega che cosa cambia e perché. La pipeline esegue gli stessi controlli e il quality gate di Qualis sul suo stesso codice, senza le regole che richiedono `--trust`; un maintainer la esamina e la unisce.

Aprendo una pull request accetti che il tuo contributo sia rilasciato con licenza Apache 2.0.

## Fork

Puoi fare un fork di Qualis e dargli il nome che vuoi. Un fork ridistribuito deve mantenere LICENSE e NOTICE, con il riconoscimento a Qualis e il link al progetto. Se il tuo fork corregge qualcosa, una pull request qui aiuta tutti.
