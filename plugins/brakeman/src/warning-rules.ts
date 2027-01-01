import type { RuleDefinition } from "@qualis/plugin-api";
import type { Cwe } from "./references.js";

/** A rule on what some checks of Brakeman warn of. The texts are of Qualis, not of Brakeman. */
export type WarningRule = Pick<RuleDefinition, "name" | "description" | "rationale" | "severity"> & {
  key: string;
  /** The checks, by the name they have in the report of Brakeman. */
  checks: string;
  cwe: readonly Cwe[];
  type?: RuleDefinition["type"];
  /** The checks are optional in Brakeman: the rule starts disabled. */
  optional?: true;
  /** The rules of `@qualis/plugin-ruby` that find less of the same problem. */
  supersedes?: string[];
};

const INJECTIONS: readonly WarningRule[] = [
  {
    key: "sql-injection",
    checks: "SQL DynamicFinders",
    cwe: [89],
    severity: "critical",
    name: "Data of the request should not become part of the SQL",
    description:
      "Reports queries whose SQL holds a value that can come from the request, followed through the application.",
    rationale:
      'A value placed in the text of a query can change what the query does: read, alter or delete data of others (CWE-89). Active Record escapes the values given apart, as in `where(name: value)` or `where("name = ?", value)`.',
    supersedes: ["ruby:rails-no-sql-injection", "ruby:rails-dynamic-sql-review"],
  },
  {
    key: "command-injection",
    checks: "Execute",
    cwe: [78],
    severity: "critical",
    name: "Data should not become part of a shell command",
    description: "Reports commands of the system that hold a value the application does not control.",
    rationale:
      "A shell reads the whole text, so a value with `;` or `$()` in it runs other commands on the server (CWE-78). With the program and its arguments given separately no shell reads them.",
  },
  {
    key: "code-injection",
    checks: "Evaluation TemplateInjection",
    cwe: [95],
    severity: "critical",
    name: "Data of the request should not be run as code",
    description:
      "Reports `eval` and its relatives, and ERB templates, built with a value that can come from the request.",
    rationale: "Whoever chooses the text that is evaluated runs any code on the server (CWE-95).",
  },
  {
    key: "unsafe-reflection",
    checks: "UnsafeReflection UnsafeReflectionMethods Send",
    cwe: [470],
    severity: "critical",
    name: "Data of the request should not choose the class or the method",
    description: "Reports `constantize`, `send`, `method` and similar calls whose name can come from the request.",
    rationale:
      "A request that names the class or the method can reach code that was never meant to be public (CWE-470). A list of the allowed names keeps the choice in the application.",
    supersedes: ["ruby:rails-no-unsafe-reflection"],
  },
  {
    key: "unsafe-deserialization",
    checks: "Deserialize CookieSerialization",
    cwe: [502],
    severity: "critical",
    name: "Data should not be loaded into arbitrary objects",
    description:
      "Reports `Marshal`, YAML and CSV loads of data from the request, and cookies serialized with `Marshal`.",
    rationale:
      "Data that names the classes of its objects can be crafted to run code while it is loaded (CWE-502). JSON only gives plain values.",
  },
];

