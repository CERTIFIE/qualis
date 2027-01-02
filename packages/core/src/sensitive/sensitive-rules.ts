import type { PluginManifest, RuleDefinition } from "@qualis/schema";
import { CoreVersion } from "../core-version.js";
import { SensitiveReferences } from "./sensitive-references.js";

/**
 * The rules on secrets and personal data. They come from the core and not from a plugin, because they read every file
 * git does not ignore, whatever its language; the `rules` settings apply to them as to the rules of a plugin.
 */
export class SensitiveRules {
  static readonly PLUGIN_ID = "sensitive-data";
  static readonly SECRET_IN_HISTORY = "sensitive-data:secret-in-history";
  static readonly PERSONAL_IN_HISTORY = "sensitive-data:personal-data-in-history";

  /** Any text: the rules are not about a language. */
  private static readonly LANGUAGES = ["text"];

  private static readonly REVOKE =
    "Whoever can read the repository, or a copy of it, can use what it contains, and removing the file does not remove it from the git history: a secret that was committed must be revoked and replaced.";

  private static readonly PERSONAL =
    "A repository is copied to every developer, pipeline and supplier, and keeps every version: personal data in it cannot be limited to who needs them, corrected or erased, as the GDPR asks (Articles 5, 17 and 25). Use invented data in examples and tests, and keep real data in the systems that protect them.";

  private static readonly SECRET_FACTS = {
    languages: SensitiveRules.LANGUAGES,
    enabledByDefault: true,
    effortMinutes: 60,
    rationale: SensitiveRules.REVOKE,
  } satisfies Partial<RuleDefinition>;

  private static readonly PERSONAL_FACTS: Omit<RuleDefinition, "id" | "name" | "severity" | "description"> = {
    languages: SensitiveRules.LANGUAGES,
    type: "security-hotspot",
    tags: ["personal-data", "gdpr", "cwe-359"],
    enabledByDefault: true,
    effortMinutes: 30,
    scope: "main",
    rationale: SensitiveRules.PERSONAL,
    references: [SensitiveReferences.CWE_359, SensitiveReferences.GDPR],
  };

  private static readonly SECRETS: readonly RuleDefinition[] = [
    {
      ...SensitiveRules.SECRET_FACTS,
      id: "sensitive-data:private-key",
      name: "Private keys should not be in the repository",
      type: "vulnerability",
      severity: "blocker",
      tags: ["secrets", "cwe-798"],
      scope: "all",
      description: "Reports private keys in text form: PEM (RSA, EC, PKCS#8, OpenSSH), PGP and PuTTY.",
      exceptions: "A header without a key, as in the code that reads or writes one, is ignored.",
      references: [SensitiveReferences.CWE_798, SensitiveReferences.SECRETS_CHEAT_SHEET],
    },
    {
      ...SensitiveRules.SECRET_FACTS,
      id: "sensitive-data:api-token",
      name: "API keys and tokens should not be in the repository",
      type: "vulnerability",
      severity: "critical",
      tags: ["secrets", "cwe-798"],
      scope: "all",
      description:
        "Reports the keys and tokens whose format says which service issued them: AWS, GitHub, GitLab, Slack, Stripe (live), Google, OpenAI, Anthropic, Hugging Face, npm, PyPI, SendGrid, Shopify, DigitalOcean, Databricks, Telegram, Azure Storage and age.",
      exceptions: "Values that say they are an example, or made of a few repeated characters, are ignored.",
      references: [SensitiveReferences.CWE_798, SensitiveReferences.SECRETS_CHEAT_SHEET],
    },
    {
      ...SensitiveRules.SECRET_FACTS,
      id: "sensitive-data:written-credential",
      name: "Passwords should not be written in versioned files",
      type: "vulnerability",
      severity: "critical",
      tags: ["secrets", "cwe-798"],
      scope: "main",
      description:
        "Reports the values given to a name that ends with password, passwd, pwd, secret, apiKey, accessKey, accessToken, authToken, privateKey or clientSecret in configuration files and in the code of languages that no plugin analyses, the passwords of connection strings, and the addresses that contain a user and a password.",
      exceptions: `References to a value kept elsewhere (\`\${PASSWORD}\`, \`{{ password }}\`, \`vault:…\`), examples (\`changeme\`, \`<password>\`), single words outside \`.env\` files, default passwords of \`localhost\` and template files (\`.env.example\`) are ignored.`,
      references: [SensitiveReferences.CWE_798, SensitiveReferences.SECRETS_CHEAT_SHEET],
    },
    {
      ...SensitiveRules.SECRET_FACTS,
      id: "sensitive-data:secret-file",
      name: "Files that hold secrets should be ignored by git",
      type: "security-hotspot",
      severity: "critical",
      tags: ["secrets", "cwe-540"],
      scope: "all",
      description:
        "Reports the files that hold secrets by their nature: `.env` and `.env.local` with values, key stores (`.p12`, `.pfx`, `.jks`, `.keystore`), password databases (`.kdbx`), Terraform states (`.tfstate`), `.netrc`, `.pgpass`, `.git-credentials` and `.htpasswd`.",
      exceptions: "Template files (`.env.example`, `.env.sample`) and the `debug.keystore` of Android are ignored.",
      references: [SensitiveReferences.CWE_540, SensitiveReferences.SECRETS_CHEAT_SHEET],
    },
    {
      ...SensitiveRules.SECRET_FACTS,
      id: "sensitive-data:certificate",
      name: "Certificates in the repository should be reviewed",
      type: "security-hotspot",
      severity: "minor",
      tags: ["secrets", "cwe-540"],
      scope: "main",
      effortMinutes: 10,
      description: "Reports the X.509 certificates, in PEM form or in `.crt`, `.cer`, `.der` and `.p7b` files.",
      rationale:
        "A certificate is public, unlike its private key, but in a repository it names internal servers and people, expires without notice and is often next to its key. Check that the key is not in the repository, and that the certificate has a reason to be there.",
      references: [SensitiveReferences.CWE_540],
    },
  ];

