import type { Rule } from "./rule.js";
import { swappedArguments } from "./rules/arguments.js";
import { noAsyncVoid, noBlockingAsync } from "./rules/async.js";
import { duplicateBranches, duplicateCondition, incompleteSwitch } from "./rules/branches.js";
import { cognitiveComplexity } from "./rules/cognitive.js";
import { commentedOutCode, todoComment } from "./rules/comments.js";
import { noWeakCipher, noWeakHash } from "./rules/crypto.js";
import { singlePassLoop, wrongLoopCounter } from "./rules/loops.js";
import { floatEquality, wholeDivision } from "./rules/numbers.js";
import { identicalOperands } from "./rules/operands.js";
import { noCompareNaN, noEmptyCatch, noUnsafeLockTarget, preserveStackOnRethrow } from "./rules/reliability.js";
import { forgottenTask, taskOutlivesUsing } from "./rules/running-tasks.js";
import {
  noCertificateValidationBypass,
  noHardcodedCredentials,
  noInsecureDeserializer,
  noInsecureXmlDtd,
} from "./rules/security.js";
import { fileTooLong, functionComplexity, tooManyParameters } from "./rules/size.js";
import { dynamicSqlReview, noSqlInjection } from "./rules/sql.js";
import { overwrittenParameter, unreadCollection } from "./rules/unused-values.js";

/** The rules of the plugin, in the order of its manifest. */

export const RULES: Rule[] = [
  noInsecureDeserializer,
  noWeakHash,
  noWeakCipher,
  noCertificateValidationBypass,
  noSqlInjection,
  dynamicSqlReview,
  noHardcodedCredentials,
  noInsecureXmlDtd,
  noAsyncVoid,
  noBlockingAsync,
  preserveStackOnRethrow,
  noCompareNaN,
  noEmptyCatch,
  noUnsafeLockTarget,
  forgottenTask,
  taskOutlivesUsing,
  identicalOperands,
  duplicateBranches,
  duplicateCondition,
  incompleteSwitch,
  singlePassLoop,
  wrongLoopCounter,
  unreadCollection,
  overwrittenParameter,
  swappedArguments,
  wholeDivision,
  floatEquality,
  cognitiveComplexity,
  functionComplexity,
  tooManyParameters,
  fileTooLong,
  todoComment,
  commentedOutCode,
];
