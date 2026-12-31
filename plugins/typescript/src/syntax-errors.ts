import type ts from "typescript";

/** A parsed file as the compiler makes it: its public types do not declare the list of the errors found. */
type ParsedFile = ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] };

const isParsedFile = (sf: ts.SourceFile): sf is ParsedFile => "parseDiagnostics" in sf;

/**
 * The syntax errors of a file in the order the parser found them. `program.getSyntacticDiagnostics` sorts them, leaves
 * out the repeated ones and, in JavaScript files, adds the uses of TypeScript syntax.
 */
export const syntaxErrors = (sf: ts.SourceFile): readonly ts.Diagnostic[] =>
  isParsedFile(sf) ? sf.parseDiagnostics : [];
