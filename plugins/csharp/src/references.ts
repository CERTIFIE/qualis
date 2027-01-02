import type { Reference } from "@qualis/plugin-api";

const cwe = (id: number, title: string, anchor = ""): Reference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html${anchor}`,
});

const learn = (id: string | undefined, title: string, url: string): Reference => ({
  publisher: "Microsoft Learn",
  ...(id !== undefined && { id }),
  title,
  url,
});

const caRule = (id: string, title: string): Reference =>
  learn(
    id,
    `${id}: ${title}`,
    `https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/${id.toLowerCase()}`,
  );

/** Every source cited by the C# rules. Each URL was checked against the official page. */
const owasp = (title: string, url: string): Reference => ({ publisher: "OWASP", title, url });

export const REF = {
  ca5350: caRule("CA5350", "Do Not Use Weak Cryptographic Algorithms"),
  ca5351: caRule("CA5351", "Do Not Use Broken Cryptographic Algorithms"),
  ca5358: caRule("CA5358", "Do Not Use Unsafe Cipher Modes"),
  ca5359: caRule("CA5359", "Do not disable certificate validation"),
  ca2321: caRule("CA2321", "Do not deserialize with JavaScriptSerializer using a SimpleTypeResolver"),
  ca2326: caRule("CA2326", "Do not use TypeNameHandling values other than None"),
  ca2100: caRule("CA2100", "Review SQL queries for security vulnerabilities"),
  ca2200: caRule("CA2200", "Rethrow to preserve stack details"),
  ca2242: caRule("CA2242", "Test for NaN correctly"),
  ca3075: caRule("CA3075", "Insecure DTD Processing"),
  efSqlQueries: learn(
    undefined,
    "SQL Queries - EF Core",
    "https://learn.microsoft.com/en-us/ef/core/querying/sql-queries",
  ),
  binaryFormatter: learn(
    undefined,
    "Deserialization risks in use of BinaryFormatter and related types",
    "https://learn.microsoft.com/en-us/dotnet/standard/serialization/binaryformatter-security-guide",
  ),
  lockStatement: learn(
    undefined,
    "The lock statement - synchronize access to shared resources",
    "https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/lock",
  ),
  asyncBestPractices: learn(
    undefined,
    "Async/Await - Best Practices in Asynchronous Programming",
    "https://learn.microsoft.com/en-us/archive/msdn-magazine/2013/march/async-await-best-practices-in-asynchronous-programming",
  ),
  arithmeticOperators: learn(
    undefined,
    "Arithmetic operators - Integer division",
    "https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/arithmetic-operators#integer-division",
  ),
  doubleNaN: learn(undefined, "Double.NaN Field", "https://learn.microsoft.com/en-us/dotnet/api/system.double.nan"),

  owaspSqli: {
    publisher: "OWASP",
    title: "SQL Injection Prevention Cheat Sheet - Prepared statements with parameterized queries",
    url: "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html#defense-option-1-prepared-statements-with-parameterized-queries",
  } satisfies Reference,
  owaspHardcodedPassword: {
    publisher: "OWASP",
    title: "Use of hard-coded password",
    url: "https://community.owasp.org/vulnerabilities/Use_of_hard-coded_password",
  } satisfies Reference,
  nist800131a: {
    publisher: "NIST",
    id: "SP 800-131A Rev. 2",
    title: "Transitioning the Use of Cryptographic Algorithms and Key Lengths",
    url: "https://csrc.nist.gov/pubs/sp/800/131/a/r2/final",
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
  munozBaron2020: {
    publisher: "ACM/IEEE",
    id: "ESEM 2020",
    title:
      "M. Muñoz Barón, M. Wyrich, S. Wagner, An Empirical Validation of Cognitive Complexity as a Measure of Source Code Understandability",
    url: "https://doi.org/10.1145/3382494.3410636",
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

  cwe89: cwe(89, "Improper Neutralization of Special Elements used in an SQL Command ('SQL Injection')"),
  cwe295: cwe(295, "Improper Certificate Validation"),
  cwe327: cwe(327, "Use of a Broken or Risky Cryptographic Algorithm"),
  cwe328: cwe(328, "Use of Weak Hash"),
  cwe502: cwe(502, "Deserialization of Untrusted Data"),
  cwe611: cwe(611, "Improper Restriction of XML External Entity Reference"),
  cwe798: cwe(798, "Use of Hard-coded Credentials", "#Potential_Mitigations"),
  cwe478: cwe(478, "Missing Default Case in Multiple Condition Expression"),
  cwe561: cwe(561, "Dead Code"),
  cwe563: cwe(563, "Assignment to Variable without Use"),
  cwe672: cwe(672, "Operation on a Resource after Expiration or Release"),
  cwe682: cwe(682, "Incorrect Calculation"),
  cwe683: cwe(683, "Function Call With Incorrect Order of Arguments"),
  cwe755: cwe(755, "Improper Handling of Exceptional Conditions"),
  cwe835: cwe(835, "Loop with Unreachable Exit Condition ('Infinite Loop')"),
  cwe1041: cwe(1041, "Use of Redundant Code"),
  cwe1077: cwe(1077, "Floating Point Comparison with Incorrect Operator"),
  cwe1164: cwe(1164, "Irrelevant Code"),
  cwe570: cwe(570, "Expression is Always False"),
  cwe571: cwe(571, "Expression is Always True"),
  cwe412: cwe(412, "Unrestricted Externally Accessible Lock"),
  cwe1069: cwe(1069, "Empty Exception Block"),
  cwe390: cwe(390, "Detection of Error Condition Without Action"),
  cwe1121: cwe(1121, "Excessive McCabe Cyclomatic Complexity"),
  cwe1064: cwe(1064, "Invokable Control Element with Signature Containing an Excessive Number of Parameters"),
  cwe1080: cwe(1080, "Source Code File with Excessive Number of Lines of Code"),
  cwe546: cwe(546, "Suspicious Comment"),
  cwe1085: cwe(1085, "Invokable Control Element with Excessive Volume of Commented-out Code"),
  aspAntiforgery: learn(
    undefined,
    "Prevent Cross-Site Request Forgery (XSRF/CSRF) attacks in ASP.NET Core",
    "https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery",
  ),
  passwordSignIn: learn(
    undefined,
    "SignInManager<TUser>.PasswordSignInAsync Method",
    "https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.identity.signinmanager-1.passwordsigninasync",
  ),
  ca5404: caRule("CA5404", "Do not disable token validation checks"),
  rfc8725: {
    publisher: "IETF",
    id: "RFC 8725",
    title: "JSON Web Token Best Current Practices",
    url: "https://www.rfc-editor.org/rfc/rfc8725.html",
  } satisfies Reference,
  cwe347: cwe(347, "Improper Verification of Cryptographic Signature"),
  cwe352: cwe(352, "Cross-Site Request Forgery (CSRF)"),
  cwe693: cwe(693, "Protection Mechanism Failure"),
  owaspHeaders: owasp(
    "HTTP Headers Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html",
  ),
  aspHsts: learn(
    undefined,
    "Enforce HTTPS in ASP.NET Core",
    "https://learn.microsoft.com/en-us/aspnet/core/security/enforcing-ssl",
  ),

  owaspSsrf: owasp(
    "Server-Side Request Forgery Prevention Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html",
  ),
  owaspPathTraversal: owasp("Path Traversal", "https://community.owasp.org/attacks/Path_Traversal"),
  owaspRedirects: owasp(
    "Unvalidated Redirects and Forwards Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html",
  ),
  owaspXss: owasp(
    "Cross Site Scripting Prevention Cheat Sheet - Safe sinks",
    "https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#safe-sinks",
  ),
  owaspErrors: owasp(
    "Error Handling Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html",
  ),
  owaspUpload: owasp(
    "File Upload Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html",
  ),
  owaspLogging: owasp("Logging Cheat Sheet", "https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html"),
  owaspPasswords: owasp(
    "Password Storage Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html",
  ),
  owaspTls: owasp(
    "Transport Layer Security Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html",
  ),
  owaspRedos: owasp(
    "Regular expression Denial of Service - ReDoS",
    "https://community.owasp.org/attacks/Regular_expression_Denial_of_Service_-_ReDoS",
  ),
  cwe22: cwe(22, "Improper Limitation of a Pathname to a Restricted Directory ('Path Traversal')"),
  cwe79: cwe(79, "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')"),
  cwe117: cwe(117, "Improper Output Neutralization for Logs"),
  cwe208: cwe(208, "Observable Timing Discrepancy"),
  cwe209: cwe(209, "Generation of Error Message Containing Sensitive Information"),
  cwe319: cwe(319, "Cleartext Transmission of Sensitive Information"),
  cwe329: cwe(329, "Generation of Predictable IV with CBC Mode"),
  cwe338: cwe(338, "Use of Cryptographically Weak Pseudo-Random Number Generator (PRNG)"),
  cwe434: cwe(434, "Unrestricted Upload of File with Dangerous Type"),
  cwe532: cwe(532, "Insertion of Sensitive Information into Log File"),
  cwe601: cwe(601, "URL Redirection to Untrusted Site ('Open Redirect')"),
  cwe614: cwe(614, "Sensitive Cookie in HTTPS Session Without 'Secure' Attribute"),
  cwe770: cwe(770, "Allocation of Resources Without Limits or Throttling"),
  cwe916: cwe(916, "Use of Password Hash With Insufficient Computational Effort"),
  cwe918: cwe(918, "Server-Side Request Forgery (SSRF)"),
  cwe942: cwe(942, "Permissive Cross-domain Security Policy with Untrusted Domains"),
  cwe1004: cwe(1004, "Sensitive Cookie Without 'HttpOnly' Flag"),
  cwe1333: cwe(1333, "Inefficient Regular Expression Complexity"),
  cwe862: cwe(862, "Missing Authorization"),
  cwe915: cwe(915, "Improperly Controlled Modification of Dynamically-Determined Object Attributes"),
  aspRedirects: learn(
    undefined,
    "Prevent open redirect attacks in ASP.NET Core",
    "https://learn.microsoft.com/en-us/aspnet/core/security/preventing-open-redirects",
  ),
  aspCors: learn(
    undefined,
    "Enable Cross-Origin Requests (CORS) in ASP.NET Core",
    "https://learn.microsoft.com/en-us/aspnet/core/security/cors",
  ),
  aspAuthorization: learn(
    undefined,
    "Simple authorization in ASP.NET Core",
    "https://learn.microsoft.com/en-us/aspnet/core/security/authorization/simple",
  ),
  aspUploads: learn(
    undefined,
    "Upload files in ASP.NET Core",
    "https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads",
  ),
  aspErrors: learn(
    undefined,
    "Handle errors in ASP.NET Core",
    "https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling",
  ),
  aspOverposting: learn(
    undefined,
    "Implement CRUD functionality - ASP.NET MVC with EF Core (security note about overposting)",
    "https://learn.microsoft.com/en-us/aspnet/core/data/ef-mvc/crud",
  ),
  fixedTimeEquals: learn(
    undefined,
    "CryptographicOperations.FixedTimeEquals Method",
    "https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.fixedtimeequals",
  ),
  cookieOptions: learn(
    undefined,
    "CookieOptions Class",
    "https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.http.cookieoptions",
  ),
  symmetricIv: learn(
    undefined,
    "SymmetricAlgorithm.IV Property",
    "https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.symmetricalgorithm.iv",
  ),
  randomNumberGenerator: learn(
    undefined,
    "RandomNumberGenerator Class",
    "https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.randomnumbergenerator",
  ),
  unitTesting: learn(
    undefined,
    "Best practices for writing unit tests",
    "https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-best-practices",
  ),
  xunitStarted: {
    publisher: "xUnit.net",
    title: "Getting Started with xUnit.net v3",
    url: "https://xunit.net/docs/getting-started/v3/getting-started",
  },
  fluentAssertions: {
    publisher: "Fluent Assertions",
    title: "Introduction",
    url: "https://fluentassertions.com/introduction",
  },
  regexPractices: learn(
    undefined,
    "Best practices for regular expressions in .NET",
    "https://learn.microsoft.com/en-us/dotnet/standard/base-types/best-practices-regex",
  ),
  cwe489: cwe(489, "Active Debug Code"),
  cwe1071: cwe(1071, "Empty Code Block"),
  ide0051: learn(
    "IDE0051",
    "IDE0051: Remove unused private member",
    "https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0051",
  ),
  ide0060: learn(
    "IDE0060",
    "IDE0060: Remove unused parameter",
    "https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/style-rules/ide0060",
  ),
  dotnetLogging: learn(
    undefined,
    "Logging in C#",
    "https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/overview",
  ),
} as const;
