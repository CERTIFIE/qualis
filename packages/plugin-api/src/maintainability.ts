import type { FunctionMetrics, Reference, RuleDefinition, TextRange } from "@qualis/schema";

const cwe = (id: number, title: string): Reference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html`,
});

/** What a plugin completes with its id, its languages and its examples. */
type SharedRule = Omit<RuleDefinition, "id" | "languages" | "tags" | "enabledByDefault"> &
  Partial<Pick<RuleDefinition, "tags" | "enabledByDefault">>;

/** The rules about the shape of the code that say the same in every language. */
export const MAINTAINABILITY_RULES = {
  "function-too-long": {
    name: "Functions should stay short",
    type: "code-smell",
    severity: "major",
    tags: ["size"],
    effortMinutes: 20,
    description:
      "Reports functions and methods with more than `max` lines of code (default 100), without the comments.",
    rationale:
      "A long function does several things: it is hard to read in one go, to test and to change. Parts with a name of their own say what each of them is for.",
    params: [{ name: "max", description: "Highest accepted number of lines of code.", type: "integer", default: 100 }],
    references: [cwe(1120, "Excessive Code Complexity")],
  },
  "nesting-too-deep": {
    name: "Blocks should not be nested too deep",
    type: "code-smell",
    severity: "major",
    tags: ["complexity"],
    effortMinutes: 15,
    description:
      "Reports functions and methods with more than `max` control structures (default 4) one inside the other.",
    rationale:
      "To understand the innermost line one has to remember every condition around it. An early return, or a function for the inner part, removes levels.",
    params: [{ name: "max", description: "Highest accepted number of levels.", type: "integer", default: 4 }],
    references: [cwe(1124, "Excessively Deep Nesting")],
  },
  "nested-conditional": {
    name: "Conditional expressions should not be nested",
    type: "code-smell",
    severity: "major",
    tags: ["complexity"],
    effortMinutes: 5,
    description: "Reports a `?:` inside another one.",
    rationale:
      "Which `:` belongs to which `?` has to be worked out every time. An `if` with early returns, or a table of values, can be read from top to bottom.",
    references: [cwe(1124, "Excessively Deep Nesting")],
  },
  "duplicate-function": {
    name: "Two functions should not have the same body",
    type: "code-smell",
    severity: "major",
    tags: ["duplication"],
    effortMinutes: 10,
    description:
      "Reports a function or a method with the same parameters and the same code as another one of the same class or file.",
    rationale:
      "A correction made in one is forgotten in the other. Or the second was copied to be changed, and never was.",
    exceptions: "Functions of fewer than five lines are ignored.",
    references: [cwe(1041, "Use of Redundant Code")],
  },
  "mergeable-if": {
    name: "Nested ifs that can be one should be merged",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 5,
    description: "Reports an `if` without `else` that contains only another `if` without `else`.",
    rationale: "One `if` with both conditions says the same with a level less to follow.",
    exceptions: "An `if` with a comment between the two conditions is ignored.",
    references: [cwe(1124, "Excessively Deep Nesting")],
  },
  "boolean-branches": {
    name: "A condition should be used as it is",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 2,
    description: "Reports an `if` or a `?:` that only turns a condition into `true` and `false`.",
    rationale: "The condition is already true or false: returning it, or its negation, says the same in one line.",
    references: [cwe(1164, "Irrelevant Code")],
  },
  "repeated-text": {
    name: "A text used many times should have a name",
    type: "code-smell",
    severity: "minor",
    enabledByDefault: false,
    effortMinutes: 10,
    description:
      "Reports a text of at least `length` characters (default 10) written more than `max` times (default 3) in a file.",
    rationale:
      "When the text changes, each copy has to be found, and the one that is forgotten fails without a word. A constant is written once.",
    params: [
      { name: "max", description: "Highest accepted number of copies.", type: "integer", default: 3 },
      { name: "length", description: "Shortest text that is counted.", type: "integer", default: 10 },
    ],
    references: [cwe(1106, "Insufficient Use of Symbolic Constants")],
  },
  "magic-number": {
    name: "A number should have a name that explains it",
    type: "code-smell",
    severity: "minor",
    enabledByDefault: false,
    effortMinutes: 5,
    description: "Reports numbers written in the code, other than -1, 0, 1 and 2.",
    rationale:
      "Who reads `86400` has to guess what it stands for, and who changes it has to find the other places that mean the same. A constant says both.",
    exceptions:
      "The values of constants, fields and enums, the default values of the parameters and the indexes are ignored.",
    references: [cwe(1106, "Insufficient Use of Symbolic Constants")],
  },
} satisfies Record<string, SharedRule>;

interface Measured {
  metrics: FunctionMetrics;
}

/** A piece of code that could be the copy of another. */
interface Copy<Place> {
  place: Place;
  /** What is equal between the copies. */
  key: string;
}

const isInside = (inner: TextRange, outer: TextRange) =>
  inner !== outer && inner.startLine >= outer.startLine && inner.endLine <= outer.endLine;

/** Finds what the rules of `MAINTAINABILITY_RULES` report, from what each language knows of its code. */
export class Maintainability {
  /** The fewest lines of a function that is worth comparing. */
  private static readonly COMPARED_LINES = 5;

  /** The functions with too many lines, without those that are long because of a function inside them. */
  static longFunctions<F extends Measured>(functions: readonly F[], max: number): { fn: F; message: string }[] {
    const long = functions.filter(({ metrics }) => metrics.ncloc > max);

    return long
      .filter(({ metrics }) => !long.some((other) => isInside(other.metrics.range, metrics.range)))
      .map((fn) => ({
        fn,
        message: `"${fn.metrics.name}" has ${fn.metrics.ncloc} lines of code (max ${max}). Split it.`,
      }));
  }

  /** The functions with too many levels of blocks. */
  static deepFunctions<F extends Measured>(functions: readonly F[], max: number): { fn: F; message: string }[] {
    return functions
      .filter(({ metrics }) => metrics.maxNestingDepth > max)
      .map((fn) => ({
        fn,
        message: `"${fn.metrics.name}" has ${fn.metrics.maxNestingDepth} levels of blocks (max ${max}).`,
      }));
  }

  /** The functions whose key, which holds their parameters and their code, is the one of an earlier function. */
  static sameFunctions<F extends Measured>(functions: readonly F[], keyOf: (fn: F) => string) {
    const first = new Map<string, F>();

    return functions
      .filter(({ metrics }) => metrics.ncloc >= Maintainability.COMPARED_LINES)
      .flatMap((fn) => {
        const key = keyOf(fn);
        const earlier = first.get(key);

        if (!earlier) {
          first.set(key, fn);

          return [];
        }

        const { name, range } = earlier.metrics;

        return [{ fn, message: `This has the same code as "${name}", at line ${range.startLine}.` }];
      });
  }

  /** The texts written too many times, at the first place of each. */
  static repeatedTexts<Place>(texts: readonly Copy<Place>[], { max, length }: { max: number; length: number }) {
    const places = new Map<string, Place[]>();

    for (const { key, place } of texts.filter((text) => text.key.trim().length >= length)) {
      places.set(key, [...(places.get(key) ?? []), place]);
    }

    return [...places.values()]
      .filter((copies) => copies.length > max)
      .flatMap((copies) =>
        copies.slice(0, 1).map((place) => ({
          place,
          message: `This text is written ${copies.length} times in the file; give it a name.`,
        })),
      );
  }
}
