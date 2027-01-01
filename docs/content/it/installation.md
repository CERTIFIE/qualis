---
title: Installare la CLI
description: Installa il comando qualis da npm, globalmente o come dipendenza di sviluppo di un progetto.
source: 8a214903d49db179
---
## Requisiti

- **Node.js 20.19** o successivo.
- **git**, per saltare i file ignorati e per rilevare il codice nuovo.
- **.NET SDK 10**, facoltativo: abilita il [pacchetto di regole Roslyn](rules/roslyn.html), gli analizzatori Microsoft per C#. Senza, il C# viene comunque analizzato (.NET non serve).

## Installarla sul tuo computer

Installa il comando `qualis` da npm:

```bash
npm install --global {{npm-scope}}/qualis{{npm-tag}}
qualis --version
```

Il pacchetto è `{{npm-scope}}/qualis`, il comando è `qualis`. Non servono né `.npmrc` né token: i pacchetti sono pubblici su [npmjs](https://www.npmjs.com/package/{{npm-scope}}/qualis). Per aggiornarlo, esegui di nuovo lo stesso comando; per rimuoverlo: `npm uninstall --global {{npm-scope}}/qualis`.

## Oppure aggiungerla a un progetto

Per dare a ogni sviluppatore e alla CI la stessa versione, aggiungi Qualis come dipendenza di sviluppo (le release ufficiali hanno il tag `latest`, le versioni beta il tag `beta`):

```bash tab=npm
npm install --save-dev {{npm-scope}}/qualis{{npm-tag}}
npx qualis analyze
```

```bash tab=pnpm
pnpm add --save-dev {{npm-scope}}/qualis{{npm-tag}}
pnpm qualis analyze
```

## Senza un registry: download della release

Quando il computer non può raggiungere npmjs, scarica l'archivio della release da [GitHub]({{release-url}}). Contiene il comando `qualis` con tutte le sue dipendenze. Questa documentazione descrive Qualis {{version}}:

{{downloads}}

Estrailo e installalo globalmente:

```bash
tar -xzf qualis-{{version}}.tar.gz
npm install --global ./qualis-{{version}}
qualis --version
```

Su Windows, estrai il file `.zip` ed esegui lo stesso `npm install --global` sulla cartella estratta.

## Da GitHub Packages

Gli stessi pacchetti sono anche su [GitHub Packages]({{repo-url}}/packages) come `{{npm-scope}}/qualis`, `{{npm-scope}}/qualis-core`, … GitHub Packages chiede un token anche per i pacchetti pubblici: crea un personal access token (classic) con lo scope `read:packages`, poi indica a npm dove si trovano i pacchetti `{{npm-scope}}`, nel file `.npmrc` del progetto (o in `~/.npmrc`):

```ini title=".npmrc"
{{npm-scope}}:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

La riga dello scope fa prendere a npm ogni pacchetto `{{npm-scope}}` da GitHub Packages; i comandi di installazione qui sopra restano gli stessi. In GitHub Actions basta il `GITHUB_TOKEN` del workflow, con `permissions: packages: read`.

## Verificare l'installazione

```bash
qualis --version
qualis rules
```

`qualis rules` elenca le regole dei plugin configurati e dice se ciascuna è attiva. Quando mancano le regole Roslyn, esegui `qualis analyze --verbose` in un progetto C#: il log dice perché il pacchetto di regole è stato saltato.

Prossimo passo: [Analizzare un repository](usage.html). Per eseguire Qualis da una copia del suo codice sorgente, vedi [Contribuire](contributing.html#build-from-source).

## Pacchetti

La CLI dipende da tutti i pacchetti qui sotto, quindi installandola si installano anche loro. Nel codice sorgente si chiamano `@qualis/*`; su npmjs e GitHub Packages sono pubblicati sotto lo scope `{{npm-scope}}` e le loro dipendenze reciproche sono alias npm, così il codice importa comunque `@qualis/*`.

| Pacchetto | Pubblicato come | Scopo |
|---|---|---|
| [`qualis`]({{tree-url}}/packages/cli) | `{{npm-scope}}/qualis` (anche `qualis` su npmjs) | Interfaccia a riga di comando; dipende dai plugin inclusi. |
| [`@qualis/core`]({{tree-url}}/packages/core) | `{{npm-scope}}/qualis-core` | Motore di analisi, utilizzabile come libreria (`Analyzer.analyze()`, `ReportWriter.write()`). |
| [`@qualis/schema`]({{tree-url}}/packages/schema) | `{{npm-scope}}/qualis-schema` | JSON Schema e tipi TypeScript del report, della configurazione e del protocollo dei plugin. |
| [`@qualis/plugin-api`]({{tree-url}}/packages/plugin-api) | `{{npm-scope}}/qualis-plugin-api` | Contratto e funzioni di supporto per [scrivere plugin](plugins.html). |
| [`@qualis/plugin-typescript`]({{tree-url}}/plugins/typescript) | `{{npm-scope}}/qualis-plugin-typescript` | Plugin per TypeScript e JavaScript. |
| [`@qualis/plugin-csharp`]({{tree-url}}/plugins/csharp) | `{{npm-scope}}/qualis-plugin-csharp` | Plugin per C# (tree-sitter, .NET non serve). |
| [`@qualis/plugin-ruby`]({{tree-url}}/plugins/ruby) | `{{npm-scope}}/qualis-plugin-ruby` | Plugin per Ruby, ERB e Ruby on Rails (tree-sitter, Ruby non serve). |
| [`@qualis/plugin-eslint`]({{tree-url}}/plugins/eslint) | `{{npm-scope}}/qualis-plugin-eslint` | Pacchetto di regole: regole consigliate di ESLint e typescript-eslint. |
| [`@qualis/plugin-roslyn`]({{tree-url}}/plugins/roslyn) | `{{npm-scope}}/qualis-plugin-roslyn` | Pacchetto di regole: regole di analisi del codice Microsoft .NET (CA), eseguite da un programma di supporto .NET. |
| [`@qualis/plugin-rubocop`]({{tree-url}}/plugins/rubocop) | `{{npm-scope}}/qualis-plugin-rubocop` | Pacchetto di regole: i controlli di RuboCop, eseguiti dal RuboCop installato. |
| [`@qualis/plugin-brakeman`]({{tree-url}}/plugins/brakeman) | `{{npm-scope}}/qualis-plugin-brakeman` | Pacchetto di regole: i controlli di sicurezza di Brakeman per Ruby on Rails, eseguiti dal Brakeman installato. Non attivo in modo predefinito. |
| [`@qualis/ui`]({{tree-url}}/packages/ui) | `{{npm-scope}}/qualis-ui`, `{{ui-image}}` | [Qualis UI](ui-install.html) con il comando `qualis-ui`, e come immagine container. Non è una dipendenza della CLI: va installata a parte. |
