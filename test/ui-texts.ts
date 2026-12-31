import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/** Finds texts for the reader written in the code of the UI and of the documentation, which belong in the dictionaries. */
export class UiTexts {
  private static readonly ROOT = path.resolve(import.meta.dirname, "..");
  private static readonly FOLDERS = [
    "packages/ui/app",
    "packages/ui/components",
    "packages/ui/lib",
    "docs/components",
    "docs/website",
  ];
  /** Attributes and properties whose value is read by a person. */
  private static readonly READ = new Set([
    "alt",
    "aria-label",
    "description",
    "heading",
    "label",
    "note",
    "placeholder",
    "spokenLabel",
    "sub",
    "subtitle",
    "text",
    "title",
  ]);
  /** The same in every language: names, commands and what a program writes. */
  private static readonly SAME = new Set([
    "CVSS",
    "Esc",
    "GitHub",
    "Qualis",
    "· Apache-2.0 ·",
    "· Qualis",
    "npx qualis analyze",
    "pnpm add -D qualis",
    "pnpm analyze",
    "qualis",
    'qualis analyze " "',
  ]);

  /** `file:line text` for every one of them. */
  static written(): string[] {
    return UiTexts.FOLDERS.flatMap((folder) => UiTexts.files(path.join(UiTexts.ROOT, folder))).flatMap((file) =>
      UiTexts.inSource(path.relative(UiTexts.ROOT, file), fs.readFileSync(file, "utf8")),
    );
  }

  static inSource(file: string, source: string): string[] {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found: string[] = [];
    const visit = (node: ts.Node) => {
      const text = UiTexts.textOf(node);

      if (text !== null && UiTexts.isRead(text)) {
        found.push(`${file}:${tree.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${text}`);
      }

      ts.forEachChild(node, visit);
    };

    visit(tree);

    return found;
  }

  /** The text of a node when a reader sees it, else null. */
  private static textOf(node: ts.Node): string | null {
    if (ts.isJsxText(node)) {
      return node.text.trim();
    }

    if (!ts.isStringLiteral(node) && !ts.isNoSubstitutionTemplateLiteral(node) && !ts.isTemplateExpression(node)) {
      return null;
    }

    const text = ts.isTemplateExpression(node)
      ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" ").trim()
      : node.text;

    return UiTexts.isShown(node) ? text : null;
  }

  /** Whether a string is a child of an element, or the value of an attribute or property that a person reads. */
  private static isShown(node: ts.Node): boolean {
    let value = node;

    while (ts.isConditionalExpression(value.parent) || UiTexts.isFallback(value)) {
      value = value.parent;
    }

    const { parent } = value;

    if (ts.isJsxExpression(parent) && !ts.isJsxAttribute(parent.parent)) {
      return true;
    }

    const holder = ts.isJsxExpression(parent) ? parent.parent : parent;

    return (ts.isJsxAttribute(holder) || ts.isPropertyAssignment(holder)) && UiTexts.READ.has(holder.name.getText());
  }

  /** The right side of `&&`, `||` and `??`, which is the value of the whole. */
  private static isFallback(node: ts.Node): boolean {
    const { parent } = node;
    const operators = [
      ts.SyntaxKind.AmpersandAmpersandToken,
      ts.SyntaxKind.BarBarToken,
      ts.SyntaxKind.QuestionQuestionToken,
    ];

    return ts.isBinaryExpression(parent) && parent.right === node && operators.includes(parent.operatorToken.kind);
  }

  private static isRead(text: string): boolean {
    // A key of the dictionary (`solution.tabNone`) is one word with a dot.
    return /\p{L}{2}/u.test(text) && !UiTexts.SAME.has(text) && !/^[a-z][\w-]*(\.[\w-]+)+$/i.test(text);
  }

  /** The sources of a folder; the `looks` files hold class names. */
  private static files(folder: string): string[] {
    return fs
      .readdirSync(folder, { recursive: true, encoding: "utf8" })
      .filter((name) => /\.tsx?$/.test(name) && !name.endsWith("-looks.ts"))
      .map((name) => path.join(folder, name));
  }
}
