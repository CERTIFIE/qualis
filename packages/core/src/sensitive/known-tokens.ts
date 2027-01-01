import { Placeholders } from "./placeholders.js";
import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";
import type { TokenFormat } from "./token-format.js";

/**
 * Keys and tokens whose format says which service issued them. The patterns set a minimum length and no maximum where
 * the service may lengthen its tokens (GitHub did for `ghs_` in 2026).
 */
export class KnownTokens implements SensitiveDetector {
  private static readonly FORMATS: readonly TokenFormat[] = [
    { what: "AWS access key", pattern: /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16}\b/g },
    { what: "GitHub token", pattern: /\bgh[pour]_[A-Za-z0-9]{36,255}\b/g },
    { what: "GitHub app token", pattern: /\bghs_[\w.-]{36,2048}/g },
    { what: "GitHub token", pattern: /\bgithub_pat_\w{60,255}\b/g },
    { what: "GitLab token", pattern: /\bgl(?:pat|dt|rt|ptt|cbt|oas|soat|ft)-[\w.-]{20,300}/g },
    { what: "Slack token", pattern: /\bxox[abeoprs]-[A-Za-z0-9-]{20,300}/g },
    { what: "Slack app token", pattern: /\bxapp-\d-[A-Za-z0-9-]{20,300}/g },
    { what: "Slack webhook", pattern: /\bhooks\.slack\.com\/(?:services|workflows)\/[A-Za-z0-9/]{40,200}/g },
    { what: "Stripe live key", pattern: /\b[sr]k_live_[A-Za-z0-9]{16,255}\b/g },
    { what: "Google API key", pattern: /\bAIza[\w-]{35}(?![\w-])/g },
    { what: "Google OAuth client secret", pattern: /\bGOCSPX-[\w-]{28}(?![\w-])/g },
    { what: "OpenAI key", pattern: /\bsk-(?:[\w-]{1,200})?T3BlbkFJ[\w-]{20,200}/g },
    { what: "Anthropic key", pattern: /\bsk-ant-[a-z]{2,12}\d{2}-[\w-]{60,200}/g },
    { what: "Hugging Face token", pattern: /\bhf_[A-Za-z0-9]{34,100}\b/g },
    { what: "npm token", pattern: /\bnpm_[A-Za-z0-9]{36}\b/g },
    { what: "PyPI token", pattern: /\bpypi-AgE[\w-]{50,1000}/g },
    { what: "SendGrid key", pattern: /\bSG\.[\w-]{22}\.[\w-]{43}(?![\w-])/g },
    { what: "Shopify token", pattern: /\bshp(?:at|ca|pa|ss)_[a-fA-F0-9]{32}\b/g },
    { what: "DigitalOcean token", pattern: /\bdo[opr]_v1_[a-f0-9]{64}\b/g },
    { what: "Databricks token", pattern: /\bdapi[a-f0-9]{32}(?:-\d)?\b/g },
    { what: "Telegram bot token", pattern: /\b\d{8,10}:AA[\w-]{33}(?![\w-])/g },
    { what: "Azure storage key", pattern: /\bAccountKey=[A-Za-z0-9+/]{86}==/g },
    { what: "age secret key", pattern: /\bAGE-SECRET-KEY-1[A-Z0-9]{58}\b/g },
  ];

  find({ text }: SensitiveFile): SensitiveFinding[] {
    return KnownTokens.FORMATS.flatMap(({ what, pattern }) =>
      [...text.matchAll(pattern)]
        .filter(([value]) => !Placeholders.isExampleToken(value))
        .map((match) => ({ rule: "api-token", what, start: match.index, end: match.index + match[0].length })),
    );
  }
}
