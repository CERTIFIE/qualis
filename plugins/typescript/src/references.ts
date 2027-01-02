import type { Reference } from "@qualis/plugin-api";

const cwe = (id: number, title: string, anchor = ""): Reference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html${anchor}`,
});

const react = (title: string, page: string): Reference => ({
  publisher: "React",
  title,
  url: `https://react.dev/${page}`,
});
const vitest = (title: string, anchor: string): Reference => ({
  publisher: "Vitest",
  title,
  url: `https://vitest.dev/api/${anchor}`,
});
const playwright = (title: string, page: string): Reference => ({
  publisher: "Playwright",
  title,
  url: `https://playwright.dev/docs/${page}`,
});
const cypress = (title: string, page: string): Reference => ({
  publisher: "Cypress Documentation",
  title,
  url: `https://docs.cypress.io/${page}`,
});
const testingLibrary = (title: string, page: string): Reference => ({
  publisher: "Testing Library",
  title,
  url: `https://testing-library.com/docs/${page}`,
});
const jquery = (title: string, url: string): Reference => ({ publisher: "jQuery", title, url });
const mdn = (title: string, url: string): Reference => ({ publisher: "MDN Web Docs", title, url });
const node = (title: string, url: string): Reference => ({ publisher: "Node.js Documentation", title, url });
const owasp = (title: string, url: string): Reference => ({ publisher: "OWASP", title, url });
const tsDocs = (title: string, url: string): Reference => ({ publisher: "TypeScript Documentation", title, url });

