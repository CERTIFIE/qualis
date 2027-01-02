---
title: Fonti
description: Tutte le fonti autorevoli citate dalle regole, dalle metriche e dai formati, e come vengono scelte.
source: 97b3d0c69d5470e2
---
Una regola esiste in Qualis solo se una documentazione ufficiale descrive il problema che rileva. Questa pagina elenca tutte le fonti: {{source-count}} pagine citate dalle regole, più i riferimenti alla base delle metriche e dei formati di file.

## Come vengono scelte le fonti

- **Prima le autorità.** Cataloghi di debolezze e standard (MITRE CWE, NIST, RFC dell'IETF, ISO/IEC, OMG), linee guida di sicurezza (OWASP) e la documentazione della piattaforma a cui la regola si applica (MDN per JavaScript, Node.js, Microsoft Learn per .NET, il manuale di TypeScript).
- **Affermazioni esatte.** Ogni riferimento punta alla pagina, e quando possibile alla sezione, che sostiene la regola. Ogni link è stato confrontato con la pagina pubblicata; quando una pagina non sosteneva un'affermazione, la regola è stata riformulata o si è usata un'altra fonte.
- **Parole nostre.** Le pagine delle regole riassumono le fonti; non le copiano.
- **Analizzatori integrati.** Le regole dei pacchetti ESLint e Roslyn vengono eseguite senza modifiche; ciascuna rimanda alla pagina ufficiale dei suoi manutentori (eslint.org, typescript-eslint.io, Microsoft Learn), e le regole di sicurezza e affidabilità citano anche la CWE corrispondente quando esiste. I profili predefiniti partono da quelli dei manutentori: le configurazioni consigliate di ESLint e typescript-eslint, e la modalità di analisi Recommended di Microsoft con le regole che il .NET SDK segnala come avvisi in modo predefinito. Il pacchetto ESLint aggiunge altre loro regole su errori e leggibilità, e le due di React sugli hook (react.dev).
- **Le soglie sono dichiarate.** Quando un numero viene da uno standard (10 per la complessità ciclomatica in NIST SP 500-235, 7 parametri e 1000 righe per file in ISO/IEC 5055) la regola lo dice; quando è una convenzione (l'obiettivo di copertura predefinito del quality gate, il costo di sviluppo per riga), lo dice la documentazione.

{{sources}}
