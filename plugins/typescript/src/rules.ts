import { JQUERY } from "./rules/jquery/rules.js";
import { MARKUP } from "./rules/react/accessibility.js";
import {
  directStateChange,
  indexAsKey,
  missingListKey,
  nestedComponent,
  newContextValue,
  shownZero,
} from "./rules/react/components.js";
import {
  duplicateTestName,
  focusedTest,
  skippedTest,
  testWithoutCheck,
  unfinishedCheck,
} from "./rules/testing/tests.js";
import {
  checkWithoutRetry,
  cypressAsyncTest,
  cypressReturnedValue,
  debugInTest,
  elementHandle,
  fixedWait,
  forcedAction,
  networkIdleWait,
  unawaitedAction,
} from "./rules/testing/browser.js";
import { actionInWait, queryByStructure, waitForQuery, wrongQuery } from "./rules/testing/testing-library.js";
import { swappedArguments } from "./rules/arguments.js";
import { duplicateBranches } from "./rules/branches.js";
import {
  booleanBranches,
  duplicateFunction,
  functionTooLong,
  mergeableIf,
  nestingTooDeep,
  repeatedText,
} from "./rules/maintainability.js";
import { importCycle, undeclaredPackage } from "./rules/modules.js";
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
import {
  noNosqlInjection,
  noOpenRedirect,
  noPathTraversal,
  noPrototypePollution,
  noRequestCode,
  noRequestRegex,
  noSsrf,
  noUnsafeDeserialization,
} from "./rules/security/injection.js";
import {
  exposedError,
  insecureCookie,
  noReflectedXss,
  openCors,
  unrestrictedUpload,
} from "./rules/security/responses.js";
import {
  crossSiteCookie,
  HEADER_VALUES,
  missingSecurityHeaders,
  sessionOnStaticFiles,
  sharedPrivatePage,
} from "./rules/security/headers.js";
import { API } from "./rules/security/api.js";
import { logInjection, loggedSecret } from "./rules/security/logs.js";
import {
  predictableSecret,
  storedToken,
  timingUnsafeComparison,
  unverifiedJwt,
  weakPasswordHash,
} from "./rules/security/secrets.js";
import {
  fixedIv,
  noClearText,
  noExternalEntities,
  noOldTls,
  shortRsaKey,
  slowRegex,
} from "./rules/security/encryption.js";
import {
  incompleteEscape,
  looseDomainCheck,
  openElectronWindow,
  openFrame,
  scriptUrl,
  uncheckedMessage,
} from "./rules/security/browser.js";
import { archivePath, worldWritable } from "./rules/security/files.js";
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
  noSsrf,
  noPathTraversal,
  noRequestCode,
  noNosqlInjection,
  noOpenRedirect,
  noPrototypePollution,
  noRequestRegex,
  noUnsafeDeserialization,
  noReflectedXss,
  openCors,
  insecureCookie,
  crossSiteCookie,
  ...HEADER_VALUES,
  sharedPrivatePage,
  sessionOnStaticFiles,
  missingSecurityHeaders,
  ...API,
  exposedError,
  unrestrictedUpload,
  loggedSecret,
  logInjection,
  unverifiedJwt,
  predictableSecret,
  weakPasswordHash,
  timingUnsafeComparison,
  storedToken,
  noOldTls,
  fixedIv,
  shortRsaKey,
  noClearText,
  noExternalEntities,
  slowRegex,
  uncheckedMessage,
  incompleteEscape,
  looseDomainCheck,
  scriptUrl,
  openFrame,
  openElectronWindow,
  archivePath,
  worldWritable,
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
  missingListKey,
  indexAsKey,
  directStateChange,
  nestedComponent,
  shownZero,
  newContextValue,
  ...MARKUP,
  ...JQUERY,
  focusedTest,
  skippedTest,
  testWithoutCheck,
  unfinishedCheck,
  duplicateTestName,
  fixedWait,
  networkIdleWait,
  debugInTest,
  forcedAction,
  unawaitedAction,
  checkWithoutRetry,
  elementHandle,
  cypressReturnedValue,
  cypressAsyncTest,
  wrongQuery,
  waitForQuery,
  actionInWait,
  queryByStructure,
  functionTooLong,
  nestingTooDeep,
  duplicateFunction,
  mergeableIf,
  booleanBranches,
  repeatedText,
  importCycle,
  undeclaredPackage,
];
