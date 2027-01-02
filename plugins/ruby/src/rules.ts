import { API } from "./rules/rails/api.js";
import type { Rule } from "./rule.js";
import { swappedArguments } from "./rules/arguments.js";
import { noCommandInjection, noDebugger, noEval } from "./rules/code-execution.js";
import { commentedOutCode, todoComment } from "./rules/comments.js";
import { MARKUP } from "./rules/accessibility.js";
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
import { globalVariable, classVariable, methodMissingAlone } from "./rules/shared-state.js";
import { cognitiveComplexity, fileTooLong, functionComplexity, tooManyParameters } from "./rules/complexity.js";
import { railsMissingAuthorization, railsUnrestrictedUpload } from "./rules/rails/access.js";
import { railsAnchoredFormat, railsNoSkippedValidations } from "./rules/rails/models.js";
import {
  railsNoCsrfBypass,
  railsNoDynamicRender,
  railsNoMassAssignment,
  railsNoOpenRedirect,
  railsNoPathTraversal,
  railsNoUnsafeReflection,
} from "./rules/rails/requests.js";
import { railsNoDisabledSsl, railsUseTimeZone } from "./rules/rails/settings.js";
import { railsDynamicSqlReview, railsNoSqlInjection } from "./rules/rails/sql.js";
import { railsNoUnescapedOutput } from "./rules/rails/views.js";
import { noCompareNaN, noEmptyRescue, noRescueException, noReturnInEnsure } from "./rules/reliability.js";
import { unlimitedRetry } from "./rules/retries.js";
import {
  noCertificateValidationBypass,
  noHardcodedCredentials,
  noUnsafeDeserialization,
  noWeakCipher,
  noWeakHash,
} from "./rules/security.js";
import { noClearText, noRequestRegex, noSsrf, slowRegex } from "./rules/security/addresses.js";
import { exposedError, insecureCookie, openCors } from "./rules/security/answers.js";
import {
  archivePath,
  fixedIv,
  noExternalEntities,
  noOldTls,
  shortRsaKey,
  worldWritable,
} from "./rules/security/encryption.js";
import {
  loggedSecret,
  logInjection,
  predictableSecret,
  timingUnsafeComparison,
  unverifiedJwt,
  weakPasswordHash,
} from "./rules/security/secrets.js";
import { duplicateTestName, focusedTest, skippedTest, testWithoutCheck, unfinishedCheck } from "./rules/testing.js";
import { ignoredResult, unreadCollection } from "./rules/unused-values.js";
import { crossSiteCookie, HEADER_VALUES, sharedPrivatePage } from "./rules/security/headers.js";

/** The rules about the language: they run on every Ruby file. */
const RUBY_RULES: Rule[] = [
  noEval,
  noCommandInjection,
  noUnsafeDeserialization,
  noWeakHash,
  noWeakCipher,
  noCertificateValidationBypass,
  noHardcodedCredentials,
  noSsrf,
  noRequestRegex,
  noExternalEntities,
  archivePath,
  unverifiedJwt,
  insecureCookie,
  crossSiteCookie,
  ...HEADER_VALUES,
  sharedPrivatePage,
  openCors,
  exposedError,
  weakPasswordHash,
  predictableSecret,
  timingUnsafeComparison,
  loggedSecret,
  logInjection,
  noOldTls,
  fixedIv,
  shortRsaKey,
  noClearText,
  slowRegex,
  worldWritable,
  noDebugger,
  noRescueException,
  noEmptyRescue,
  noReturnInEnsure,
  noCompareNaN,
  unlimitedRetry,
  ignoredResult,
  unreadCollection,
  swappedArguments,
  cognitiveComplexity,
  functionComplexity,
  tooManyParameters,
  fileTooLong,
  todoComment,
  commentedOutCode,
  ...MARKUP,
  focusedTest,
  skippedTest,
  testWithoutCheck,
  unfinishedCheck,
  duplicateTestName,
  functionTooLong,
  nestingTooDeep,
  nestedConditional,
  duplicateFunction,
  mergeableIf,
  booleanBranches,
  repeatedText,
  magicNumber,
  globalVariable,
  classVariable,
  methodMissingAlone,
];

/** The rules about Ruby on Rails: they run on the files of the projects that use it. */
export const RAILS_RULES: Rule[] = [
  railsNoSqlInjection,
  railsDynamicSqlReview,
  railsNoMassAssignment,
  railsNoOpenRedirect,
  railsNoDynamicRender,
  railsNoUnsafeReflection,
  railsNoPathTraversal,
  railsNoCsrfBypass,
  railsNoUnescapedOutput,
  railsMissingAuthorization,
  railsUnrestrictedUpload,
  ...API,
  railsAnchoredFormat,
  railsNoDisabledSsl,
  railsNoSkippedValidations,
  railsUseTimeZone,
];

/** The rules of the plugin, in the order of its manifest. */
export const RULES: Rule[] = [...RUBY_RULES, ...RAILS_RULES];
