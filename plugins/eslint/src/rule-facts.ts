// What Qualis adds to what ESLint says about its rules. A rule is named by its key: its ESLint name, with the prefix
// `ts-` in place of `@typescript-eslint/`.
import type { Reference } from "@qualis/plugin-api";

type CweReference = Reference & { id: string };

const cwe = (id: number, title: string): CweReference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html`,
});

/** The weaknesses a rule finds. */
export const CWE: Record<string, CweReference[]> = {
  "no-eval": [cwe(95, "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')")],
  "no-implied-eval": [
    cwe(95, "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')"),
  ],
  "no-new-func": [cwe(95, "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')")],
  "ts-no-implied-eval": [
    cwe(95, "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')"),
  ],
  "no-unsafe-finally": [cwe(584, "Return Inside Finally Block")],
  "no-unreachable": [cwe(561, "Dead Code")],
  "no-cond-assign": [cwe(481, "Assigning instead of Comparing")],
  "no-fallthrough": [cwe(484, "Omitted Break Statement in Switch")],
  "no-dupe-keys": [cwe(563, "Assignment to Variable without Use")],
  "no-unused-vars": [cwe(563, "Assignment to Variable without Use")],
  "ts-no-unused-vars": [cwe(563, "Assignment to Variable without Use")],
  "use-isnan": [cwe(570, "Expression is Always False")],
  "valid-typeof": [cwe(570, "Expression is Always False")],
  "no-self-compare": [cwe(570, "Expression is Always False")],
  "no-debugger": [cwe(489, "Active Debug Code")],
  "ts-no-floating-promises": [cwe(755, "Improper Handling of Exceptional Conditions")],
};

export const VULNERABILITIES = new Set(["no-eval", "no-implied-eval", "no-new-func", "ts-no-implied-eval"]);

/** Problem rules that describe maintainability rather than a defect. */
export const SMELL_PROBLEMS =
  /^(ts-)?no-unused-vars$|^ts-no-unsafe-|^ts-no-explicit-any$|^ts-no-redundant-type-constituents$|^ts-no-unnecessary-type-assertion$/;

/** Rules that say nothing about tests, which write on purpose the texts they look for. */
export const PRODUCTION_ONLY = new Set(["no-template-curly-in-string"]);

/** Suggestions that find a defect: with a missing dependency the effect works on old values. */
export const BUGS = new Set(["react-hooks-exhaustive-deps"]);

/** The page of a rule when the one its project names is not its documentation. */
export const DOCUMENTED_AT: Record<string, string> = {
  "react-hooks-exhaustive-deps": "https://react.dev/reference/eslint-plugin-react-hooks/lints/exhaustive-deps",
};

/** ESLint rules equivalent to rules of the Qualis TypeScript plugin. */
export const EQUIVALENT: Record<string, string> = {
  "no-eval": "typescript:no-eval",
  "no-implied-eval": "typescript:no-implied-eval",
  "no-new-func": "typescript:no-implied-eval",
  "ts-no-implied-eval": "typescript:no-implied-eval",
  "use-isnan": "typescript:no-compare-nan",
  "valid-typeof": "typescript:valid-typeof",
  "no-self-compare": "typescript:no-self-compare",
  "no-unsafe-finally": "typescript:no-unsafe-finally",
  "no-fallthrough": "typescript:no-fallthrough",
  "no-duplicate-case": "typescript:no-duplicate-case",
  "no-dupe-keys": "typescript:no-dupe-keys",
  "no-unreachable": "typescript:no-unreachable",
  "no-cond-assign": "typescript:no-cond-assign",
  "no-debugger": "typescript:no-debugger",
  "no-empty": "typescript:no-empty-catch",
  "no-unused-vars": "typescript:unused-declaration",
  "ts-no-unused-vars": "typescript:unused-declaration",
  "ts-no-floating-promises": "typescript:no-floating-promises",
  "ts-no-deprecated": "typescript:deprecated-api",
};

/** Overlapping rules that cover only part of their Qualis equivalent: never supersede. */
export const PARTIAL = new Set(["no-new-func"]);
