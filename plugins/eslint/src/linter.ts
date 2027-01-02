import { existsSync } from "node:fs";
import path from "node:path";
import { ESLint, type Linter } from "eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";
import type { AnalyzeFileRequest, PrepareContext, RulePackAnalysis } from "@qualis/plugin-api";
import { CompilerOptionsLookup } from "./compiler-options.js";
import { findMissingDependencies } from "./dependencies.js";
import { ReactProjects } from "./react-projects.js";
import { CORE_OFF_FOR_TS, REACT_PREFIX, RULES, type WrappedRule } from "./rules.js";

/** Without its configurations, whose type ESLint does not know. */
const REACT_HOOKS: ESLint.Plugin = { rules: reactHooks.rules };

const JS_FILES = ["**/*.js", "**/*.jsx", "**/*.mjs", "**/*.cjs"];
const TS_FILES = ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.cts"];
const TS_FILE = /\.(ts|tsx|mts|cts)$/i;
const OUTSIDE_PROJECT = /project service|parserOptions\.project|was not found by the project/i;

interface EslintPackOptions {
  /** Run type-aware rules (default: when tsconfig.json exists in the project root). */
  typeChecked?: boolean;
  /**
   * Check that the dependencies the type checker needs are installed (default: true). When some are missing, the
   * rules that report values typed `any` (they would report every use of an unresolved import) are skipped.
   */
  dependencyCheck?: boolean;
}

/**
 * Type-aware rules that report values typed `any` or unresolved types: when imports cannot be resolved, every
 * value coming from them is `any`, and these rules report clean code.
 */
const ANY_SENSITIVE_RULES =
  /^@typescript-eslint\/(?:no-unsafe-.+|no-redundant-type-constituents|no-duplicate-type-constituents|no-unnecessary-type-assertion|no-unnecessary-condition|no-base-to-string|restrict-plus-operands|restrict-template-expressions)$/;

const list = (names: string[], max = 5) =>
  names.slice(0, max).join(", ") + (names.length > max ? ` and ${names.length - max} more` : "");

const entriesOf = (rules: readonly WrappedRule[]): Linter.RulesRecord =>
  Object.fromEntries(rules.map((r) => [r.eslintName, r.entry]));

