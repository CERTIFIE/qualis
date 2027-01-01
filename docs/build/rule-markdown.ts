// The Markdown of the generated pages: one page per rule and one list per plugin.
import type { PluginManifest } from "@qualis/schema";
import type { Edition } from "./edition.ts";
import { SEVERITY_ORDER, TYPE_ORDER, TYPE_TONE, type DocRule, ruleUrl } from "./plugins.ts";
import type { DocBadgeTone, DocBlock } from "../types/doc-tree.ts";
import { treeUrl } from "./settings.ts";

/** Text from a rule's metadata, as Markdown that shows it as written: `<`, `|` and `*` escaped. */
export const markdownText = (text: string): string => text.replaceAll(/[<|*_\\]/g, (c) => `\\${c}`);

/** Prose of a rule's metadata (Markdown with code spans): a `<` outside code spans is text, not the start of a tag. */
const markdownProse = (text: string): string =>
  text
    .split("`")

    .map((part: string, i: number) => (i % 2 === 0 ? part.replaceAll("<", "\\<") : part))
    .join("`");

/** The title of a source, with its id when it has one (`CWE-95: …`). */
export const referenceTitle = (ref: { id?: string; title: string }): string =>
  ref.id ? `${ref.id}: ${ref.title}` : ref.title;

/** Names as code, separated by commas. */
const codeList = (names: readonly string[]): string => names.map((n) => "`" + n + "`").join(", ");

/** The header of a table with these columns. */
const tableHead = (...columns: string[]): string => `| ${columns.join(" | ")} |\n|${"---|".repeat(columns.length)}\n`;

export const ruleLink = (rule: DocRule, from: string): string =>
  `[\`${rule.id}\`](${"../".repeat(from.split("/").length - 1)}${ruleUrl(rule)})`;

/** The pages of the rules, in the language of an edition. */
export class RuleMarkdown {
  private readonly edition: Edition;

  constructor(edition: Edition) {
    this.edition = edition;
  }

  /** The list of the rules of a plugin, by quality characteristic. */
  list(plugin: PluginManifest): string {
    const { t, rules: all } = this.edition;
    const rules = all.filter((r) => r.plugin.id === plugin.id);
    const facts = t("list.facts", {
      kind: t(plugin.kind === "rule-pack" ? "list.rulePack" : "list.languagePlugin"),
      id: plugin.id,
      version: plugin.version,
      languages: plugin.languages
        .map(({ name, extensions }) => (extensions.length > 0 ? `${name} (${codeList(extensions)})` : name))
        .join(", "),
      count: rules.length,
      enabled: rules.filter((r) => r.enabledByDefault).length,
    });
    const groups = TYPE_ORDER.map((type) => ({ type, rules: rules.filter((r) => r.type === type) }))
      .filter((group) => group.rules.length > 0)
      .map((group) => {
        const title = t(`typeGroup.${group.type}`);

        const table = this.table(group.rules, `rules/${plugin.id}`);

        return `\n## ${title}\n\n${table}\n`;
      });

    return `${plugin.description}\n\n${facts}\n${groups.join("")}`;
  }

  private table(rules: DocRule[], from: string): string {
    const { t } = this.edition;
    const rows = rules
      .sort(
        (a, b) =>
          SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.id.localeCompare(b.id, "en"),
      )
      .map((r) => {
        const isOn = t(r.enabledByDefault ? "list.yes" : "list.no");
        const severity = t(`severity.${r.severity}`);

        return `| ${ruleLink(r, from)} | ${markdownText(r.name)} | ${severity} | ${isOn} |`;
      });

    return `${tableHead(t("list.rule"), t("list.name"), t("list.severity"), t("list.default"))}${rows.join("\n")}`;
  }

  /** The badges at the top of a rule's page: id, type, severity, effort, default, scope and CWE weaknesses. */
  badges(rule: DocRule): Array<{ text: string; tone: DocBadgeTone }> {
    const { t } = this.edition;

    return [
      { text: rule.id, tone: "strong" },
      { text: t(`type.${rule.type}`), tone: TYPE_TONE[rule.type] },
      { text: t(`severity.${rule.severity}`), tone: "plain" },
      { text: t("rule.minutes", { minutes: rule.effortMinutes }), tone: "plain" },
      { text: t(rule.enabledByDefault ? "rule.on" : "rule.off"), tone: "plain" },
      { text: t(`scope.${rule.scope ?? (rule.type === "bug" ? "all" : "main")}`), tone: "plain" },
      ...rule.tags
        .filter((tag) => tag.startsWith("cwe-"))
        .map((tag): { text: string; tone: DocBadgeTone } => ({ text: tag.toUpperCase(), tone: "plain" })),
    ];
  }

