// What Qualis adds to what RuboCop says about its cops.
import type { Reference } from "@qualis/plugin-api";

const names = (department: string, list: string): string[] =>
  list
    .trim()
    .split(/\s+/)
    .map((name) => `${department}/${name}`);

/** The cops of `Lint` that describe maintainability rather than a defect. */
export const LINT_SMELLS = new Set(
  names(
    "Lint",
    `AmbiguousBlockAssociation AmbiguousOperator AmbiguousOperatorPrecedence AmbiguousRange AmbiguousRegexpLiteral
    AssignmentInCondition BigDecimalNew ConstantDefinitionInBlock ConstantResolution
    DeprecatedClassMethods DeprecatedConstants DeprecatedOpenSSLConstant DisjunctiveAssignmentInConstructor
    DuplicateBranch DuplicateMagicComment DuplicateRegexpCharacterClassElement DuplicateRequire DuplicateSetElement
    ElseLayout EmptyBlock EmptyClass EmptyConditionalBody EmptyEnsure EmptyExpression EmptyFile EmptyInPattern
    EmptyInterpolation EmptyWhen ErbNewArguments HashCompareByIdentity HashNewWithKeywordArgumentsAsDefault
    HeredocMethodCallPosition IdentityComparison ImplicitStringConcatenation InheritException
    LambdaWithoutLiteralBlock LiteralInInterpolation Loop MissingCopEnableDirective NestedMethodDefinition
    NumberConversion ParenthesesAsGroupedExpression RedundantCopEnableDirective RedundantDirGlobSort
    RedundantRegexpQuantifiers RedundantRequireStatement RedundantSafeNavigation RedundantSplatExpansion
    RedundantStringCoercion RedundantTypeConversion RedundantWithIndex RedundantWithObject RequireParentheses
    RequireRangeParentheses ScriptPermission SendWithMixinArgument ShadowingOuterLocalVariable SymbolConversion
    TripleQuotes UnderscorePrefixedVariableName UnescapedBracketInRegexp UnifiedInteger UnusedBlockArgument
    UnusedMethodArgument UriEscapeUnescape UriRegexp UselessAccessModifier UselessAssignment UselessConstantScoping
    UselessDefaultValueArgument UselessElseWithoutRescue UselessMethodDefinition UselessNumericOperation UselessRescue
    UselessRuby2Keywords UselessTimes`,
  ),
);

/** The cops of `Rails` that find a defect. */
export const RAILS_BUGS = new Set(
  names(
    "Rails",
    `ActionControllerFlashBeforeRender ActiveRecordOverride AddColumnIndex AfterCommitOverride
    AttributeDefaultBlockValue DangerousColumnNames Date DeprecatedActiveModelErrorsMethods DuplicateAssociation
    DurationArithmetic EnumUniqueness I18nLocaleAssignment IgnoredColumnsAssignment IgnoredSkipActionFilterOption
    LexicallyScopedActionFilter NotNullColumn RelativeDateConstant ReversibleMigration
    ReversibleMigrationMethodDefinition SaveBang ScopeArgs TimeZone TimeZoneAssignment TransactionExitStatement
    UniqueValidationWithoutIndex UnknownEnv UnusedRenderContent WhereNotWithMultipleConditions`,
  ),
);

/** The cops of `Rails` about the code of the tests. */
export const TEST_COPS = new Set(
  names(
    "Rails",
    `ActionControllerTestCase AssertNot FreezeTime HttpPositionalArguments RedundantTravelBack RefuteMethods
    ResponseParsedBody`,
  ),
);

export const VULNERABILITIES = new Set([
  "Lint/Debugger",
  "Rails/LinkToBlank",
  "Security/Eval",
  "Security/IoMethods",
  "Security/JSONLoad",
  "Security/MarshalLoad",
  "Security/Open",
  "Security/YAMLLoad",
]);

/** The vulnerabilities that give control of the machine. */
export const CRITICAL = new Set(["Security/Eval", "Security/Open"]);

type Overlap = {
  rule: string;
  /** The Qualis rule also reads the ERB templates, which RuboCop does not: the cop cannot replace it. */
  templates?: boolean;
};

/** The rule of `@qualis/plugin-ruby` that detects the same problem. */
export const OVERLAPS: Readonly<Record<string, Overlap>> = {
  "Lint/Debugger": { rule: "ruby:no-debugger", templates: true },
  "Lint/EnsureReturn": { rule: "ruby:no-return-in-ensure" },
  "Lint/RescueException": { rule: "ruby:no-rescue-exception" },
  "Lint/SuppressedException": { rule: "ruby:no-empty-rescue" },
  "Rails/Date": { rule: "ruby:rails-use-time-zone" },
  "Rails/OutputSafety": { rule: "ruby:rails-no-unescaped-output", templates: true },
  "Rails/SkipsModelValidations": { rule: "ruby:rails-no-skipped-validations" },
  "Rails/TimeZone": { rule: "ruby:rails-use-time-zone" },
  "Security/Eval": { rule: "ruby:no-eval" },
  "Security/MarshalLoad": { rule: "ruby:no-unsafe-deserialization" },
  "Security/YAMLLoad": { rule: "ruby:no-unsafe-deserialization" },
};

type CweReference = Reference & { id: string };

const cwe = (id: number, title: string): CweReference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html`,
});

const COMMAND = cwe(78, "Improper Neutralization of Special Elements used in an OS Command ('OS Command Injection')");
const DESERIALIZATION = cwe(502, "Deserialization of Untrusted Data");

/** The weakness a cop finds. */
export const CWE: Readonly<Record<string, CweReference>> = {
  "Lint/Debugger": cwe(489, "Active Debug Code"),
  "Lint/RescueException": cwe(396, "Declaration of Catch for Generic Exception"),
  "Lint/SuppressedException": cwe(390, "Detection of Error Condition Without Action"),
  "Lint/UnreachableCode": cwe(561, "Dead Code"),
  "Lint/UselessAssignment": cwe(563, "Assignment to Variable without Use"),
  "Rails/LinkToBlank": cwe(1022, "Use of Web Link to Untrusted Target with window.opener Access"),
  "Rails/OutputSafety": cwe(79, "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')"),
  "Security/Eval": cwe(95, "Improper Neutralization of Directives in Dynamically Evaluated Code ('Eval Injection')"),
  "Security/IoMethods": COMMAND,
  "Security/JSONLoad": DESERIALIZATION,
  "Security/MarshalLoad": DESERIALIZATION,
  "Security/Open": COMMAND,
  "Security/YAMLLoad": DESERIALIZATION,
};
