import { createHash } from "node:crypto";
import type { RuleTexts } from "../types/rule-texts.ts";
import type { RuleTranslation } from "../types/rule-translation.ts";

/** The rules of the plugins in another language, by their ids. The plugins and the reports keep their English texts. */
export class RuleTranslations {
  private readonly byId: Readonly<Record<string, RuleTranslation>>;

  constructor(byId: Readonly<Record<string, RuleTranslation>>) {
    this.byId = byId;
  }

  /** What tells the English texts of a rule from the ones another version of its plugin gives it. */
  static fingerprint({ name, description, rationale, exceptions, params }: RuleTexts): string {
    const texts = [name, description, rationale, exceptions ?? "", ...(params ?? []).map((p) => p.description)];

    return createHash("sha256").update(JSON.stringify(texts)).digest("hex").slice(0, 16);
  }

  /** Whether the translation of a rule can be shown: there is one, made from the English texts the rule has now. */
  stateOf(rule: RuleTexts): "current" | "outdated" | "missing" {
    const translation = this.find(rule.id);

    if (translation === undefined) {
      return "missing";
    }

    return translation.source === RuleTranslations.fingerprint(rule) ? "current" : "outdated";
  }

  /** The rule with its texts translated; as it is when there is no translation, or one of other English texts. */
  of<T extends RuleTexts>(rule: T): T {
    const translation = this.find(rule.id);

    if (translation === undefined || this.stateOf(rule) !== "current") {
      return rule;
    }

    const { name, description, rationale, exceptions = rule.exceptions, params = {} } = translation;

    return {
      ...rule,
      name,
      description,
      rationale,
      ...(exceptions === undefined ? {} : { exceptions }),
      ...(rule.params === undefined
        ? {}
        : { params: rule.params.map((p) => ({ ...p, description: params[p.name] ?? p.description })) }),
    };
  }

  private find(id: string): RuleTranslation | undefined {
    return Object.hasOwn(this.byId, id) ? this.byId[id] : undefined;
  }
}
