// The files a program writes: where they go and who can change them.
import ts from "typescript";
import { REF } from "../../references.js";
import { resolveCallee } from "../callees.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { propertyNameText, simpleName } from "../expressions.js";
import { containsNode } from "../values.js";
import { numberOf } from "./options.js";
import { bare } from "./request.js";

const WRITERS = /^(writeFile|appendFile|mkdir|outputFile)(Sync)?$|^createWriteStream$/;
const ENTRY = /^(e|entry|header|.*(Entry|Header))$/;
const ENTRY_PATHS = new Set(["path", "name", "fileName", "filename", "entryName"]);

/** `entry.path`, `header.name`: the name a file has inside an archive. */
const isEntryPath = (node: ts.Node) =>
  ts.isPropertyAccessExpression(node) &&
  ENTRY_PATHS.has(node.name.text) &&
  (ENTRY.test(simpleName(bare(node.expression)) ?? "") || node.name.text === "entryName");

/** What a function does when it looks at where a path goes before writing. */
const CHECKS = /^(startsWith|basename|relative|isSubPath|isInside|includes)$/;

const looksAtPath = (node: ts.Node) =>
  containsNode(
    ts.findAncestor(node, ts.isFunctionLike) ?? node.getSourceFile(),
    (n) => ts.isIdentifier(n) && CHECKS.test(n.text),
  );

/** The path a call writes: a name of an entry, also through a variable of the function. */
function writesEntry(path: ts.Expression): boolean {
  if (containsNode(path, isEntryPath)) {
    return true;
  }

  const e = bare(path);
  const scope = ts.findAncestor(path, ts.isFunctionLike);

  return (
    ts.isIdentifier(e) &&
    scope !== undefined &&
    containsNode(
      scope,
      (n) =>
        ts.isVariableDeclaration(n) &&
        n.name.getText() === e.text &&
        n.initializer !== undefined &&
        containsNode(n.initializer, isEntryPath),
    )
  );
}

export const archivePath: Rule = {
  definition: define("archive-path", {
    name: "The paths of an archive should be checked before writing",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description: "Reports files written with the name of an entry of an archive in a function that does not check it.",
    rationale:
      "An entry called `../../.ssh/authorized_keys` leaves the folder and replaces a file of the machine (CWE-22). Resolve the path and check that it starts with the folder.",
    noncompliantExample:
      "import fs from 'node:fs';\nimport path from 'node:path';\nfor (const entry of zip) { fs.writeFileSync(path.join('out', entry.path), entry.data); }",
    compliantExample:
      "import fs from 'node:fs';\nimport path from 'node:path';\nfor (const entry of zip) { const file = path.resolve('out', entry.path); if (file.startsWith(root)) { fs.writeFileSync(file, entry.data); } }",
    references: [REF.owaspPathTraversal, REF.cwe22],
  }),
  visit(node, ctx) {
    const target = ts.isCallExpression(node) ? resolveCallee(node.expression, ctx) : undefined;
    const path = ts.isCallExpression(node) ? node.arguments[0] : undefined;

    if (!path || !target || !/^(fs|fs\/promises|fs-extra)$/.test(target.module) || !WRITERS.test(target.member)) {
      return;
    }

    if (writesEntry(path) && !looksAtPath(node)) {
      ctx.report(path, "An entry can have a path such as ../../file; check that this one stays in the folder.");
    }
  },
};

/** The bit that lets everybody on the machine write. */
const WRITE_FOR_ALL = 0o002;

/** The permissions a call or an option gives. */
function modeOf(node: ts.Node, ctx: RuleContext): ts.Expression | undefined {
  if (ts.isPropertyAssignment(node)) {
    return propertyNameText(node.name) === "mode" ? node.initializer : undefined;
  }

  const name = ts.isCallExpression(node) ? resolveCallee(node.expression, ctx)?.member : undefined;

  return ts.isCallExpression(node) && /^[fl]?chmod(Sync)?$/.test(name ?? "") ? node.arguments[1] : undefined;
}

/** A mode written as a number in base 8, or as a text. */
function valueOf(mode: ts.Expression, ctx: RuleContext): number | undefined {
  const isOctal = ts.isNumericLiteral(mode) && /^0o/i.test(mode.getText(ctx.sf));

  if (ts.isStringLiteralLike(mode) && /^0?[0-7]{3}$/.test(mode.text)) {
    return Number.parseInt(mode.text, 8);
  }

  return isOctal ? numberOf(mode) : undefined;
}

export const worldWritable: Rule = {
  definition: define("world-writable", {
    name: "Files should not be writable by everybody",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description: "Reports permissions such as `0o777` and `0o666`, which let every user of the machine write.",
    rationale:
      "Any account or program of the machine can change the file, and what reads or runs it afterwards (CWE-732). Give the permission only to the owner: `0o600`, `0o700`.",
    noncompliantExample: "import fs from 'node:fs';\nfs.chmodSync('run.sh', 0o777);",
    compliantExample: "import fs from 'node:fs';\nfs.chmodSync('run.sh', 0o700);",
    references: [REF.nodeChmod, REF.cwe732],
  }),
  visit(node, ctx) {
    const mode = modeOf(node, ctx);
    const value = mode && valueOf(mode, ctx);

    if (mode && value !== undefined && (value & WRITE_FOR_ALL) !== 0) {
      ctx.report(mode, "Everybody on the machine can change this file; leave the writing to its owner.");
    }
  },
};
