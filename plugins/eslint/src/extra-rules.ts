// The rules Qualis adds to the sets ESLint and typescript-eslint recommend.
import type { Linter } from "eslint";

interface ExtraRule {
  entry: Linter.RuleEntry;
  enabledByDefault: boolean;
}

export type ExtraRules = Record<string, ExtraRule>;

const on = (...options: unknown[]): ExtraRule => ({ entry: ["error", ...options], enabledByDefault: true });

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
