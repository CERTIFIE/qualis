import type { Reference } from "@qualis/plugin-api";

export type CweReference = Reference & { id: string };

const TITLES = {
  20: "Improper Input Validation",
  22: "Improper Limitation of a Pathname to a Restricted Directory ('Path Traversal')",
  78: "Improper Neutralization of Special Elements used in an OS Command ('OS Command Injection')",
  79: "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')",
  89: "Improper Neutralization of Special Elements used in an SQL Command ('SQL Injection')",
  95: "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')",
  200: "Exposure of Sensitive Information to an Unauthorized Actor",
  209: "Generation of Error Message Containing Sensitive Information",
  295: "Improper Certificate Validation",
  319: "Cleartext Transmission of Sensitive Information",
  326: "Inadequate Encryption Strength",
  328: "Use of Weak Hash",
  352: "Cross-Site Request Forgery (CSRF)",
  369: "Divide By Zero",
  400: "Uncontrolled Resource Consumption",
  470: "Use of Externally-Controlled Input to Select Classes or Code ('Unsafe Reflection')",
  502: "Deserialization of Untrusted Data",
  601: "URL Redirection to Untrusted Site ('Open Redirect')",
  614: "Sensitive Cookie in HTTPS Session Without 'Secure' Attribute",
  639: "Authorization Bypass Through User-Controlled Key",
  749: "Exposed Dangerous Method or Function",
  777: "Regular Expression without Anchors",
  798: "Use of Hard-coded Credentials",
  915: "Improperly Controlled Modification of Dynamically-Determined Object Attributes",
  1004: "Sensitive Cookie Without 'HttpOnly' Flag",
  1022: "Use of Web Link to Untrusted Target with window.opener Access",
  1104: "Use of Unmaintained Third Party Components",
  1333: "Inefficient Regular Expression Complexity",
  1395: "Dependency on Vulnerable Third-Party Component",
} as const;

export type Cwe = keyof typeof TITLES;

export const cwe = (id: Cwe): CweReference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title: TITLES[id],
  url: `https://cwe.mitre.org/data/definitions/${id}.html`,
});

export const BRAKEMAN: Reference = {
  publisher: "Brakeman",
  title: "Warning types",
  url: "https://brakemanscanner.org/docs/warning_types/",
};