  private static readonly PERSONAL_DATA: readonly RuleDefinition[] = [
    {
      ...SensitiveRules.PERSONAL_FACTS,
      id: "sensitive-data:personal-identifier",
      name: "Tax codes, bank accounts and cards should not be in the repository",
      severity: "critical",
      description:
        "Reports Italian tax codes (codice fiscale), IBANs, payment card numbers and United States social security numbers. The control characters are verified, where the format has them.",
      exceptions: "The numbers used as examples by banks and card networks are ignored.",
    },
    {
      ...SensitiveRules.PERSONAL_FACTS,
      id: "sensitive-data:personal-record",
      name: "Names and addresses of people should not be in the repository",
      severity: "major",
      description:
        "Reports the records that give a name or a postal address with at least another field of the same person (surname, date of birth, email, telephone, tax code): objects, elements, rows of a CSV file and SQL `INSERT` statements. The fields are recognised by their names in English, Italian, German, French and Spanish. Italian addresses with a postal code are also found in free text.",
      exceptions:
        "A name in free text is not recognised. Translation files and the names of examples (John Doe, Mario Rossi) are ignored.",
    },
    {
      ...SensitiveRules.PERSONAL_FACTS,
      id: "sensitive-data:contact-data",
      name: "Email addresses and telephone numbers of people should not be in the repository",
      severity: "minor",
      description:
        "Reports the email addresses of people and, on a line that speaks of telephones, the international telephone numbers.",
      exceptions:
        "Addresses of a function (info@, support@), example domains, lockfiles, the lines that credit an author and the files where a project names its contacts (README, LICENSE, `package.json`…) are ignored.",
    },
  ];

  /** The files as they were: what was found in the past asks for a check that only a person can do. */
  private static readonly HISTORY: readonly RuleDefinition[] = [
    {
      ...SensitiveRules.SECRET_FACTS,
      id: SensitiveRules.SECRET_IN_HISTORY,
      name: "Secrets removed from the files should be revoked",
      type: "security-hotspot",
      severity: "critical",
      tags: ["secrets", "git-history", "cwe-540"],
      scope: "all",
      description:
        "Reports the private keys, tokens, passwords and files that hold secrets in the commits behind the analysed revision, when the files no longer contain them. Each value is reported once, in the last version of a file that had it. The rules on the files decide what is looked for: one that is off, or excludes a path, does not apply to the history either.",
      exceptions:
        "A secret that was revoked is harmless: accept it by listing the path of its file in the `exclude` of this rule.",
      references: [SensitiveReferences.CWE_540, SensitiveReferences.SECRETS_CHEAT_SHEET],
    },
    {
      ...SensitiveRules.PERSONAL_FACTS,
      id: SensitiveRules.PERSONAL_IN_HISTORY,
      name: "Personal data should be removed from the git history",
      severity: "major",
      tags: ["personal-data", "gdpr", "git-history", "cwe-359"],
      description:
        "Reports the files that held personal data in the commits behind the analysed revision and no longer do. Each file is reported once, in its last version that had the data.",
      exceptions:
        "Only rewriting the history erases the data. When they are not of real people, accept them by listing the path of the file in the `exclude` of this rule.",
    },
  ];

  /** The rules in the form of the manifest of a plugin. */
  static readonly MANIFEST: PluginManifest = {
    apiVersion: 1,
    id: SensitiveRules.PLUGIN_ID,
    kind: "rule-pack",
    name: "Secrets and personal data",
    description: "Looks for secrets and personal data in the files git does not ignore, whatever their language.",
    version: CoreVersion.VALUE,
    languages: [{ id: "text", name: "Text", extensions: [] }],
    rules: [...SensitiveRules.SECRETS, ...SensitiveRules.PERSONAL_DATA, ...SensitiveRules.HISTORY],
  };

  /** The rule that reports in the history what a rule finds in the files. */
  static historyRule(rule: string): string {
    return SensitiveRules.isPersonal(rule) ? SensitiveRules.PERSONAL_IN_HISTORY : SensitiveRules.SECRET_IN_HISTORY;
  }

  /** Whether a rule is about personal data: its findings in a file are one issue, because a table can hold thousands. */
  static isPersonal(rule: string): boolean {
    return SensitiveRules.PERSONAL_DATA.some(({ id }) => id === `${SensitiveRules.PLUGIN_ID}:${rule}`);
  }
}
