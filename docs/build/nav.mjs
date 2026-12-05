// Navigation of the documentation site.
import { plugins } from "./catalog.mjs";

export const NAV = [
  {
    title: "Get started",
    icon: "rocket",
    items: [
      ["index", "What is Qualis"],
      ["installation", "Install the CLI"],
      ["usage", "Analyze a repository"],
      ["add-plugins", "Add plugins"],
      ["ui-install", "Install Qualis UI"],
      ["web-ui", "Use Qualis UI"],
      ["plugins", "Write a plugin"],
      ["language-plugins", "Language plugin guide"],
      ["contributing", "Contribute"],
    ],
  },
  { title: "Guides", icon: "terminal-2", items: [["configuration", "Configuration"], ["several-projects", "Several projects in one folder"], ["ci", "CI integration"], ["security", "Security model"], ["cli", "Command line"]] },
  { title: "Concepts", icon: "chart-dots", items: [["metrics", "Metrics"], ["ratings", "Ratings and technical debt"], ["quality-gate", "Quality gate"], ["new-code", "New code"], ["coverage-and-tests", "Coverage and tests"], ["external-issues", "External issues"], ["dependencies", "Vulnerable dependencies"], ["duplications", "Duplications"]] },
  { title: "Rules", icon: "list-check", items: [["rules/index", "All rules"], ...plugins.map((p) => [`rules/${p.id}`, p.name])] },
  { title: "Reference", icon: "book-2", items: [["report-format", "Report format"], ["sources", "Sources"]] },
];

export const TOP_NAV = [["index", "Docs", ["Get started", "Guides", "Concepts"]], ["rules/index", "Rules", ["Rules"]], ["report-format", "Report", []], ["plugins", "Plugins", []]];

export const ORDER = NAV.flatMap((g) => g.items.map(([slug, title]) => ({ slug, title, group: g.title })));

export const groupOf = (slug) => (slug.startsWith("rules/") ? "Rules" : (ORDER.find((o) => o.slug === slug)?.group ?? "Docs"));
