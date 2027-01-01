import type { Reference } from "@qualis/schema";

/** The sources the rules on sensitive data come from. */
export class SensitiveReferences {
  static readonly CWE_798: Reference = {
    publisher: "MITRE",
    id: "CWE-798",
    title: "Use of Hard-coded Credentials",
    url: "https://cwe.mitre.org/data/definitions/798.html",
  };

  static readonly CWE_540: Reference = {
    publisher: "MITRE",
    id: "CWE-540",
    title: "Inclusion of Sensitive Information in Source Code",
    url: "https://cwe.mitre.org/data/definitions/540.html",
  };

  static readonly CWE_359: Reference = {
    publisher: "MITRE",
    id: "CWE-359",
    title: "Exposure of Private Personal Information to an Unauthorized Actor",
    url: "https://cwe.mitre.org/data/definitions/359.html",
  };

  static readonly SECRETS_CHEAT_SHEET: Reference = {
    publisher: "OWASP",
    id: "Secrets Management",
    title: "Secrets Management Cheat Sheet",
    url: "https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html",
  };

  static readonly GDPR: Reference = {
    publisher: "European Union",
    id: "Regulation (EU) 2016/679",
    title: "General Data Protection Regulation, Articles 5, 25 and 32",
    url: "https://eur-lex.europa.eu/eli/reg/2016/679/oj",
  };
}