/** Every source cited by the TypeScript/JavaScript rules. Each URL was checked against the official page. */
export const REF = {
  cwe95: cwe(95, "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')"),
  cwe78: cwe(78, "Improper Neutralization of Special Elements used in an OS Command ('OS Command Injection')"),
  cwe79: cwe(79, "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')"),
  cwe89: cwe(89, "Improper Neutralization of Special Elements used in an SQL Command ('SQL Injection')"),
  cwe295: cwe(295, "Improper Certificate Validation"),
  cwe327: cwe(327, "Use of a Broken or Risky Cryptographic Algorithm"),
  cwe328: cwe(328, "Use of Weak Hash"),
  cwe798: cwe(798, "Use of Hard-coded Credentials", "#Potential_Mitigations"),
  cwe489: cwe(489, "Active Debug Code"),
  cwe481: cwe(481, "Assigning instead of Comparing"),
  cwe484: cwe(484, "Omitted Break Statement in Switch"),
  cwe561: cwe(561, "Dead Code"),
  cwe563: cwe(563, "Assignment to Variable without Use"),
  cwe570: cwe(570, "Expression is Always False"),
  cwe571: cwe(571, "Expression is Always True"),
  cwe584: cwe(584, "Return Inside Finally Block"),
  cwe755: cwe(755, "Improper Handling of Exceptional Conditions"),
  cwe1069: cwe(1069, "Empty Exception Block"),
  cwe390: cwe(390, "Detection of Error Condition Without Action"),
  cwe1047: cwe(1047, "Modules with Circular Dependencies"),
  cwe1121: cwe(1121, "Excessive McCabe Cyclomatic Complexity"),
  cwe1064: cwe(1064, "Invokable Control Element with Signature Containing an Excessive Number of Parameters"),
  cwe1080: cwe(1080, "Source Code File with Excessive Number of Lines of Code"),
  cwe546: cwe(546, "Suspicious Comment"),
  cwe1085: cwe(1085, "Invokable Control Element with Excessive Volume of Commented-out Code"),
  cwe1164: cwe(1164, "Irrelevant Code"),
  cwe252: cwe(252, "Unchecked Return Value"),
  cwe683: cwe(683, "Function Call With Incorrect Order of Arguments"),
  cwe772: cwe(772, "Missing Release of Resource after Effective Lifetime"),
  cwe835: cwe(835, "Loop with Unreachable Exit Condition ('Infinite Loop')"),
  cwe1041: cwe(1041, "Use of Redundant Code"),
  cwe1077: cwe(1077, "Floating Point Comparison with Incorrect Operator"),

  cwe524: cwe(524, "Use of Cache Containing Sensitive Information"),
  cwe829: cwe(829, "Inclusion of Functionality from Untrusted Control Sphere"),
  cwe200: cwe(200, "Exposure of Sensitive Information to an Unauthorized Actor"),
  cwe862: cwe(862, "Missing Authorization"),
  cwe915: cwe(915, "Improperly Controlled Modification of Dynamically-Determined Object Attributes"),
  owaspFunctionLevel: owasp(
    "API5:2023 Broken Function Level Authorization",
    "https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/",
  ),
  owaspProperty: owasp(
    "API3:2023 Broken Object Property Level Authorization",
    "https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/",
  ),
  owaspMassAssignment: owasp(
    "Mass Assignment Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html",
  ),
  owaspGraphql: owasp("GraphQL Cheat Sheet", "https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html"),
  cwe693: cwe(693, "Protection Mechanism Failure"),
  owaspHeaders: owasp(
    "HTTP Headers Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html",
  ),
  expressStatic: {
    publisher: "Express",
    title: "Serving static files in Express",
    url: "https://expressjs.com/en/starter/static-files.html",
  } satisfies Reference,

  cwe20: cwe(20, "Improper Input Validation"),
  cwe22: cwe(22, "Improper Limitation of a Pathname to a Restricted Directory ('Path Traversal')"),
  cwe94: cwe(94, "Improper Control of Generation of Code ('Code Injection')"),
  cwe116: cwe(116, "Improper Encoding or Escaping of Output"),
  cwe117: cwe(117, "Improper Output Neutralization for Logs"),
  cwe208: cwe(208, "Observable Timing Discrepancy"),
  cwe209: cwe(209, "Generation of Error Message Containing Sensitive Information"),
  cwe319: cwe(319, "Cleartext Transmission of Sensitive Information"),
  cwe326: cwe(326, "Inadequate Encryption Strength"),
  cwe329: cwe(329, "Generation of Predictable IV with CBC Mode"),
  cwe338: cwe(338, "Use of Cryptographically Weak Pseudo-Random Number Generator (PRNG)"),
  cwe346: cwe(346, "Origin Validation Error"),
  cwe347: cwe(347, "Improper Verification of Cryptographic Signature"),
  cwe434: cwe(434, "Unrestricted Upload of File with Dangerous Type"),
  cwe502: cwe(502, "Deserialization of Untrusted Data"),
  cwe532: cwe(532, "Insertion of Sensitive Information into Log File"),
  cwe601: cwe(601, "URL Redirection to Untrusted Site ('Open Redirect')"),
  cwe611: cwe(611, "Improper Restriction of XML External Entity Reference"),
  cwe614: cwe(614, "Sensitive Cookie in HTTPS Session Without 'Secure' Attribute"),
  cwe732: cwe(732, "Incorrect Permission Assignment for Critical Resource"),
  cwe770: cwe(770, "Allocation of Resources Without Limits or Throttling"),
  cwe916: cwe(916, "Use of Password Hash With Insufficient Computational Effort"),
  cwe918: cwe(918, "Server-Side Request Forgery (SSRF)"),
  cwe922: cwe(922, "Insecure Storage of Sensitive Information"),
  cwe942: cwe(942, "Permissive Cross-domain Security Policy with Untrusted Domains"),
  cwe943: cwe(943, "Improper Neutralization of Special Elements in Data Query Logic"),
  cwe1004: cwe(1004, "Sensitive Cookie Without 'HttpOnly' Flag"),
  cwe1021: cwe(1021, "Improper Restriction of Rendered UI Layers or Frames"),
  cwe1188: cwe(1188, "Initialization of a Resource with an Insecure Default"),
  cwe1321: cwe(1321, "Improperly Controlled Modification of Object Prototype Attributes ('Prototype Pollution')"),
  cwe1333: cwe(1333, "Inefficient Regular Expression Complexity"),

  mdnCors: mdn(
    "Access-Control-Allow-Origin header",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Allow-Origin",
  ),
  mdnSetCookie: mdn(
    "Set-Cookie header",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie",
  ),
  mdnPrototypePollution: mdn(
    "JavaScript prototype pollution",
    "https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Prototype_pollution",
  ),
  mdnMathRandom: mdn(
    "Math.random()",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/random",
  ),
  mdnPostMessage: mdn(
    "Window: postMessage() method - Security concerns",
    "https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage#security_concerns",
  ),
  mdnReplaceAll: mdn(
    "String.prototype.replaceAll()",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/replaceAll",
  ),
  mdnUrlHostname: mdn("URL: hostname property", "https://developer.mozilla.org/en-US/docs/Web/API/URL/hostname"),
  mdnJavascriptUrl: mdn(
    "javascript: URLs",
    "https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/javascript",
  ),
  mdnIframeSandbox: mdn(
    "<iframe>: The Inline Frame element - sandbox",
    "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox",
  ),
  nodeVm: node("VM (executing JavaScript)", "https://nodejs.org/api/vm.html"),
  nodeChmod: node("File system - File modes", "https://nodejs.org/api/fs.html#file-modes"),
  nodeTimingSafeEqual: node(
    "Crypto - crypto.timingSafeEqual(a, b)",
    "https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b",
  ),
  owaspSsrf: owasp(
    "Server-Side Request Forgery Prevention Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html",
  ),
  owaspRedirects: owasp(
    "Unvalidated Redirects and Forwards Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html",
  ),
  owaspDeserialization: owasp(
    "Deserialization Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html",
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
  owaspHtml5Storage: owasp(
    "HTML5 Security Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html",
  ),
  owaspTls: owasp(
    "Transport Layer Security Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html",
  ),
  owaspXxe: owasp(
    "XML External Entity Prevention Cheat Sheet",
    "https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html",
  ),
  owaspPathTraversal: owasp("Path Traversal", "https://community.owasp.org/attacks/Path_Traversal"),
  owaspRedos: owasp(
    "Regular expression Denial of Service - ReDoS",
    "https://community.owasp.org/attacks/Regular_expression_Denial_of_Service_-_ReDoS",
  ),
  rfc8725: {
    publisher: "IETF",
    id: "RFC 8725",
    title: "JSON Web Token Best Current Practices",
    url: "https://www.rfc-editor.org/rfc/rfc8725.html",
  } satisfies Reference,
  rfc8996: {
    publisher: "IETF",
    id: "RFC 8996",
    title: "Deprecating TLS 1.0 and TLS 1.1",
    url: "https://www.rfc-editor.org/rfc/rfc8996.html",
  } satisfies Reference,
  electronSecurity: {
    publisher: "Electron Documentation",
    title: "Security",
    url: "https://www.electronjs.org/docs/latest/tutorial/security",
  } satisfies Reference,

  mdnIndexOf: mdn(
    "Array.prototype.indexOf() - Return value",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/indexOf#return_value",
  ),
  mdnEpsilon: mdn(
    "Number.EPSILON - Testing equality",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/EPSILON#testing_equality",
  ),
  mdnStringMethods: mdn(
    "String - Instance methods",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String#instance_methods",
  ),

  mdnEval: mdn(
    "eval() - Never use direct eval()!",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/eval#never_use_direct_eval!",
  ),
  mdnSetTimeout: mdn(
    "Window: setTimeout() method - Parameters",
    "https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout#parameters",
  ),
  mdnSetInterval: mdn(
    "Window: setInterval() method - Parameters",
    "https://developer.mozilla.org/en-US/docs/Web/API/Window/setInterval#parameters",
  ),
  mdnFunction: mdn(
    "Function() constructor - Security considerations",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Function/Function#security_considerations",
  ),
  mdnInnerHtml: mdn(
    "Element: innerHTML property - Security considerations",
    "https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML#security_considerations",
  ),
  mdnDocumentWrite: mdn(
    "Document: write() method - Security considerations",
    "https://developer.mozilla.org/en-US/docs/Web/API/Document/write#security_considerations",
  ),
  mdnInsertAdjacentHtml: mdn(
    "Element: insertAdjacentHTML() method - Security considerations",
    "https://developer.mozilla.org/en-US/docs/Web/API/Element/insertAdjacentHTML#security_considerations",
  ),
  mdnNaN: mdn(
    "NaN - Testing against NaN",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/NaN#testing_against_nan",
  ),
  mdnTypeof: mdn(
    "typeof - Description",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/typeof#description",
  ),
  mdnFinally: mdn(
    "try...catch - The finally block",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/try...catch#the_finally_block",
  ),
  mdnSwitch: mdn(
    "switch - Breaking and fall-through",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/switch#breaking_and_fall-through",
  ),
  mdnEquality: mdn(
    "Equality comparisons and sameness - Strict equality using ===",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Equality_comparisons_and_sameness#strict_equality_using",
  ),
  mdnDuplicateKeys: mdn(
    "Object initializer - Duplicate property names",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Object_initializer#duplicate_property_names",
  ),
  mdnDebugger: mdn("debugger", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/debugger"),
  mdnPromises: mdn(
    "Using promises - Chaining",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises#chaining",
  ),

  nodeExec: node(
    "Child process - child_process.exec()",
    "https://nodejs.org/api/child_process.html#child_processexeccommand-options-callback",
  ),
  nodeTlsConnect: node(
    "TLS (SSL) - tls.connect(options[, callback])",
    "https://nodejs.org/api/tls.html#tlsconnectoptions-callback",
  ),
  nodeTlsEnv: node(
    "Command-line API - NODE_TLS_REJECT_UNAUTHORIZED",
    "https://nodejs.org/api/cli.html#node_tls_reject_unauthorizedvalue",
  ),
  nodeUnhandledRejections: node(
    "Command-line API - --unhandled-rejections=mode",
    "https://nodejs.org/api/cli.html#--unhandled-rejectionsmode",
  ),
  nodeTest: node("Test runner - test([name][, options][, fn])", "https://nodejs.org/api/test.html#testname-options-fn"),
  nodeCreateHash: node(
    "Crypto - crypto.createHash()",
    "https://nodejs.org/api/crypto.html#cryptocreatehashalgorithm-options",
  ),
  nodeCreateCipheriv: node(
    "Crypto - crypto.createCipheriv()",
    "https://nodejs.org/api/crypto.html#cryptocreatecipherivalgorithm-key-iv-options",
  ),

  owaspSqli: owasp(
    "SQL Injection Prevention Cheat Sheet - Prepared statements with parameterized queries",
    "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html#defense-option-1-prepared-statements-with-parameterized-queries",
  ),
  owaspXss: owasp(
    "Cross Site Scripting Prevention Cheat Sheet - Safe sinks",
    "https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#safe-sinks",
  ),
  owaspDomXss: owasp(
    "DOM based XSS Prevention Cheat Sheet - Avoid sending untrusted data into HTML rendering methods",
    "https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html#guideline-4-avoid-sending-untrusted-data-into-html-rendering-methods",
  ),
  owaspCommandInjection: owasp(
    "OS Command Injection Defense Cheat Sheet - Primary defenses",
    "https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html#primary-defenses",
  ),
  owaspCryptoStorage: owasp(
    "Cryptographic Storage Cheat Sheet - Cipher modes",
    "https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html#cipher-modes",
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
  rfc6151: {
    publisher: "IETF",
    id: "RFC 6151",
    title: "Updated Security Considerations for the MD5 Message-Digest and the HMAC-MD5 Algorithms",
    url: "https://www.rfc-editor.org/rfc/rfc6151.html#section-2",
  } satisfies Reference,
  rfc7465: {
    publisher: "IETF",
    id: "RFC 7465",
    title: "Prohibiting RC4 Cipher Suites",
    url: "https://www.rfc-editor.org/rfc/rfc7465.html",
  } satisfies Reference,

  tsNoFallthrough: tsDocs(
    "TSConfig Reference - noFallthroughCasesInSwitch",
    "https://www.typescriptlang.org/tsconfig/#noFallthroughCasesInSwitch",
  ),
  tsNoUnusedLocals: tsDocs(
    "TSConfig Reference - noUnusedLocals",
    "https://www.typescriptlang.org/tsconfig/#noUnusedLocals",
  ),
  tsAllowUnreachable: tsDocs(
    "TSConfig Reference - allowUnreachableCode",
    "https://www.typescriptlang.org/tsconfig/#allowUnreachableCode",
  ),
  tsDeprecated: tsDocs(
    "JSDoc Reference - @deprecated",
    "https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html#deprecated",
  ),

  reactKeys: react(
    "Rendering Lists: Keeping list items in order with key",
    "learn/rendering-lists#keeping-list-items-in-order-with-key",
  ),
  reactState: react("Updating Objects in State", "learn/updating-objects-in-state"),
  reactNested: react("Preserving and Resetting State", "learn/preserving-and-resetting-state"),
  reactConditional: react(
    "Conditional Rendering: Logical AND operator (&&)",
    "learn/conditional-rendering#logical-and-operator-",
  ),
  reactContext: react(
    "useContext: Optimizing re-renders when passing objects and functions",
    "reference/react/useContext#optimizing-re-renders-when-passing-objects-and-functions",
  ),
  vitestOnly: vitest("Test API Reference: test.only", "#test-only"),
  vitestSkip: vitest("Test API Reference: test.skip", "#test-skip"),
  vitestTest: vitest("Test API Reference: test", "#test"),
  vitestExpect: vitest("expect", "expect"),
  playwrightWaiting: playwright("Page: page.waitForTimeout()", "api/class-page#page-wait-for-timeout"),
  playwrightLoadState: playwright("Page: page.waitForLoadState()", "api/class-page#page-wait-for-load-state"),
  playwrightAssertions: playwright("Assertions", "test-assertions"),
  playwrightDebug: playwright("Debugging Tests", "debug"),
  playwrightActionability: playwright("Auto-waiting: Forcing actions", "actionability#forcing-actions"),
  playwrightBest: playwright("Best Practices: Use web first assertions", "best-practices#use-web-first-assertions"),
  playwrightHandles: playwright("Handles", "handles"),
  cypressWaiting: cypress(
    "Best practices: Unnecessary Waiting",
    "app/core-concepts/best-practices#Unnecessary-Waiting",
  ),
  cypressReturned: cypress(
    "Best practices: Assigning Return Values",
    "app/core-concepts/best-practices#Assigning-Return-Values",
  ),
  cypressDebug: cypress("pause", "api/commands/pause"),
  cypressActionability: cypress("Interacting with Elements", "app/core-concepts/interacting-with-elements"),
  cypressRetry: cypress("Retry-ability", "app/core-concepts/retry-ability"),
  cypressQueue: cypress("Introduction to Cypress", "app/core-concepts/introduction-to-cypress"),
  testingDebug: testingLibrary("Debugging", "dom-testing-library/api-debugging/"),
  testingAsync: testingLibrary("Async Methods", "dom-testing-library/api-async/"),
  testingQueries: testingLibrary("About Queries: Types of Queries", "queries/about/#types-of-queries"),
  testingGone: testingLibrary("Appearance and Disappearance", "guide-disappearance/"),
  testingManual: testingLibrary("About Queries: Manual Queries", "queries/about/#manual-queries"),
  jqueryHtml: jquery("jQuery API: .html()", "https://api.jquery.com/html/"),
  jqueryAjax: jquery("jQuery API: jQuery.ajax()", "https://api.jquery.com/jQuery.ajax/"),
  jqueryProp: jquery("jQuery API: .prop()", "https://api.jquery.com/prop/"),
  jqueryUpgrade19: jquery("jQuery Core 1.9 Upgrade Guide", "https://jquery.com/upgrade-guide/1.9/"),
  jqueryUpgrade3: jquery("jQuery Core 3.0 Upgrade Guide", "https://jquery.com/upgrade-guide/3.0/"),
  jqueryUpgrade4: jquery("jQuery Core 4.0 Upgrade Guide", "https://jquery.com/upgrade-guide/4.0/"),
  jquerySelectors: jquery(
    "jQuery Learning Center: Selecting Elements",
    "https://learn.jquery.com/using-jquery-core/selecting-elements/",
  ),
  mdnCyclicImports: mdn(
    "JavaScript modules: cyclic imports",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules#cyclic_imports",
  ),
  npmDependencies: {
    publisher: "npm Docs",
    title: "package.json: dependencies",
    url: "https://docs.npmjs.com/cli/v11/configuring-npm/package-json#dependencies",
  },
} as const;
