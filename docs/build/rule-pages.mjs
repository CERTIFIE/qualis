// Generated Markdown blocks: rule tables, rule pages, sources, catalog and downloads.
import { VERSION, CHANNEL, RELEASE_TAG, RELEASE_URL, DOWNLOAD_URL, treeUrl } from "./settings.mjs";
import { plugins, allRules, ruleUrl, SCOPE_LABEL, TYPE_LABEL, TYPE_GROUP, TYPE_ORDER, SEVERITY_ORDER, TYPE_COLOR, METHOD_SOURCES } from "./catalog.mjs";
import { esc } from "./html.mjs";

const ruleLink = (rule, from) => `[\`${rule.id}\`](${"../".repeat(from.split("/").length - 1)}${ruleUrl(rule)})`;

function ruleTable(rules, from) {
  const rows = rules
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.id.localeCompare(b.id, "en"))
    .map((r) => `| ${ruleLink(r, from)} | ${r.name} | ${r.severity} | ${r.enabledByDefault ? "yes" : "no"} |`);

  return `| Rule | Name | Severity | Default |\n|---|---|---|---|\n${rows.join("\n")}`;
}

export function pluginRulesMarkdown(plugin) {
  const from = `rules/${plugin.id}`;
  const rules = allRules.filter((r) => r.plugin === plugin);
  const languages = plugin.languages.map((l) => `${l.name} (${l.extensions.map((e) => `\`${e}\``).join(", ")})`).join(", ");
  const kind = plugin.kind === "rule-pack" ? "Rule pack" : "Language plugin";
  const enabled = rules.filter((r) => r.enabledByDefault).length;
  let md = `${plugin.description}\n\n${kind} \`${plugin.id}\`, version ${plugin.version}. Languages: ${languages}. ${rules.length} rules, ${enabled} enabled by default.\n`;

  for (const type of TYPE_ORDER) {
    const group = rules.filter((r) => r.type === type);

    if (group.length) {
      md += `\n## ${TYPE_GROUP[type]}\n\n${ruleTable(group, from)}\n`;
    }
  }

  return md;
}

export function sourcesMarkdown() {
  const byUrl = new Map();

  for (const rule of allRules) {
    for (const ref of rule.references) {
      const key = ref.url;
      const entry = byUrl.get(key) ?? { ...ref, rules: [] };

      entry.rules.push(rule);
      byUrl.set(key, entry);
    }
  }

  const publishers = [...new Set([...byUrl.values()].map((r) => r.publisher))].sort();
  let md = `## Sources of the rules\n\n${byUrl.size} distinct pages are cited by the ${allRules.length} rules.\n`;

  for (const publisher of publishers) {
    md += `\n### ${publisher}\n\n| Source | Cited by |\n|---|---|\n`;

    for (const ref of [...byUrl.values()].filter((r) => r.publisher === publisher).sort((a, b) => (a.id ?? a.title).localeCompare(b.id ?? b.title, "en", { numeric: true }))) {
      md += `| [${ref.id ? `${ref.id}: ` : ""}${ref.title}](${ref.url}) | ${ref.rules.map((r) => ruleLink(r, "sources")).join(" ")} |\n`;
    }
  }

  md += `\n## Sources of the metrics and formats\n\n| Topic | Source |\n|---|---|\n`;

  for (const s of METHOD_SOURCES) {
    md += `| ${s.topic} | [${s.id ? `${s.id}: ` : ""}${s.title}](${s.url}) (${s.publisher}) |\n`;
  }

  return md;
}

