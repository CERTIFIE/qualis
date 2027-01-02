import { swappedArguments } from "./rules/arguments.js";
import { duplicateBranches } from "./rules/branches.js";
import { cognitiveComplexityRule } from "./rules/cognitive.js";
import { noEval, noImpliedEval, noOsCommandInjection } from "./rules/code-execution.js";
import { commentedOutCode, todoComment } from "./rules/comments.js";
import { noCompareNaN, noCondAssign, noSelfCompare, strictEquality, validTypeof } from "./rules/comparisons.js";
import type { Rule } from "./rules/context.js";
import { noEmptyCatch, noFallthrough, noUnreachable, noUnsafeFinally } from "./rules/control-flow.js";
import { noHardcodedCredentials } from "./rules/credentials.js";
import { noTlsVerificationDisabled, noWeakCipher, noWeakHash } from "./rules/crypto.js";
import { noDebugger } from "./rules/debug.js";
import { deprecatedApi, unusedDeclaration } from "./rules/declarations.js";
import { noDupeKeys, noDuplicateCase } from "./rules/duplicates.js";
import { dangerousHtmlReview, noUnsafeHtmlSink } from "./rules/html.js";
import { wrongLoopCounter } from "./rules/loops.js";
import { boundaryComparison, floatEquality, identicalOperands } from "./rules/operands.js";
import { noFloatingPromises } from "./rules/promises.js";
import { fileTooLong, functionComplexity, tooManyParameters } from "./rules/size.js";
import { dynamicSqlReview, noSqlInjection } from "./rules/sql.js";
import { unstoppedTimer } from "./rules/timers.js";
import { ignoredResult, overwrittenParameter, unreadCollection } from "./rules/unused-values.js";

/** Every rule of the plugin, in the order the issues of a node are reported. */
export const RULES: Rule[] = [
  noEval,
  noImpliedEval,
  noOsCommandInjection,
  noTlsVerificationDisabled,
  noWeakHash,
  noWeakCipher,
  noHardcodedCredentials,
  noSqlInjection,
  dynamicSqlReview,
  noUnsafeHtmlSink,
  dangerousHtmlReview,
  noDebugger,

  noCompareNaN,
  validTypeof,
  noSelfCompare,
  noUnsafeFinally,
  noFallthrough,
  noDuplicateCase,
  noDupeKeys,
  noUnreachable,
  noCondAssign,
  noEmptyCatch,
  noFloatingPromises,
  identicalOperands,
  boundaryComparison,
  floatEquality,
  duplicateBranches,
  wrongLoopCounter,
  ignoredResult,
  unreadCollection,
  overwrittenParameter,
  swappedArguments,
  unstoppedTimer,

  cognitiveComplexityRule,
  functionComplexity,
  tooManyParameters,
  fileTooLong,
  todoComment,
  commentedOutCode,
  unusedDeclaration,
  deprecatedApi,
  strictEquality,
];