  /** The rule catalog of "All rules": every rule, with the options of its filters. */
  catalog(): DocBlock {
    const { t, plugins } = this.edition;
    const rules = [...this.edition.rules]
      .sort(
        (a, b) =>
          TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
          SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
          a.id.localeCompare(b.id, "en"),
      )
      .map((r) => ({
        id: r.id,
        name: r.name,
        page: ruleUrl(r).replace(/\.html$/, ""),
        plugin: r.plugin.id,
        type: r.type,
        typeLabel: t(`type.${r.type}`),
        severity: r.severity,
        search: `${r.id} ${r.name} ${r.tags.join(" ")}`.toLowerCase(),
      }));

    return {
      type: "catalog",
      rules,
      plugins: plugins.map((p) => ({ value: p.id, label: p.name })),
      types: TYPE_ORDER.map((type) => ({ value: type, label: t(`type.${type}`) })),
      severities: SEVERITY_ORDER.map((severity) => ({ value: severity, label: t(`severity.${severity}`) })),
    };
  }

  /** The Markdown of a rule's page, below its badges. */
  page(rule: DocRule): string {
    const { t } = this.edition;
    const from = ruleUrl(rule).replace(/\.html$/, "");
    const up = "../".repeat(from.split("/").length - 1);
    const [, key] = rule.id.split(":");
    const implemented = t("rule.implemented", {
      name: rule.plugin.name,
      id: rule.plugin.id,
      version: rule.plugin.version,
      url: treeUrl(`plugins/${rule.plugin.id}`),
      key: key ?? rule.id,
    });

    return [
      `## ${t("rule.detects")}\n\n${markdownProse(rule.description)}\n\n## ${t("rule.why")}\n\n${markdownProse(rule.rationale)}\n\n`,
      this.examples(rule),
      this.parameters(rule),
      rule.exceptions ? `## ${t("rule.exceptions")}\n\n${markdownProse(rule.exceptions)}\n\n` : "",
      this.configuration(rule, up),
      this.sources(rule),
      this.equivalents(rule, up),
      this.supersedes(rule, from, up),
      `\n${implemented}\n`,
    ].join("");
  }

  private examples(rule: DocRule): string {
    if (!rule.noncompliantExample && !rule.compliantExample) {
      return "";
    }

    const { t } = this.edition;
    const lang = ["csharp", "ruby"].includes(rule.plugin.id) ? rule.plugin.id : "ts";
    // The components of the documentation know the two titles, colour them and write them in the language of the page.
    const fence = (title: string, code: string | undefined) =>
      code ? "```" + `${lang} title="${title}"\n${code}\n` + "```\n\n" : "";

    return [
      `## ${t("rule.examples")}\n\n`,
      fence("Noncompliant", rule.noncompliantExample),
      fence("Compliant", rule.compliantExample),
      `${t("rule.examplesNote")}\n\n`,
    ].join("");
  }

  private parameters(rule: DocRule): string {
    if (!rule.params?.length) {
      return "";
    }

    const { t } = this.edition;
    const head = tableHead(t("rule.name"), t("rule.type"), t("rule.default"), t("rule.descriptionColumn"));
    const rows = rule.params.map(
      (p) => `| \`${p.name}\` | ${p.type} | \`${String(p.default)}\` | ${markdownProse(p.description)} |\n`,
    );

    return `## ${t("rule.parameters")}\n\n${head}${rows.join("")}\n`;
  }

  private configuration(rule: DocRule, up: string): string {
    const { t } = this.edition;
    const first = rule.params?.[0];
    const example = first ? `{ "params": { "${first.name}": ${JSON.stringify(first.default)} } }` : `"off"`;
    const json = `{\n  "rules": {\n    "${rule.id}": ${example}\n  }\n}`;

    const url = `${up}configuration.html#rules`;

    return (
      `## ${t("rule.configuration")}\n\n` +
      '```json title="qualis.config.json"\n' +
      `${json}\n` +
      "```\n\n" +
      `${t("rule.configurationSee", { url })}\n\n`
    );
  }

  private sources(rule: DocRule): string {
    const { t } = this.edition;
    const rows = rule.references.map(
      (ref) => `| ${ref.publisher} | [${markdownText(referenceTitle(ref))}](${ref.url}) |\n`,
    );

    return `## ${t("rule.sources")}\n\n${tableHead(t("rule.publisher"), t("rule.source"))}${rows.join("")}`;
  }

  private equivalents(rule: DocRule, up: string): string {
    if (!rule.equivalents || Object.keys(rule.equivalents).length === 0) {
      return "";
    }

    const { t } = this.edition;
    const linters: Record<string, string> = { eslint: "ESLint, Oxlint", dotnet: t("rule.dotnet") };
    const rows = Object.entries(rule.equivalents).map(
      ([linter, names]) => `| ${linters[linter] ?? linter} | ${codeList(names)} |\n`,
    );
    const intro = t("rule.equivalentsIntro", { url: `${up}configuration.html#the-projects-linter-decides` });

    return `\n## ${t("rule.equivalents")}\n\n${intro}\n\n${tableHead(t("rule.linter"), t("rule.rules"))}${rows.join("")}`;
  }

  private supersedes(rule: DocRule, from: string, up: string): string {
    if (!rule.supersedes?.length) {
      return "";
    }

    const replaced = rule.supersedes.map((id) => {
      const target = this.edition.rules.find((r) => r.id === id);

      return target ? ruleLink(target, from) : "`" + id + "`";
    });
    const url = `${up}plugins.html#language-plugins-and-rule-packs`;

    return `\n${this.edition.t("rule.supersedes", { rules: replaced.join(", "), url })}\n`;
  }
}
