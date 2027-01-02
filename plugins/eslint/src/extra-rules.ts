// The rules Qualis adds to the sets ESLint and typescript-eslint recommend.
import type { Linter } from "eslint";

interface ExtraRule {
  entry: Linter.RuleEntry;
  enabledByDefault: boolean;
}

export type ExtraRules = Record<string, ExtraRule>;

const on = (...options: unknown[]): ExtraRule => ({ entry: ["error", ...options], enabledByDefault: true });

/** The same, for a rule that reports too much to be on without being asked for. */
const off = (...options: unknown[]): ExtraRule => ({ ...on(...options), enabledByDefault: false });

/** Mistakes in the logic of a program. */
export const BUG_EXTRAS: ExtraRules = {
  "array-callback-return": on(),
  "consistent-return": on(),
  "no-extend-native": on(),
  "no-promise-executor-return": on(),
  "no-template-curly-in-string": on(),
  "no-unreachable-loop": on(),
  // Without the properties: an assignment to `object.field` after an `await` is reported even when nothing else sets it.
  "require-atomic-updates": on({ allowProperties: true }),
  "@typescript-eslint/require-array-sort-compare": on({ ignoreStringArrays: true }),
  "@typescript-eslint/switch-exhaustiveness-check": on({ considerDefaultExhaustiveForUnions: true }),
};

/** Code that works and is harder to read than it needs to be. */
export const MAINTAINABILITY_EXTRAS: ExtraRules = {
  "no-nested-ternary": on(),
  "@typescript-eslint/no-shadow": on(),
  "no-shadow": on(),
  "@typescript-eslint/no-empty-function": on(),
  "no-empty-function": on(),
  "@typescript-eslint/prefer-optional-chain": on(),
  "@typescript-eslint/no-magic-numbers": off({
    ignore: [-1, 0, 1, 2],
    ignoreArrayIndexes: true,
    ignoreDefaultValues: true,
    ignoreClassFieldInitialValues: true,
    ignoreEnums: true,
    ignoreNumericLiteralTypes: true,
    ignoreReadonlyClassProperties: true,
    ignoreTypeIndexes: true,
  }),
  "no-magic-numbers": off({ ignore: [-1, 0, 1, 2], ignoreArrayIndexes: true, ignoreDefaultValues: true }),
  "no-console": off(),
};

/** The rules of React about its hooks: they run on the files of the projects that use it. */
export const REACT_EXTRAS: ExtraRules = {
  "react-hooks/rules-of-hooks": on(),
  "react-hooks/exhaustive-deps": on(),
};
