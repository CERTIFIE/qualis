---
title: Geheimnisse und personenbezogene Daten
description: Findet Schlüssel, Passwörter und Daten echter Personen in den Dateien, die git nicht ignoriert.
source: d48a5d0a1cef441f
---
`qualis analyze` sucht im Repository nach Geheimnissen (API-Schlüssel, private Schlüssel, Passwörter, Zertifikate) und personenbezogenen Daten (Steuernummern, Bankkonten, Namen, Adressen, E-Mails). Beides gehört nicht in die Versionsverwaltung: Wer eine Kopie des Repositorys hat, hat auch sie, und die git-Historie bewahrt sie auf, wenn die Datei längst weg ist.

## Welche Dateien gelesen werden

Jede Datei, die git nicht ignoriert, unabhängig von ihrer Sprache: die Dateien, die git verfolgt, auch wenn `.gitignore` sie nennt, und die neuen, die der nächste `git add` aufnehmen würde. Auch Dateien in `build`, `dist` und den anderen von der Codeanalyse ausgenommenen Ordnern werden gelesen, wenn sie im Repository sind.

Die `exclude`-Muster der [Konfiguration](configuration.html#files) werden beachtet. Dateien über 2 MB werden nicht gelesen, und eine Warnung listet sie auf. Außerhalb eines git-Arbeitsverzeichnisses wird nichts gesucht, und die Diagnosen des Berichts sagen das.

## Was gefunden wird

Acht Regeln, standardmäßig aktiviert:

| Regel | Was sie findet | Typ |
| --- | --- | --- |
| [`sensitive-data:private-key`](rules/sensitive-data/private-key.html) | Private Schlüssel in PEM, OpenSSH, PGP und PuTTY | Schwachstelle, Blocker |
| [`sensitive-data:api-token`](rules/sensitive-data/api-token.html) | Schlüssel und Tokens bekannter Dienste | Schwachstelle, kritisch |
| [`sensitive-data:written-credential`](rules/sensitive-data/written-credential.html) | Passwörter in Konfigurationsdateien, Verbindungszeichenfolgen und Adressen | Schwachstelle, kritisch |
| [`sensitive-data:secret-file`](rules/sensitive-data/secret-file.html) | `.env`, Schlüsselspeicher, Terraform-Zustände und ähnliche Dateien | Security Hotspot, kritisch |
| [`sensitive-data:certificate`](rules/sensitive-data/certificate.html) | X.509-Zertifikate | Security Hotspot, gering |
| [`sensitive-data:personal-identifier`](rules/sensitive-data/personal-identifier.html) | Steuernummern, IBANs, Zahlungskarten, mit ihren Prüfziffern | Security Hotspot, kritisch |
| [`sensitive-data:personal-record`](rules/sensitive-data/personal-record.html) | Namen und Postanschriften in Datensätzen, Tabellen und SQL | Security Hotspot, hoch |
| [`sensitive-data:contact-data`](rules/sensitive-data/contact-data.html) | E-Mails und Telefonnummern von Personen | Security Hotspot, gering |

Eine Schwachstelle ist hier kritisch oder schlimmer und lässt daher das Standard-[Quality Gate](quality-gate.html) scheitern. Ein Hotspot ist zu prüfen, weil nur ein Mensch echte von erfundenen Daten unterscheiden kann: Er lässt das Gate scheitern, wenn er in neuem Code liegt. Personenbezogene Daten ergeben eine Meldung pro Datei, mit der Anzahl der Werte.

## Die Werte bleiben aus dem Bericht heraus

Eine Meldung sagt, was gefunden wurde und wo, nie den Wert. Mit `--include-sources` werden die gefundenen Werte in den Quellen des Berichts durch `*` ersetzt. Die Prüfung läuft auf deinem Computer und sendet nichts.

## Wenn ein Geheimnis gefunden wird

1. **Widerrufe es** bei dem Dienst, der es ausgestellt hat, und erstelle ein neues. Es aus der Datei zu entfernen genügt nicht: Es bleibt in der git-Historie.
2. Bewahre das neue außerhalb des Repositorys auf: in einer Umgebungsvariablen, den Geheimnissen der Pipeline, einem Geheimnisspeicher.
3. Füge die Datei zu `.gitignore` hinzu und beende ihre Verfolgung mit `git rm --cached <file>`.
4. Wenn das Repository geteilt wurde, erwäge, seine Historie umzuschreiben. Für personenbezogene Daten ist das oft der einzige Weg, sie zu löschen.

## Einen Fund akzeptieren

Die Regeln nehmen dieselben [Einstellungen](configuration.html#rules) wie die anderen. Testcode wird auf Schlüssel und Tokens geprüft, aber nicht auf Passwörter und personenbezogene Daten, sofern `scope` es nicht verlangt:

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:contact-data": "off",
    "sensitive-data:personal-record": { "scope": "all" },
    "sensitive-data:private-key": { "exclude": ["test/certs/**"] }
  }
}
```

Ein Kommentar `qualis-ignore-next-line` [unterdrückt eine Meldung](configuration.html#suppressing-an-issue) in Dateien, die Kommentare haben.

## Grenzen

- Die git-Historie wird nicht gelesen: nur die Dateien, wie sie jetzt sind.
- Ein Name in Freitext wird nicht erkannt, nur in einem Feld, einer Spalte oder einem Element, das sagt, was er ist.
- Ein Passwort ohne aussagekräftigen Namen oder aus einem einzigen Wort kann übersehen werden.
- In einer [Solution](several-projects.html) stehen Dateien, die zu keinem Projekt gehören (eine `.env` im Stammordner), in keinem Bericht: Der Befehl gibt für jeden Fund eine Sicherheitswarnung aus, die das Quality Gate nicht ändert.
