// Markdown rendering of the documentation pages.
import { Marked } from "marked";
import { esc, slugify, icon } from "./html.mjs";

export function frontmatter(source) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(source);

  if (!match) {
    return { data: {}, body: source };
  }

  const data = Object.fromEntries(
    match[1].split("\n").map((line) => {
      const i = line.indexOf(":");

      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  );

  return { data, body: source.slice(match[0].length) };
}

/** Markdown → HTML with heading anchors, code blocks (tabs, copy), callouts and tables. */
export function renderMarkdown(markdown) {
  const toc = [];
  const marked = new Marked({ gfm: true });

  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);

        if (depth === 1) {
          return `<h1>${html}</h1>`;
        }

        const id = slugify(html);

        if (depth <= 3) {
          toc.push({ id, depth, text: html.replace(/<[^>]+>/g, "") });
        }

        return `<h${depth} id="${id}">${html}<a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${depth}>`;
      },
      code({ text, lang }) {
        const [language = "", ...rest] = (lang ?? "").split(/\s+/);
        const title = /title="([^"]+)"/.exec(rest.join(" "))?.[1] ?? language;

        return codeBlock([{ label: title, code: text }]);
      },
      table(token) {
        const header = token.header.map((cell) => `<th>${this.parser.parseInline(cell.tokens)}</th>`).join("");
        const rows = token.rows.map((row) => `<tr>${row.map((cell) => `<td>${this.parser.parseInline(cell.tokens)}</td>`).join("")}</tr>`).join("");

        return `<div class="table-wrap"><table><thead><tr>${header}</tr></thead><tbody>${rows}</tbody></table></div>`;
      },
    },
  });
  // Consecutive fences with `tab=NAME` become one tabbed block.
  const tokens = marked.lexer(markdown);
  const merged = [];

  for (const token of tokens) {
    const tab = token.type === "code" ? /tab=(\S+)/.exec(token.lang ?? "")?.[1] : undefined;
    const previous = merged[merged.length - 1];

    if (tab) {
      if (previous?.type === "tabs") {
        previous.items.push({ label: tab, code: token.text });
      } else {
        merged.push({ type: "tabs", items: [{ label: tab, code: token.text }] });
      }
    } else if (token.type === "space" && previous?.type === "tabs") {
      continue;
    } else {
      merged.push(token);
    }
  }

  const prepared = merged.map((t) => {
    if (t.type !== "tabs") {
      return t;
    }

    const html = codeBlock(t.items);

    return { type: "html", raw: html, text: html, block: true, pre: false };
  });

  prepared.links = tokens.links;
  let html = marked.parser(prepared);

  // Callouts: > [!NOTE] / [!TIP] / [!WARNING]
  html = html.replace(/<blockquote>\s*<p>\[!(NOTE|TIP|WARNING)\]\s*([\s\S]*?)<\/blockquote>/g, (_, kind, inner) => {
    const kinds = { NOTE: ["note", "info-circle"], TIP: ["tip", "bulb"], WARNING: ["warning", "alert-triangle"] };
    const [cls, ic] = kinds[kind];

    return `<div class="callout callout-${cls}">${icon(ic, "icon mt-1 text-faint")}<div class="space-y-2"><p>${inner}</div></div>`;
  });

  return { html, toc };
}

function codeBlock(items) {
  const copyButton = `<button type="button" class="copy-btn" data-copy-code aria-label="Copy code">${icon("copy", "size-3.5")}<span class="copy-label">Copy</span></button>`;

  if (items.length === 1) {
    const [item] = items;
    const tone = item.label === "Noncompliant" ? " text-danger" : item.label === "Compliant" ? " text-success" : "";

    return `<div class="code not-prose">${item.label ? `<div class="code-head"><span class="code-title${tone}">${esc(item.label)}</span>${copyButton}</div>` : `<div class="code-head"><span class="code-title">&nbsp;</span>${copyButton}</div>`}<pre><code>${esc(item.code)}</code></pre></div>`;
  }

  const buttons = items
    .map((item, i) => `<button type="button" class="tab-btn" role="tab" data-tab="${esc(item.label)}" aria-selected="${i === 0}">${esc(item.label)}</button>`)
    .join("");
  const panels = items.map((item, i) => `<pre data-panel="${esc(item.label)}"${i === 0 ? "" : " hidden"}><code>${esc(item.code)}</code></pre>`).join("");

  return `<div class="code not-prose" data-tabs><div class="code-head" role="tablist">${buttons}${copyButton}</div>${panels}</div>`;
}
