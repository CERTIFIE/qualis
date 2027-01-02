import type { Reference } from "@qualis/plugin-api";

const cwe = (id: number, title: string, anchor = ""): Reference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html${anchor}`,
});

const ruby = (title: string, page: string): Reference => ({
  publisher: "Ruby Documentation",
  title,
  url: `https://docs.ruby-lang.org/en/master/${page}`,
});

const railsGuide = (title: string, page: string): Reference => ({
  publisher: "Ruby on Rails Guides",
  title,
  url: `https://guides.rubyonrails.org/${page}`,
});

const railsApi = (title: string, page: string): Reference => ({
  publisher: "Ruby on Rails API",
  title,
  url: `https://api.rubyonrails.org/classes/${page}`,
});

const owasp = (title: string, url: string): Reference => ({ publisher: "OWASP", title, url });

const CHEAT_SHEETS = "https://cheatsheetseries.owasp.org/cheatsheets";

/** Every source cited by the Ruby and Rails rules. */
export const REF = {
  rubyEval: ruby("Ruby Security: eval", "security/security_rdoc.html#eval"),
  rubyMarshal: ruby("Ruby Security: Marshal.load", "security/security_rdoc.html#marshalload"),
  rubyYaml: ruby("Ruby Security: YAML", "security/security_rdoc.html#yaml"),
  rubyRegex: ruby("Ruby Security: Regular expressions", "security/security_rdoc.html#regular-expressions"),
  rubySend: ruby("Ruby Security: send", "security/security_rdoc.html#send"),
  rubyCommands: ruby("Command Injection", "security/command_injection_rdoc.html"),
  rubyExceptions: ruby("Exception Handling", "syntax/exceptions_rdoc.html"),
  rubyException: ruby("class Exception: built-in exception class hierarchy", "Exception.html"),
  rubyNaN: ruby("Float#nan?", "Float.html#method-i-nan-3F"),
  rubyString: ruby("class String: Methods for Converting to New String", "String.html"),
  rubyCipher: ruby("OpenSSL::Cipher", "OpenSSL/Cipher.html"),

  railsSql: railsGuide("Securing Rails Applications: SQL Injection", "security.html#sql-injection"),
  railsXss: railsGuide(
    "Securing Rails Applications: Cross-Site Scripting (XSS)",
    "security.html#cross-site-scripting-xss",
  ),
  railsSafeStrings: railsGuide(
    "Active Support Core Extensions: Safe Strings",
    "active_support_core_extensions.html#safe-strings",
  ),
  railsCsrf: railsGuide(
    "Securing Rails Applications: Cross-Site Request Forgery (CSRF)",
    "security.html#cross-site-request-forgery-csrf",
  ),
  railsSkipForgery: railsApi(
    "skip_forgery_protection",
    "ActionController/RequestForgeryProtection/ClassMethods.html#method-i-skip_forgery_protection",
  ),
  railsPermitAll: railsApi(
    "ActionController::Parameters#permit!",
    "ActionController/Parameters.html#method-i-permit-21",
  ),
  railsRedirection: railsGuide("Securing Rails Applications: Redirection", "security.html#redirection"),
  railsRedirectTo: railsApi("redirect_to", "ActionController/Redirecting.html#method-i-redirect_to"),
  railsDownloads: railsGuide("Securing Rails Applications: File Downloads", "security.html#file-downloads"),
  railsRenderInline: railsGuide(
    "Layouts and Rendering in Rails: Using render with :inline",
    "layouts_and_rendering.html#using-render-with-inline",
  ),
  railsRenderFile: railsGuide(
    "Layouts and Rendering in Rails: Rendering Raw File",
    "layouts_and_rendering.html#rendering-raw-file",
  ),
  railsConstantize: railsApi("String#constantize", "String.html#method-i-constantize"),
  railsRegex: railsGuide("Securing Rails Applications: Regular Expressions", "security.html#regular-expressions"),
  railsHsts: railsGuide(
    "Securing Rails Applications: Strict-Transport-Security Header",
    "security.html#strict-transport-security-header",
  ),
  railsSkippedValidations: railsGuide(
    "Active Record Validations: Skipping Validations",
    "active_record_validations.html#skipping-validations",
  ),
  railsTimeCurrent: railsApi("Time.current", "Time.html#method-c-current"),

  owaspSqli: owasp(
    "SQL Injection Prevention Cheat Sheet - Prepared statements with parameterized queries",
    `${CHEAT_SHEETS}/SQL_Injection_Prevention_Cheat_Sheet.html#defense-option-1-prepared-statements-with-parameterized-queries`,
  ),
  owaspCommandInjection: owasp(
    "OS Command Injection Defense Cheat Sheet - Primary defenses",
    `${CHEAT_SHEETS}/OS_Command_Injection_Defense_Cheat_Sheet.html#primary-defenses`,
  ),
  owaspHardcodedPassword: owasp(
    "Use of hard-coded password",
    "https://community.owasp.org/vulnerabilities/Use_of_hard-coded_password",
  ),
  nist800131a: {
    publisher: "NIST",
    id: "SP 800-131A Rev. 2",
    title: "Transitioning the Use of Cryptographic Algorithms and Key Lengths",
    url: "https://csrc.nist.gov/pubs/sp/800/131/a/r2/final",
  } satisfies Reference,
  nistHashPolicy: {
    publisher: "NIST",
    title: "NIST Policy on Hash Functions",
    url: "https://csrc.nist.gov/projects/hash-functions/nist-policy-on-hash-functions",
  } satisfies Reference,
  nist500235: {
    publisher: "NIST",
    id: "SP 500-235",
    title: "Structured Testing: A Testing Methodology Using the Cyclomatic Complexity Metric (section 2.5)",
    url: "https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication500-235.pdf",
  } satisfies Reference,
  campbell2018: {
    publisher: "ACM",
    id: "TechDebt 2018",
    title: "G. A. Campbell, Cognitive Complexity: An Overview and Evaluation",
    url: "https://doi.org/10.1145/3194164.3194186",
  } satisfies Reference,
  mccabe1976: {
    publisher: "IEEE",
    title: "T. J. McCabe, A Complexity Measure, IEEE Transactions on Software Engineering, 1976",
    url: "https://doi.org/10.1109/TSE.1976.233837",
  } satisfies Reference,
  omgAscqm: {
    publisher: "OMG",
    id: "ASCQM 1.1 / ISO/IEC 5055",
    title: "Automated Source Code Quality Measures",
    url: "https://www.omg.org/spec/ASCQM/1.1/PDF",
  } satisfies Reference,

  cwe252: cwe(252, "Unchecked Return Value"),
  cwe563: cwe(563, "Assignment to Variable without Use"),
  cwe683: cwe(683, "Function Call With Incorrect Order of Arguments"),
  cwe835: cwe(835, "Loop with Unreachable Exit Condition ('Infinite Loop')"),
  cwe22: cwe(22, "Improper Limitation of a Pathname to a Restricted Directory ('Path Traversal')"),
  cwe78: cwe(78, "Improper Neutralization of Special Elements used in an OS Command ('OS Command Injection')"),
  cwe79: cwe(79, "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')"),
  cwe89: cwe(89, "Improper Neutralization of Special Elements used in an SQL Command ('SQL Injection')"),
  cwe95: cwe(95, "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')"),
  cwe295: cwe(295, "Improper Certificate Validation"),
  cwe319: cwe(319, "Cleartext Transmission of Sensitive Information"),
  cwe327: cwe(327, "Use of a Broken or Risky Cryptographic Algorithm"),
  cwe328: cwe(328, "Use of Weak Hash"),
  cwe352: cwe(352, "Cross-Site Request Forgery (CSRF)"),
  cwe390: cwe(390, "Detection of Error Condition Without Action"),
  cwe396: cwe(396, "Declaration of Catch for Generic Exception"),
  cwe470: cwe(470, "Use of Externally-Controlled Input to Select Classes or Code ('Unsafe Reflection')"),
  cwe489: cwe(489, "Active Debug Code"),
  cwe502: cwe(502, "Deserialization of Untrusted Data"),
  cwe546: cwe(546, "Suspicious Comment"),
  cwe584: cwe(584, "Return Inside Finally Block"),
  cwe601: cwe(601, "URL Redirection to Untrusted Site ('Open Redirect')"),
  cwe777: cwe(777, "Regular Expression without Anchors"),
  cwe798: cwe(798, "Use of Hard-coded Credentials", "#Potential_Mitigations"),
  cwe915: cwe(915, "Improperly Controlled Modification of Dynamically-Determined Object Attributes"),
  cwe1064: cwe(1064, "Invokable Control Element with Signature Containing an Excessive Number of Parameters"),
  cwe1069: cwe(1069, "Empty Exception Block"),
  cwe1080: cwe(1080, "Source Code File with Excessive Number of Lines of Code"),
  cwe1085: cwe(1085, "Invokable Control Element with Excessive Volume of Commented-out Code"),
  cwe1121: cwe(1121, "Excessive McCabe Cyclomatic Complexity"),
} as const;
