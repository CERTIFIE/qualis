import type { Node } from "web-tree-sitter";
import {
  RuleRunner,
  Suppressions,
  type AnalyzeFileRequest,
  type PluginDiagnostic,
  type PluginIssue,
} from "@qualis/plugin-api";
import type { Rule, RuleContext } from "./rule.js";
import { RULES } from "./rules.js";
import { collectConstants, collectHeredocs } from "./rules/expressions.js";
import { rangeOf, walk } from "./syntax.js";

type Shared = Omit<RuleContext, "params" | "path" | "constants" | "heredocs" | "report">;
type Reported = { issues: PluginIssue[]; diagnostics: PluginDiagnostic[] };

/** Runs the enabled rules that are about the language of a file. */
export function runRules(root: Node, { file, rules }: AnalyzeFileRequest, shared: Shared): Reported {
  const suppressions = Suppressions.parse(shared.comments);
  const issues: PluginIssue[] = [];
  const heredocs = collectHeredocs(root);
  const constants = collectConstants(root, heredocs);
  const context = (rule: Rule, params: RuleContext["params"]): RuleContext => ({
    ...shared,
    params,
    path: file.path,
    constants,
    heredocs,
    report(target, message, options) {
      const ruleId = rule.definition.id;
      const range = "startLine" in target ? target : rangeOf(target);

      if (!suppressions.isSuppressed(ruleId, range.startLine)) {
        issues.push({
          ruleId,
          message,
          range,
          ...(options?.effortMinutes !== undefined && { effortMinutes: options.effortMinutes }),
        });
      }
    },
  });
  const own = RULES.filter((rule) => rule.definition.languages.includes(file.language));

  // Comments are not code: the rules do not visit them, nor the keywords, which have the type of what they start.
  const diagnostics = new RuleRunner(own).run(rules, context, (visit) =>
    walk(root, (node) => {
      if (node.type === "comment") {
        return false;
      }

      if (node.isNamed) {
        visit(node);
      }

      return true;
    }),
  );

  return { issues, diagnostics };
}
