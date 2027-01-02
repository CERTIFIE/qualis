import type { Rule } from "./rule.js";
import { API } from "./rules/security/api.js";
import { swappedArguments } from "./rules/arguments.js";
import { noAsyncVoid, noBlockingAsync } from "./rules/async.js";
import { duplicateBranches, duplicateCondition, incompleteSwitch } from "./rules/branches.js";
import { skippedTest, testWithoutCheck, unfinishedCheck } from "./rules/testing.js";
import {
  functionTooLong,
  nestingTooDeep,
  nestedConditional,
  duplicateFunction,
  mergeableIf,
  booleanBranches,
  repeatedText,
  magicNumber,
} from "./rules/maintainability.js";
import { unusedPrivateMethod, unusedParameter, emptyMethod, consoleOutput } from "./rules/unused-members.js";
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
import { archivePath, missingAuthorization, overposting } from "./rules/security/actions.js";
import { fixedIv, slowRegex } from "./rules/security/encryption.js";
import {
  noClearText,
  noOpenRedirect,
  noPathTraversal,
  noReflectedXss,
  noRequestRegex,
  noSsrf,
} from "./rules/security/injection.js";
import { exposedError, insecureCookie, openCors, unrestrictedUpload } from "./rules/security/responses.js";
import {
  loggedSecret,
  logInjection,
  predictableSecret,
  timingUnsafeComparison,
  weakPasswordHash,
} from "./rules/security/secrets.js";
import { fileTooLong, functionComplexity, tooManyParameters } from "./rules/size.js";
import { dynamicSqlReview, noSqlInjection } from "./rules/sql.js";
import { overwrittenParameter, unreadCollection } from "./rules/unused-values.js";
import { crossSiteCookie, HEADER_VALUES, missingSecurityHeaders, sharedPrivatePage } from "./rules/security/headers.js";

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
  noSsrf,
  noPathTraversal,
  noOpenRedirect,
  noReflectedXss,
  noRequestRegex,
  missingAuthorization,
  overposting,
  insecureCookie,
  crossSiteCookie,
  ...HEADER_VALUES,
  sharedPrivatePage,
  missingSecurityHeaders,
  ...API,
  openCors,
  exposedError,
  unrestrictedUpload,
  archivePath,
  weakPasswordHash,
  predictableSecret,
  timingUnsafeComparison,
  loggedSecret,
  logInjection,
  fixedIv,
  noClearText,
  slowRegex,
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
  skippedTest,
  testWithoutCheck,
  unfinishedCheck,
  functionTooLong,
  nestingTooDeep,
  nestedConditional,
  duplicateFunction,
  mergeableIf,
  booleanBranches,
  repeatedText,
  magicNumber,
  unusedPrivateMethod,
  unusedParameter,
  emptyMethod,
  consoleOutput,
];