export function ruleMarkdown(rule) {
  const from = ruleUrl(rule).replace(/\.html$/, "");
  const up = "../".repeat(from.split("/").length - 1);
  const [, key] = rule.id.split(":");
  let md = "";

  md += `<div class="not-prose flex flex-wrap gap-1.5"><span class="badge text-fg">${esc(rule.id)}</span><span class="badge ${TYPE_COLOR[rule.type]}">${TYPE_LABEL[rule.type]}</span><span class="badge">${rule.severity}</span><span class="badge">${rule.effortMinutes} min</span><span class="badge">${rule.enabledByDefault ? "On by default" : "Off by default"}</span><span class="badge">${SCOPE_LABEL[rule.scope ?? (rule.type === "bug" ? "all" : "main")]}</span>${rule.tags.filter((t) => /^cwe-/.test(t)).map((t) => `<span class="badge">${t.toUpperCase()}</span>`).join("")}</div>\n\n`;
  md += `## What it detects\n\n${rule.description}\n\n## Why it matters\n\n${rule.rationale}\n\n`;

  if (rule.noncompliantExample || rule.compliantExample) {
    md += `## Examples\n\n`;
    const lang = rule.plugin.id === "csharp" ? "csharp" : "ts";

    if (rule.noncompliantExample) {
      md += `\`\`\`${lang} title="Noncompliant"\n${rule.noncompliantExample}\n\`\`\`\n\n`;
    }

    if (rule.compliantExample) {
      md += `\`\`\`${lang} title="Compliant"\n${rule.compliantExample}\n\`\`\`\n\n`;
    }

    md += `Both examples are executed by the test suite: the first must raise this rule, the second must not.\n\n`;
  }

  if (rule.params?.length) {
    md += `## Parameters\n\n| Name | Type | Default | Description |\n|---|---|---|---|\n`;

    for (const p of rule.params) {
      md += `| \`${p.name}\` | ${p.type} | \`${p.default}\` | ${p.description} |\n`;
    }

    md += "\n";
  }

  if (rule.exceptions) {
    md += `## Exceptions and limitations\n\n${rule.exceptions}\n\n`;
  }

  const example = rule.params?.length ? `{ "params": { "${rule.params[0].name}": ${JSON.stringify(rule.params[0].default)} } }` : `"off"`;

  md += `## Configuration\n\n\`\`\`json title="qualis.config.json"\n{\n  "rules": {\n    "${rule.id}": ${example}\n  }\n}\n\`\`\`\n\nSee [Configuration](${up}configuration.html#rules) for severities, file exclusions and suppression comments.\n\n`;
  md += `## Sources\n\n| Publisher | Source |\n|---|---|\n`;

  for (const ref of rule.references) {
    md += `| ${ref.publisher} | [${ref.id ? `${ref.id}: ` : ""}${ref.title}](${ref.url}) |\n`;
  }

  if (rule.supersedes?.length) {
    md += `\nWhen enabled, this rule replaces ${rule.supersedes.map((id) => {
      const target = allRules.find((r) => r.id === id);

      return target ? ruleLink(target, from) : `\`${id}\``; 
    }).join(", ")} (see [rule packs](${up}plugins.html#language-plugins-and-rule-packs)).\n`;
  }

  md += `\nImplemented by the ${rule.plugin.name} plugin (\`${rule.plugin.id}\` ${rule.plugin.version}, [source code](${treeUrl(`plugins/${rule.plugin.id}`)})), rule key \`${key}\`.\n`;

  return md;
}

export function catalogHtml() {
  const rows = [...allRules]
    .sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.id.localeCompare(b.id, "en"))
    .map(
      (r) => `<a href="../${ruleUrl(r)}" data-rule data-plugin="${r.plugin.id}" data-type="${r.type}" data-severity="${r.severity}" data-search="${esc(`${r.id} ${r.name} ${r.tags.join(" ")}`.toLowerCase())}" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t border-line px-3 py-2.5 hover:bg-soft sm:grid-cols-[minmax(0,1fr)_9.5rem_5rem]">
        <span class="min-w-0 leading-snug"><span class="block break-all font-mono text-[12.5px] text-fg">${esc(r.id)}</span><span class="block text-[13.5px] text-muted">${esc(r.name)}</span></span>
        <span class="self-center"><span class="badge ${TYPE_COLOR[r.type]}">${TYPE_LABEL[r.type]}</span></span>
        <span class="hidden self-center text-[13px] text-muted sm:block">${r.severity}</span>
      </a>`,
    )
    .join("");
  const select = (name, label, options) =>
    `<label class="flex flex-col gap-1"><span class="label text-faint">${label}</span><select data-filter="${name}" class="h-9 border border-line bg-bg px-2 text-[13px] text-fg"><option value="">All</option>${options.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select></label>`;

  return `<div class="not-prose">
  <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
    <label class="flex flex-col gap-1"><span class="label text-faint">Search</span><input data-filter="text" class="h-9 border border-line bg-bg px-3 text-[13px] text-fg outline-none placeholder:text-faint focus:border-line-strong" placeholder="sql, cwe-89, complexity…"></label>
    ${select("plugin", "Language", plugins.map((p) => [p.id, p.name]))}
    ${select("type", "Type", TYPE_ORDER.map((t) => [t, TYPE_LABEL[t]]))}
    ${select("severity", "Severity", SEVERITY_ORDER.map((s) => [s, s]))}
  </div>
  <p class="mt-4 text-[13px] text-faint"><span id="rule-count">${allRules.length}</span> of ${allRules.length} rules</p>
  <div id="rule-catalog" class="mt-2 border-b border-line">${rows}</div>
</div>`;
}

/** Download table of the release this site documents (docs/content/installation.md). */
export function downloadsMarkdown() {
  if (CHANNEL === "dev") {
    return `This documentation was built from a local checkout: the downloads are on the [releases page](${RELEASE_URL}).\n`;
  }

  const files = [
    [`qualis-${VERSION}.tar.gz`, "The `qualis` command with all its dependencies (macOS, Linux)."],
    [`qualis-${VERSION}.zip`, "The same, as a zip archive (Windows)."],
    [`qualis-docs-${VERSION}.zip`, "This documentation, as a static site."],
    ["SHA256SUMS.txt", "SHA-256 checksums of every file of the release."],
  ];

  return `| File | Content |\n|---|---|\n${files.map(([f, d]) => `| [${f}](${DOWNLOAD_URL}/${f}) | ${d} |`).join("\n")}\n\nAll the files, the npm packages and the release notes are on the [release ${RELEASE_TAG} page](${RELEASE_URL}).\n`;
}