/** Flat configuration enabling the given rules; without types, those that need them are left out. */
function buildConfig(baseDir: string, rules: readonly WrappedRule[], typed: boolean): Linter.Config[] {
  const enabled = rules.filter((r) => typed || !r.requiresTypeChecking);
  const shared = {
    ecmaVersion: "latest" as const,
    sourceType: "module" as const,
    globals: { ...globals.browser, ...globals.node, ...globals.es2025 },
  };

  return [
    {
      files: JS_FILES,
      languageOptions: { ...shared, parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { "react-hooks": REACT_HOOKS },
      rules: entriesOf(enabled.filter((r) => !r.typescriptOnly)),
    },
    {
      files: TS_FILES,
      languageOptions: {
        ...shared,
        parser: tseslint.parser,
        parserOptions: {
          ecmaFeatures: { jsx: true },
          ...(typed && { projectService: true, tsconfigRootDir: baseDir }),
        },
      },
      plugins: { "@typescript-eslint": tseslint.plugin, "react-hooks": REACT_HOOKS },
      rules: entriesOf(enabled.filter((r) => r.typescriptOnly || !CORE_OFF_FOR_TS.has(r.eslintName))),
    },
  ];
}

const createLinter = (baseDir: string, rules: readonly WrappedRule[], typed: boolean) =>
  new ESLint({
    cwd: baseDir,
    overrideConfigFile: true,
    overrideConfig: buildConfig(baseDir, rules, typed),
    warnIgnored: false,
    errorOnUnmatchedPattern: false,
  });

/** The rules that can run with type information: when dependencies are missing, warns and leaves out those on `any`. */
function typedRules({ baseDir, files, rules, log }: PrepareContext): readonly WrappedRule[] {
  const tsFiles = files.filter((f) => TS_FILE.test(f.path)).map((f) => f.absolutePath);
  const lookup = new CompilerOptionsLookup(baseDir);
  const missing = findMissingDependencies(baseDir, tsFiles, (file) => lookup.of(file));
  const names = [...missing.packages, ...missing.types];

  if (names.length === 0) {
    return RULES;
  }

  const wanted = new Set((rules ?? []).map((r) => r.id));
  const sensitive = new Set(RULES.filter((r) => r.requiresTypeChecking && ANY_SENSITIVE_RULES.test(r.eslintName)));
  const skipped = [...sensitive].map((r) => r.definition.id).filter((id) => wanted.has(id));
  const consequence =
    skipped.length > 0
      ? `${skipped.length} rule(s) that report any are skipped: ${list(skipped, 8)}.`
      : "the rules that report any would be wrong.";

  log.log(
    "warning",
    `The type checker cannot find ${names.length} package(s): ${list(names)}. Install the project's dependencies ` +
      `(e.g. npm ci) before the analysis. Values from these packages are typed any, so ${consequence}`,
  );

  return RULES.filter((r) => !sensitive.has(r));
}

interface LintResult {
  messages: Linter.LintMessage[];
  diagnostics: NonNullable<RulePackAnalysis["diagnostics"]>;
}

async function lintWith(linter: ESLint, { file, content }: AnalyzeFileRequest): Promise<Linter.LintMessage[]> {
  const results = await linter.lintText(content, { filePath: file.absolutePath, warnIgnored: false });

  return results[0]?.messages ?? [];
}

/** ESLint on the files of a project, with type information when there is some. */
export class ProjectLinter {
  /** With type information; undefined without a TypeScript project. */
  #typed: ESLint | undefined;
  #untyped: ESLint | undefined;
  #react: ReactProjects | undefined;

  /** The rules wanted are known only file by file: every rule runs, and the messages are filtered. */
  prepare(ctx: PrepareContext): void {
    const { baseDir, log } = ctx;
    const options = ctx.options as EslintPackOptions;
    const typeChecked = options.typeChecked ?? existsSync(path.join(baseDir, "tsconfig.json"));

    this.#untyped = createLinter(baseDir, RULES, false);
    this.#typed = undefined;
    this.#react = new ReactProjects(baseDir);

    if (typeChecked) {
      this.#typed = createLinter(baseDir, options.dependencyCheck === false ? RULES : typedRules(ctx), true);
    } else {
      log.log("info", "No tsconfig.json found: type-aware ESLint rules are skipped.");
    }
  }

  async lint(request: AnalyzeFileRequest): Promise<LintResult> {
    const { messages, diagnostics } = await this.run(request);
    const isReact = this.#react?.includes(request) ?? false;

    // A function called `use` or `useCache` is a hook only for React.
    return { messages: messages.filter((m) => isReact || !m.ruleId?.startsWith(REACT_PREFIX)), diagnostics };
  }

  private async run(request: AnalyzeFileRequest): Promise<LintResult> {
    if (!this.#untyped) {
      throw new Error("The ESLint rule pack is not prepared: the host calls prepare before analyzeFile");
    }

    if (!this.#typed || !TS_FILE.test(request.file.path)) {
      return { messages: await lintWith(this.#untyped, request), diagnostics: [] };
    }

    const messages = await lintWith(this.#typed, request);

    if (!OUTSIDE_PROJECT.test(messages.find((m) => m.fatal)?.message ?? "")) {
      return { messages, diagnostics: [] };
    }

    // The file is outside every tsconfig: lint it without type information.
    return {
      messages: await lintWith(this.#untyped, request),
      diagnostics: [{ level: "info", message: "Not part of a TypeScript project: type-aware ESLint rules skipped." }],
    };
  }

  dispose(): void {
    this.#typed = undefined;
    this.#untyped = undefined;
  }
}