const PAGES: readonly WarningRule[] = [
  {
    key: "cross-site-scripting",
    checks: "CrossSiteScripting ContentTag LinkTo RenderInline",
    cwe: [79],
    severity: "critical",
    name: "Pages should escape the data they show",
    description: "Reports values of the request or of the database that reach a page without being escaped.",
    rationale:
      "Markup in a value that is not escaped becomes part of the page, and its scripts act as the person who looks at it (CWE-79). Rails escapes what `<%=` writes, unless `raw` or `html_safe` turn that off.",
  },
  {
    key: "unsafe-link-address",
    checks: "LinkToHref",
    cwe: [79],
    severity: "major",
    name: "Links should not take their address from data",
    description: "Reports `link_to` whose address can come from the request or from a model.",
    rationale:
      "An address that starts with `javascript:` runs a script when the link is followed, and escaping does not prevent it (CWE-79). Check that the address starts with `https://`.",
  },
  {
    key: "json-escaping",
    checks: "JSONEntityEscape",
    cwe: [79],
    severity: "major",
    name: "JSON should escape the characters of HTML",
    description: "Reports settings that turn off the escaping of HTML characters in JSON.",
    rationale:
      "JSON written inside a page with `</script>` in a value closes the script of the page and opens another one (CWE-79). Rails escapes these characters by default.",
  },
  {
    key: "reverse-tabnabbing",
    checks: "ReverseTabnabbing",
    cwe: [1022],
    severity: "minor",
    optional: true,
    name: "Links to a new tab should not give access to the page",
    description: 'Reports `link_to` with `target: "_blank"` and without `rel: "noopener noreferrer"`.',
    rationale:
      "In old browsers the page that opens can replace the one that had the link, for example with a false sign-in (CWE-1022). Current browsers apply `noopener` on their own.",
  },
];

const REQUESTS: readonly WarningRule[] = [
  {
    key: "open-redirect",
    checks: "Redirect",
    cwe: [601],
    severity: "major",
    name: "Data of the request should not choose where to redirect",
    description: "Reports `redirect_to` whose address can come from the request.",
    rationale:
      "A link to a trusted site that leads to another one helps whoever imitates it (CWE-601). Redirect to a path of the application, or to an address of a known list.",
    supersedes: ["ruby:rails-no-open-redirect"],
  },
  {
    key: "dynamic-render",
    checks: "Render",
    cwe: [22],
    severity: "critical",
    name: "Data of the request should not choose the template",
    description: "Reports `render` whose template or file can come from the request.",
    rationale: "A request that names the template can show files of the server or run one of them (CWE-22).",
    supersedes: ["ruby:rails-no-dynamic-render"],
  },
  {
    key: "path-traversal",
    checks: "FileAccess SendFile Pathname",
    cwe: [22],
    severity: "critical",
    name: "Data of the request should not choose the files",
    description: "Reports files that are read, written or sent with a path that can come from the request.",
    rationale:
      "With `../` or an absolute path in the value the request reaches any file the application can open (CWE-22).",
    supersedes: ["ruby:rails-no-path-traversal"],
  },
  {
    key: "mass-assignment",
    checks: "MassAssignment PermitAttributes ModelAttrAccessible ModelAttributes WithoutProtection",
    cwe: [915],
    severity: "major",
    name: "Only the expected attributes should be assigned",
    description: "Reports records filled with every parameter of the request, or with attributes such as a role.",
    rationale:
      "A request can carry more parameters than the form has, and give its author a role or the record of another person (CWE-915). Name the permitted parameters one by one.",
    supersedes: ["ruby:rails-no-mass-assignment"],
  },
  {
    key: "forged-requests",
    checks: "ForgerySetting SkipBeforeFilter",
    cwe: [352],
    severity: "major",
    name: "Controllers should refuse forged requests",
    description:
      "Reports controllers without `protect_from_forgery`, and those that skip it or the authentication for all actions but a few.",
    rationale:
      "Without the token of Rails another site can send a request in the name of whoever is signed in (CWE-352). A filter skipped with `except` is also off for the actions added later.",
  },
  {
    key: "http-verb-confusion",
    checks: "VerbConfusion",
    cwe: [352],
    severity: "major",
    name: "HEAD requests should not be taken for others",
    description: "Reports `request.get?` used to tell the requests that read from those that write.",
    rationale:
      "Rails answers a `HEAD` request as a `GET`, but `request.get?` is false for it: the code for the writes runs, without the protection from forged requests (CWE-352).",
  },
  {
    key: "session-manipulation",
    checks: "SessionManipulation",
    cwe: [20],
    severity: "major",
    name: "Data of the request should not choose the key of the session",
    description: "Reports `session[key]` whose key can come from the request.",
    rationale:
      "A request that chooses the key can write what the application trusts, such as the signed-in user (CWE-20).",
  },
  {
    key: "ransack-search",
    checks: "Ransack",
    cwe: [200],
    severity: "major",
    name: "Searches should be limited to the allowed attributes",
    description:
      "Reports the use of Ransack with the parameters of the request on models that do not limit the search.",
    rationale:
      "A search by any attribute and association lets a request find out, letter by letter, values that no page shows, such as a reset token (CWE-200). Define `ransackable_attributes` and `ransackable_associations`.",
  },
  {
    key: "unscoped-find",
    checks: "UnscopedFind",
    cwe: [639],
    severity: "major",
    optional: true,
    name: "Records should be looked for among those of the user",
    description: "Reports `find` by a parameter of the request on a model that belongs to another one.",
    rationale:
      "With the number of a record in the address anyone can try the next one (CWE-639). `current_user.orders.find(id)` only finds the records of the user.",
  },
  {
    key: "default-routes",
    checks: "DefaultRoutes",
    cwe: [749],
    severity: "major",
    name: "Routes should name their actions",
    description: "Reports routes that make every public method of a controller an action.",
    rationale: "A method that was not written as an action can be reached from outside, also with a `GET` (CWE-749).",
  },
];

