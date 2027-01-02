import ts from "typescript";
import { Credentials } from "@qualis/plugin-api";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";
import { isAssignment, propertyNameText, simpleName, stringValue } from "./expressions.js";

/** A name and the value the code gives it. */
interface NamedValue {
  name: string | undefined;
  value: ts.Expression | undefined;
}

function namedValue(node: ts.Node): NamedValue | undefined {
  if ((ts.isVariableDeclaration(node) || ts.isParameter(node)) && ts.isIdentifier(node.name)) {
    return { name: node.name.text, value: node.initializer };
  }

  if (ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node)) {
    return { name: propertyNameText(node.name), value: node.initializer };
  }

  return isAssignment(node) ? { name: simpleName(node.left), value: node.right } : undefined;
}

function isCredential(name: string, value: ts.Expression): boolean {
  const text = Credentials.isCredentialName(name) ? stringValue(skipParens(value)) : undefined;

  return text !== undefined && Credentials.looksLikeSecret(name, text);
}

export const noHardcodedCredentials: Rule = {
  definition: {
    id: "typescript:no-hardcoded-credentials",
    name: "Passwords and keys should not be written in the code",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["secrets", "cwe-798"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports string literals of at least four characters, without spaces, assigned to variables, properties or parameters whose name ends with password, passwd, pwd, secret, apiKey, accessKey, accessToken, authToken, privateKey or clientSecret.",
    rationale:
      "Credentials written in source code are visible to everyone with access to the repository, its history and the build artifacts, and cannot be rotated without a release. MITRE CWE-798 recommends storing passwords, keys and other credentials outside of the code; OWASP classifies hard-coded passwords as a vulnerability.",
    exceptions: `Values containing spaces (labels, messages), placeholders (\`...\`, \`***\`, \`<password>\`, \`\${PASSWORD}\`) and values equal to the name itself in another casing (\`resetPassword: "reset-password"\`) are ignored. Test fixtures can be suppressed with a \`qualis-ignore-file typescript:no-hardcoded-credentials\` comment.`,
    noncompliantExample: 'const dbPassword = "S3cr3t!2024";',
    compliantExample: "const dbPassword = process.env.DB_PASSWORD;",
    references: [REF.cwe798, REF.owaspHardcodedPassword],
  },
  visit(node, ctx) {
    const { name, value } = namedValue(node) ?? {};

    if (name && value && isCredential(name, value)) {
      ctx.report(value, `Do not hard-code the value of "${name}"; load it from the environment or a secret store.`);
    }
  },
};
