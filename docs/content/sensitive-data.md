---
title: Secrets and personal data
description: Find keys, passwords and data of real people in the files git does not ignore.
---
`qualis analyze` looks for secrets (API keys, private keys, passwords, certificates) and personal data (tax codes, bank accounts, names, addresses, emails) in the repository. Neither belongs in version control: whoever has a copy of the repository has them too, and the git history keeps them after the file is gone.

## Which files are read

Every file git does not ignore, whatever its language: the files git tracks, also when `.gitignore` names them, and the new ones that the next `git add` would take. Files in `build`, `dist` and the other folders left out of the code analysis are read too when they are in the repository.

The `exclude` patterns of the [configuration](configuration.html#files) are respected. Files larger than 2 MB are not read, and a warning lists them. Outside a git work tree nothing is looked for, and the report's diagnostics say so.

## What is found

Eight rules, on by default:

| Rule | What it finds | Type |
| --- | --- | --- |
| [`sensitive-data:private-key`](rules/sensitive-data/private-key.html) | PEM, OpenSSH, PGP and PuTTY private keys | Vulnerability, blocker |
| [`sensitive-data:api-token`](rules/sensitive-data/api-token.html) | Keys and tokens of known services | Vulnerability, critical |
| [`sensitive-data:written-credential`](rules/sensitive-data/written-credential.html) | Passwords in configuration files, connection strings and addresses | Vulnerability, critical |
| [`sensitive-data:secret-file`](rules/sensitive-data/secret-file.html) | `.env`, key stores, Terraform states and similar files | Security hotspot, critical |
| [`sensitive-data:certificate`](rules/sensitive-data/certificate.html) | X.509 certificates | Security hotspot, minor |
| [`sensitive-data:personal-identifier`](rules/sensitive-data/personal-identifier.html) | Tax codes, IBANs, payment cards, with their check digits | Security hotspot, critical |
| [`sensitive-data:personal-record`](rules/sensitive-data/personal-record.html) | Names and postal addresses in records, tables and SQL | Security hotspot, major |
| [`sensitive-data:contact-data`](rules/sensitive-data/contact-data.html) | Emails and telephone numbers of people | Security hotspot, minor |

A vulnerability here is critical or worse, so it fails the default [quality gate](quality-gate.html). A hotspot is to review, because only a person can tell real data from invented data: it fails the gate when it is on new code. Personal data makes one issue for each file, with the number of values.

## The values stay out of the report

An issue says what was found and where, never the value. With `--include-sources`, the values found are replaced by `*` in the sources of the report. The check runs on your computer and sends nothing.

## When a secret is found

1. **Revoke it** with the service that issued it, and create a new one. Removing it from the file is not enough: it stays in the git history.
2. Keep the new one outside the repository: an environment variable, the secrets of the pipeline, a secret store.
3. Add the file to `.gitignore`, and stop tracking it with `git rm --cached <file>`.
4. If the repository was shared, consider rewriting its history. For personal data this is often the only way to erase them.

## Accept a finding

The rules take the same [settings](configuration.html#rules) as the others. Test code is checked for keys and tokens, and not for passwords and personal data, unless `scope` says so:

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:contact-data": "off",
    "sensitive-data:personal-record": { "scope": "all" },
    "sensitive-data:private-key": { "exclude": ["test/certs/**"] }
  }
}
```

A `qualis-ignore-next-line` comment [suppresses an issue](configuration.html#suppressing-an-issue) in the files that have comments.

## Limits

- The git history is not read: only the files as they are now.
- A name in free text is not recognised, only in a field, a column or an element that says what it is.
- A password without a telling name, or made of a single word, can be missed.
- In a [solution](several-projects.html), the files that belong to no project (a `.env` in the root) are in no report: the command prints a security warning for each finding, which does not change the quality gate.
