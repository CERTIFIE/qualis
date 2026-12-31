// Test fixture: rule pack whose two rules together supersede txt:todo; the second is disabled by default.
import language, { todoIssues } from "./txt-language.mjs";

export default () => ({
  apiVersion: 1,
  kind: "rule-pack",
  id: "partial",
  name: "Partial pack",
  version: "1.0.0",
  languages: [{ id: "txt", name: "Text", extensions: [".txt"] }],
  rules: [
    { ...language.ruleFactory("partial:todo"), supersedes: ["txt:todo"] },
    { ...language.ruleFactory("partial:todo-case"), enabledByDefault: false, supersedes: ["txt:todo"] },
  ],
  analyzeFile({ content, rules }) {
    return { issues: rules.flatMap((rule) => todoIssues(content, rule.id)) };
  },
});
