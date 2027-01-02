import type { RuleDefinition } from "@qualis/plugin-api";
import { LANGUAGES } from "./context.js";

type Given = Omit<RuleDefinition, "id" | "languages" | "enabledByDefault" | "tags"> &
  Partial<Pick<RuleDefinition, "enabledByDefault" | "tags">>;

/** A definition with what most rules share: both languages, on by default, and a tag for each CWE it cites. */
export function define(id: string, { tags = [], enabledByDefault = true, ...given }: Given): RuleDefinition {
  const weaknesses = given.references.flatMap((ref) => (ref.id?.startsWith("CWE-") ? [ref.id.toLowerCase()] : []));

  return {
    ...given,
    id: `typescript:${id}`,
    languages: LANGUAGES,
    tags: [...tags, ...weaknesses],
    enabledByDefault,
  };
}
