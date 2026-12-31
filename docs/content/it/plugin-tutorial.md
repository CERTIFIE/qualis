---
title: Tutorial: plugin in TypeScript
description: Scrivere, testare, controllare e pubblicare un plugin di linguaggio di Qualis in TypeScript, da una cartella vuota, con il codice completo di un plugin funzionante.
source: cee43cbb412e8051
---
Questo tutorial scrive un plugin di linguaggio per i file `.properties` di Java, con due regole: una chiave definita due volte e un valore che finisce con degli spazi. Alla fine hai un plugin funzionante, i suoi test e un pacchetto da pubblicare. Ogni file mostrato in questa pagina è il codice che i test di Qualis eseguono, quindi funziona così com'è scritto.

Servono Node.js 22.18 o successivo, che esegue direttamente i sorgenti TypeScript come fa questo tutorial, e npm. Il pacchetto pubblicato nel passo 6 è JavaScript e funziona con Node.js 20.19, come Qualis. La [Guida ai plugin di linguaggio](language-plugins.html) è il contratto completo; questa pagina mostra le parti che servono a un primo plugin.

## 1. Creare il pacchetto

```bash
mkdir qualis-plugin-properties && cd qualis-plugin-properties
npm init -y
npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api
npm install --save-dev vitest
```

L'API si installa con il nome che ha nei sorgenti, `@qualis/plugin-api`, così gli import qui sotto funzionano senza modifiche. È una dipendenza, non una dipendenza di sviluppo: il plugin la usa quando viene eseguito. Fornisce i tipi del contratto e alcune funzioni di supporto: `definePlugin`, `LineIndex` (posizioni di riga e colonna), `Suppressions` (i commenti `qualis-ignore-*`).

{{include:examples/properties-plugin/package.json}}

Modifica il `package.json` scritto da `npm init` fino a renderlo come questo: `"type": "module"`, `exports` invece di `main`. `exports` punta al sorgente TypeScript, che Node.js esegue così com'è. Per pubblicare, vedi il [passo 6](#6-publish-it).

## 2. Descrivere il plugin e le sue regole

Un plugin è il suo **manifest** (id, nome, versione, linguaggi che possiede e regole) più le funzioni che l'host chiama. Il manifest è l'oggetto passato a `definePlugin`, alla fine del file qui sotto.

Ogni regola dichiara che cosa riporta e perché. Tre campi contano più degli altri:

- `references`: almeno una fonte ufficiale del problema. Qui, la documentazione di `java.util.Properties.load`, che dice come viene letto il file. Lo schema rifiuta una regola che non ne ha ([Le regole hanno bisogno di fonti](plugins.html#rules-need-sources)).
- `rationale`: il problema con parole tue, non copiato dalla fonte.
- `noncompliantExample` e `compliantExample`: un frammento che fa scattare la regola e uno che non la fa scattare. Li eseguono i test del passo 4 e `qualis plugin check`.

Gli id delle regole iniziano con l'id del plugin (`properties:duplicate-key`); il tipo (`bug`, `vulnerability`, `security-hotspot`, `code-smell`) decide quale valutazione viene abbassata da una segnalazione ([Valutazioni](ratings.html)).

## 3. Analizzare un file

L'host chiama `analyzeFile` una volta per file, con il file, il suo contenuto e le regole attive. Restituisce un'**analisi del file**:

- `issues`: una per problema, con id della regola, messaggio e intervallo. Le posizioni sono righe e colonne che partono da 1, con le colonne contate in unità di codice UTF-16; la colonna finale è esclusa ([Posizioni](language-plugins.html#positions)). Riporta solo le regole elencate nella richiesta.
- `measures`: righe, righe di codice, righe di commento, funzioni, classi, istruzioni e le due complessità, come definite in [Metriche](metrics.html). Una riga di commento conta solo se contiene una lettera o una cifra, quindi `# ----` non conta. Un file `.properties` non ha funzioni, quindi la maggior parte vale 0 ([Linguaggi senza codice](language-plugins.html#languages-without-code)).
- `codeLines`: le righe con codice, perché Qualis possa misurare il [codice nuovo](new-code.html) riga per riga.
- `executableLines`: `[]`, perché nel file non viene eseguito nulla; senza questo campo, un progetto con report di copertura conterebbe le sue righe come non coperte.

I commenti di soppressione non costano nulla: `Suppressions.parse` legge le direttive `qualis-ignore-line`, `qualis-ignore-next-line` e `qualis-ignore-file` dei commenti che gli passi (ciascuno con le sue righe e il suo testo, `#` compreso), e `isSuppressed` dice se una segnalazione è soppressa.

Il plugin è un solo file. Per dividerlo, importa gli altri file con la loro estensione `.ts` (`import { RULES } from "./rules.ts"`): Node.js li esegue così come sono, e il `tsconfig.json` del passo 6 riscrive gli import in `.js`.

{{include:examples/properties-plugin/src/index.ts}}

## 4. Testarlo

Testa ogni regola sui suoi esempi e sui casi facili da sbagliare: posizioni, righe continuate, soppressioni. `analyzeProperties` è una semplice funzione, quindi i test la chiamano direttamente.

{{include:examples/properties-plugin/test/plugin.test.ts}}

```bash
npx vitest run
```

## 5. Provarlo su un progetto

Nel progetto da analizzare, indica il plugin con il suo percorso in `qualis.config.json`. Un percorso inizia con `./` o `../` (dalla radice del progetto) o è assoluto; un nome senza questi prefissi è il nome di un pacchetto:

```json title="qualis.config.json"
{
  "plugins": [{ "module": "../qualis-plugin-properties/src/index.ts" }]
}
```

```bash
qualis rules            # the two rules of the plugin are listed
qualis analyze --trust  # a plugin named by path is code of the project: Qualis asks before it runs it
```

Poi fai controllare a Qualis il plugin rispetto al contratto: esegue gli esempi di ogni regola e controlla ogni risultato. `plugin check` accetta un percorso o il nome di un pacchetto ed esegue il plugin senza chiedere, perché sei tu a indicare il tuo codice.

```bash
qualis plugin check ../qualis-plugin-properties/src/index.ts
```

## 6. Pubblicarlo

Un pacchetto npm distribuisce JavaScript: compila i sorgenti con `tsc` e fai puntare `exports` al risultato.

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "outDir": "dist",
    "declaration": true,
    "strict": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

In `package.json` imposta `"exports": "./dist/index.js"`, aggiungi `"files": ["dist"]` e uno script `"build": "tsc"`, poi esegui `npm publish`. Gli utenti installano il pacchetto e lo indicano in `plugins` con il suo nome ([Aggiungere plugin](add-plugins.html)); un plugin installato accanto alla CLI non richiede attendibilità.

Poi: gli stessi passi per un plugin scritto in un altro linguaggio, in [Tutorial: plugin in qualsiasi linguaggio](process-plugin-tutorial.html).
