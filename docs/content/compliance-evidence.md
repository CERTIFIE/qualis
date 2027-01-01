---
title: Compliance evidence
description: A document for clients and auditors, tied by a fingerprint to the data of the analysis, with the points of contact with NIS2 and other frameworks.
---
`qualis evidence` turns the latest analysis into a document you can give to a client or an auditor: the result, what it shows for the requirements of NIS2 and other texts, the limits of the analysis, and the SHA-256 fingerprint of the data it comes from.

```bash
qualis analyze
qualis evidence
```

It writes a folder in `.qualis/evidence/`, named after the fingerprint:

| File | Content |
|---|---|
| `evidence.pdf`, `evidence.html` | The document. |
| `report.json` | The data the fingerprint is of. Deliver it with the document. |

The PDF needs Chrome, Chromium or Edge on the computer. `QUALIS_BROWSER=<program>` names one that Qualis does not find; `--format html` does without. The options are in [Command line](cli.html#qualis-evidence).

## Browse the evidence over time

Evidence is never overwritten by a later analysis: each one has a folder of its own. When a project has some, [Qualis UI](web-ui.html) shows an **Evidence** page with the latest document in front and the earlier ones behind it. Going back in time, with the buttons, the left and right arrow keys or a date on the line, brings each of them forward. From there you can open the document and download the PDF and `report.json`.

The Evidence page of a solution puts the documents of all its projects on one line. The UI does not find evidence written elsewhere with `--output`.

## What it proves, and what it does not

The document is **not a certificate of conformity**, and no accredited body issues it. It gathers evidence for an assessment that someone else makes. The fingerprint proves that `report.json` has not changed since the document was made. It does not prove who ran the analysis, or when.

Analyse a commit with no local changes: the document then names the version of the code it is about. It warns when it cannot.

## Verify a document

```bash
qualis validate report.json --fingerprint <the fingerprint printed on the document>
```

The command exits with `2` when the data are others. [How the fingerprint is computed](report-format.html#fingerprint) is public, so other tools can check it too.

## The requirements

Each requirement has a status that says how far the analysis covered it, not whether the outcome is good. The outcome is next to it, in figures.

| Status | Meaning |
|---|---|
| Evidence | The analysis covered the point. |
| Partial evidence | It covered a part: some packages were not checked, or the requirement also asks for what a code analysis cannot see. |
| No evidence | It has no data on the point. |

| Text | Requirements with a point of contact |
|---|---|
| [NIS2, Directive (EU) 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj) | Art. 21(2)(d) and (e) |
| [Implementing Regulation (EU) 2024/2690](https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj), for the digital providers it lists | Annex, 6.2, 6.5 and 6.10 |
| [ACN baseline measures](https://www.acn.gov.it/portale/nis), NIS2 in Italy | PR.PS-06, ID.RA-01, ID.RA-08, ID.AM-02, GV.SC-07 |
| [Cyber Resilience Act, Regulation (EU) 2024/2847](https://eur-lex.europa.eu/eli/reg/2024/2847/oj) | Annex I, Part I(2)(a), Part II(1) and (3) |
| [DORA, Delegated Regulation (EU) 2024/1774](https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj) | Art. 16(3) and (8) |
| [ISO/IEC 27001:2022](https://www.iso.org/standard/27001) | A.5.21, A.8.8, A.8.25, A.8.28, A.8.29 |

The references were checked on 2026-12-30. The other requirements of these texts, such as incident handling, backups, access control and training, are outside a code analysis.

## Estimated rebuilding cost

`--estimate` adds a separate section: what it could cost to write the software again from the start with a traditional team. It is neither the market value of the software nor evidence of compliance. The same data and the same rate always give the same figures.

- **COCOMO II.2000**, Post-Architecture model with every factor at its nominal rating: person-months = 2.94 × (size / 1,000)^1.0997, with 19 days of 8 hours in a month ([model definition manual](https://student.cs.uwaterloo.ca/~cs430/CII_modelman2000.0.pdf)). The model counts logical statements with their declarations. Qualis counts executable statements, which are fewer, and lines of code, which are more, so the result is a range between the two. Test code is left out.
- **The git history**, for comparison: a person-day is a day on which an author made at least one commit. A shallow clone has no comparison.

The rate is 500 dollars a day; `--day-rate 650` changes it. More lines give a higher estimate even when the code is worse, and generated code, by a tool or by AI, raises it a lot: a large gap from the git history can be a sign of it.

## Your own template

`--template <file>` uses another HTML page, with your brand. Start from [the template of Qualis]({{tree-url}}/packages/cli/templates/evidence.html). The syntax is a small subset of Mustache, and a template runs no code:

| Tag | |
|---|---|
| `{{project.name}}` | Writes a value. Every value is escaped. |
| `{{#findings.issues}}…{{/findings.issues}}` | Repeats its content for each item of a list, or shows it when the value is there. |
| `{{^analysis.commit}}…{{/analysis.commit}}` | Shows its content when the value is missing, empty or zero. |

An unknown name stops the command with an error. Keep the fingerprint and the sentence that says the document is not a certificate.