const SETTINGS: readonly WarningRule[] = [
  {
    key: "session-settings",
    checks: "SessionSettings",
    cwe: [614, 798, 1004],
    severity: "major",
    name: "The session cookie should be protected",
    description:
      "Reports session cookies that scripts can read or that travel without HTTPS, and a session secret in the code.",
    rationale:
      "Whoever has the cookie of the session is that user, and whoever has the secret can write one (CWE-1004, CWE-614, CWE-798).",
  },
  {
    key: "basic-auth-password",
    checks: "BasicAuth",
    cwe: [798],
    severity: "critical",
    name: "The password of the basic authentication should not be in the code",
    description: "Reports `http_basic_authenticate_with` with the password in the code.",
    rationale: "Whoever reads the code knows the password, which stays in the history of the repository (CWE-798).",
  },
  {
    key: "hardcoded-secret",
    checks: "Secrets",
    cwe: [798],
    severity: "critical",
    optional: true,
    name: "Secrets should not be constants of the code",
    description: "Reports constants with a name such as `PASSWORD` or `SECRET` and a fixed text.",
    rationale: "Whoever reads the code knows the secret, which stays in the history of the repository (CWE-798).",
  },
  {
    key: "detailed-exceptions",
    checks: "DetailedExceptions",
    cwe: [209],
    severity: "major",
    name: "Production should not show the details of the errors",
    description: "Reports `consider_all_requests_local` in production and controllers that show detailed exceptions.",
    rationale:
      "The error page of development shows the code, the parameters and the settings of the application to anyone (CWE-209).",
  },
  {
    key: "force-ssl",
    checks: "ForceSSL",
    cwe: [319],
    severity: "major",
    optional: true,
    name: "Production should force HTTPS",
    description: "Reports a production environment without `config.force_ssl = true`.",
    rationale:
      "Without it the application also answers in clear text, and cookies can travel where others read them (CWE-319). It is not needed where the server in front of the application does the same.",
  },
  {
    key: "certificate-validation",
    checks: "SSLVerify",
    cwe: [295],
    severity: "critical",
    name: "Connections should verify the certificate",
    description: "Reports connections with `OpenSSL::SSL::VERIFY_NONE`.",
    rationale: "Without the check anyone on the way can answer in the place of the server (CWE-295).",
  },
  {
    key: "weak-hash",
    checks: "WeakHash",
    cwe: [328],
    type: "security-hotspot",
    severity: "major",
    optional: true,
    name: "Uses of weak hash algorithms should be reviewed",
    description: "Reports MD5 and SHA-1.",
    rationale:
      "Two texts with the same hash can be built for these algorithms, and passwords are found quickly from it (CWE-328). Nothing is lost where the hash is not a protection, as in the key of a cache.",
  },
  {
    key: "weak-rsa",
    checks: "WeakRSAKey",
    cwe: [326],
    severity: "major",
    name: "RSA should have a long key and a safe padding",
    description: "Reports RSA keys shorter than 2048 bits and encryption without the OAEP padding.",
    rationale: "A short key can be computed, and the older paddings let an attacker recover the message (CWE-326).",
  },
];

