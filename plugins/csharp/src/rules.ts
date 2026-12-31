import type { Rule } from "./rule.js";
import { noAsyncVoid, noBlockingAsync } from "./rules/async.js";
import { cognitiveComplexity } from "./rules/cognitive.js";
import { commentedOutCode, todoComment } from "./rules/comments.js";
import { noWeakCipher, noWeakHash } from "./rules/crypto.js";
import { noCompareNaN, noEmptyCatch, noUnsafeLockTarget, preserveStackOnRethrow } from "./rules/reliability.js";
import {
  noCertificateValidationBypass,
  noHardcodedCredentials,
  noInsecureDeserializer,
  noInsecureXmlDtd,
} from "./rules/security.js";
import { fileTooLong, functionComplexity, tooManyParameters } from "./rules/size.js";
import { dynamicSqlReview, noSqlInjection } from "./rules/sql.js";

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
  cognitiveComplexity,
  functionComplexity,
  tooManyParameters,
  fileTooLong,
  todoComment,
  commentedOutCode,
];
