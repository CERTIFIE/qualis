---
title: Segreti e dati personali
description: Trova chiavi, password e dati di persone reali nei file che git non ignora.
source: c99c15606a5283aa
---
`qualis analyze` cerca segreti (chiavi API, chiavi private, password, certificati) e dati personali (codici fiscali, conti bancari, nomi, indirizzi, email) nel repository. Né gli uni né gli altri devono stare nel controllo di versione: chi ha una copia del repository ha anche loro, e la cronologia di git li conserva dopo che il file è sparito.

## Quali file vengono letti

Ogni file che git non ignora, in qualunque linguaggio: i file che git traccia, anche quando `.gitignore` li nomina, e quelli nuovi che il prossimo `git add` prenderebbe. Anche i file in `build`, `dist` e nelle altre cartelle escluse dall'analisi del codice vengono letti, quando sono nel repository.

I modelli `exclude` della [configurazione](configuration.html#files) vengono rispettati. I file più grandi di 2 MB non vengono letti, e un avviso li elenca. Fuori da un albero di lavoro git non si cerca nulla, e la diagnostica del report lo dice.

## Che cosa viene trovato

Dieci regole, attive in modo predefinito:

| Regola | Che cosa trova | Tipo |
| --- | --- | --- |
| [`sensitive-data:private-key`](rules/sensitive-data/private-key.html) | Chiavi private PEM, OpenSSH, PGP e PuTTY | Vulnerabilità, bloccante |
| [`sensitive-data:api-token`](rules/sensitive-data/api-token.html) | Chiavi e token di servizi noti | Vulnerabilità, critica |
| [`sensitive-data:written-credential`](rules/sensitive-data/written-credential.html) | Password in file di configurazione, stringhe di connessione e indirizzi | Vulnerabilità, critica |
| [`sensitive-data:secret-file`](rules/sensitive-data/secret-file.html) | `.env`, archivi di chiavi, stati di Terraform e file simili | Security hotspot, critico |
| [`sensitive-data:certificate`](rules/sensitive-data/certificate.html) | Certificati X.509 | Security hotspot, minore |
| [`sensitive-data:personal-identifier`](rules/sensitive-data/personal-identifier.html) | Codici fiscali, IBAN, carte di pagamento, con i loro caratteri di controllo | Security hotspot, critico |
| [`sensitive-data:personal-record`](rules/sensitive-data/personal-record.html) | Nomi e indirizzi postali in record, tabelle e SQL | Security hotspot, maggiore |
| [`sensitive-data:contact-data`](rules/sensitive-data/contact-data.html) | Email e numeri di telefono di persone | Security hotspot, minore |
| [`sensitive-data:secret-in-history`](rules/sensitive-data/secret-in-history.html) | Segreti nei vecchi commit che i file non contengono più | Security hotspot, critico |
| [`sensitive-data:personal-data-in-history`](rules/sensitive-data/personal-data-in-history.html) | Lo stesso per i dati personali | Security hotspot, maggiore |

Qui una vulnerabilità è critica o peggio, quindi fa fallire il [quality gate](quality-gate.html) predefinito. Un hotspot è da rivedere, perché solo una persona può distinguere i dati reali da quelli inventati: fa fallire il gate quando è sul nuovo codice. I dati personali producono una segnalazione per ogni file, con il numero dei valori.

## La cronologia di git

Togliere un segreto da un file lo lascia nei commit che lo avevano. Due regole leggono le versioni precedenti dei file, fino al commit attuale, e segnalano ciò che i file di oggi non contengono più: ogni segreto una volta sola, e una segnalazione per ogni file che conteneva dati personali. La segnalazione indica il commit e la riga.

Un segreto del passato è un hotspot e non una vulnerabilità, perché solo tu puoi sapere se è stato revocato. È nuovo codice, e fa fallire il gate predefinito, solo quando il suo commit è successivo al [riferimento del nuovo codice](new-code.html). Una volta revocato, accettalo con l'`exclude` della regola:

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:secret-in-history": { "exclude": ["deploy/old.yml"] }
  }
}
```

Le regole sui file decidono che cosa si cerca: una regola disattivata, o che esclude un percorso, non vale nemmeno per la cronologia. I certificati non vi vengono cercati. Un commento `qualis-ignore` vale nella versione del file che lo contiene.

## I valori restano fuori dal report

Una segnalazione dice che cosa è stato trovato e dove, mai il valore. Con `--include-sources`, i valori trovati sono sostituiti da `*` nei sorgenti del report. Il controllo gira sul tuo computer e non invia nulla.

## Quando viene trovato un segreto

1. **Revocalo** presso il servizio che lo ha emesso, e creane uno nuovo. Toglierlo dal file non basta: resta nella cronologia di git.
2. Tieni quello nuovo fuori dal repository: una variabile d'ambiente, i segreti della pipeline, un archivio di segreti.
3. Aggiungi il file a `.gitignore`, e smetti di tracciarlo con `git rm --cached <file>`.
4. Se il repository è stato condiviso, valuta di riscriverne la cronologia. Per i dati personali è spesso l'unico modo di cancellarli.

## Accettare un risultato

Le regole accettano le stesse [impostazioni](configuration.html#rules) delle altre. Nel codice di test si cercano chiavi e token, ma non password e dati personali, a meno che `scope` non lo chieda:

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:contact-data": "off",
    "sensitive-data:personal-record": { "scope": "all" },
    "sensitive-data:private-key": { "exclude": ["test/certs/**"] }
  }
}
```

Un commento `qualis-ignore-next-line` [sopprime una segnalazione](configuration.html#suppressing-an-issue) nei file che hanno commenti.

## Limiti

- Della cronologia di git si leggono solo i commit che precedono quello attuale, non gli altri branch, e al massimo 256 MB di vecchie versioni, a partire dalle più recenti. Un clone superficiale contiene solo una parte della cronologia: in una pipeline, [scaricala tutta](new-code.html#ci-checkouts). Un avviso dice quando qualcosa non è stato letto.
- Un nome nel testo libero non viene riconosciuto, solo in un campo, una colonna o un elemento che dice che cos'è.
- Una password senza un nome che la indichi, o fatta di una sola parola, può sfuggire.
- In una [soluzione](several-projects.html), i file che non appartengono a nessun progetto (un `.env` nella radice) non sono in nessun report: il comando stampa un avviso di sicurezza per ogni risultato, che non cambia il quality gate.