const ROBUSTNESS: readonly WarningRule[] = [
  {
    key: "regex-dos",
    checks: "RegexDoS",
    cwe: [1333],
    severity: "major",
    name: "Data of the request should not become a regular expression",
    description: "Reports regular expressions built with a value that can come from the request.",
    rationale:
      "An expression written to be slow keeps the server busy for minutes with a short text (CWE-1333). `Regexp.escape` makes the value a plain text.",
  },
  {
    key: "validation-regex",
    checks: "ValidationRegex",
    cwe: [777],
    severity: "major",
    name: "Format validations should match the whole text",
    description: "Reports validations whose expression uses `^` and `$`, or has no anchors.",
    rationale:
      "In Ruby `^` and `$` match at every line, so a value of more lines passes with one good line (CWE-777). `\\A` and `\\z` match the whole text.",
    supersedes: ["ruby:rails-anchored-format"],
  },
  {
    key: "symbol-dos",
    checks: "SymbolDoS",
    cwe: [400],
    severity: "minor",
    optional: true,
    name: "Data of the request should not become symbols",
    description: "Reports symbols made from a value that can come from the request.",
    rationale: "Before Ruby 2.2 symbols were never freed, and many requests could fill the memory (CWE-400).",
  },
  {
    key: "divide-by-zero",
    checks: "DivideByZero",
    cwe: [369],
    type: "bug",
    severity: "major",
    optional: true,
    name: "Numbers should not be divided by zero",
    description: "Reports divisions of integers by zero.",
    rationale: "The division of an integer by zero raises `ZeroDivisionError` (CWE-369).",
  },
  {
    key: "known-vulnerability",
    checks:
      "BasicAuthTimingAttack CreateWith CSRFTokenForgeryCVE DigestDoS EscapeFunction FileDisclosure FilterSkipping " +
      "HeaderDoS I18nXSS JRubyXML JSONEncoding JSONParsing MailTo MimeTypeDoS ModelSerialize NestedAttributes " +
      "NestedAttributesBypass NumberToCurrency PageCachingCVE QuoteTableName RenderDoS RenderRCE ResponseSplitting " +
      "RouteDoS Ruby2Shell SafeBufferManipulation SanitizeConfigCve SanitizeMethods SelectTag SelectVulnerability " +
      "SimpleFormat SingleQuotes SprocketsPathTraversal SQLCVEs StripTags SymbolDoSCVE TranslateBug XMLDoS YAMLParsing",
    cwe: [1395],
    severity: "critical",
    name: "Rails, its gems and Ruby should not have known vulnerabilities",
    description:
      "Reports the versions of Ruby, of Rails and of some of its gems with a published vulnerability that the application is open to. What concerns a version is on the first line of `config/application.rb`.",
    rationale:
      "How to use a published vulnerability is public too (CWE-1395). The message names the vulnerability and the version that corrects it. Brakeman knows some gems only: the other dependencies need a tool of their own.",
  },
  {
    key: "unsupported-version",
    checks: "EOLRails EOLRuby",
    cwe: [1104],
    type: "security-hotspot",
    severity: "major",
    name: "Rails and Ruby should be versions that still get corrections",
    description: "Reports versions of Rails and of Ruby whose support is over or about to end.",
    rationale: "A vulnerability found after the end of the support is not corrected (CWE-1104).",
  },
];

export const WARNING_RULES: readonly WarningRule[] = [...INJECTIONS, ...PAGES, ...REQUESTS, ...SETTINGS, ...ROBUSTNESS];
