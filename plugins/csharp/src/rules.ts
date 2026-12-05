// Rules of the C# plugin. Each group of rules lives in its own module under rules/.
import type { Rule } from "./rules/context.js";
import { noInsecureDeserializer, noWeakHash, noWeakCipher, noCertificateValidationBypass } from "./rules/crypto.js";
import { noSqlInjection, dynamicSqlReview, noHardcodedCredentials, noInsecureXmlDtd } from "./rules/injection.js";
import { noAsyncVoid, noBlockingAsync } from "./rules/async.js";
import { preserveStackOnRethrow, noCompareNaN, noEmptyCatch, noUnsafeLockTarget } from "./rules/reliability.js";
import { functionComplexity, tooManyParameters, fileTooLong } from "./rules/size.js";
import { todoComment, commentedOutCode } from "./rules/comments.js";

export { collectConstants, classifySql } from "./rules/helpers.js";
export type { SqlKind } from "./rules/helpers.js";
export type { RuleContext, Rule } from "./rules/context.js";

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
  functionComplexity,
  tooManyParameters,
  fileTooLong,
  todoComment,
  commentedOutCode,
];
