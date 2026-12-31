"use client";

import { useState, useSyncExternalStore } from "react";
import type { DocBlock, DocCatalogOption } from "../../../../../types/doc-tree.ts";
import type { DocsHost } from "../../../../../types/docs-host.ts";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";

type Catalog = Extract<DocBlock, { type: "catalog" }>;
type Filters = { text: string; plugin: string; type: string; severity: string };

const NO_FILTER: Filters = { text: "", plugin: "", type: "", severity: "" };

/** The colour of a rule type's badge. */
const TONES: Record<string, string | undefined> = {
  vulnerability: "danger",
  "security-hotspot": "warning",
  bug: "accent",
};

/** The query of the address; empty on the server, so that the page renders unfiltered first. */
const addressQuery = {
  subscribe: () => () => undefined,
  browser: () => window.location.search,
  server: () => "",
};

/** The filters given in the address (`?type=bug&text=sql`), so that a link can open the catalog filtered. */
function filtersOfAddress(query: string): Partial<Filters> {
  const params = new URLSearchParams(query);

  return Object.fromEntries(
    (["text", "plugin", "type", "severity"] as const).flatMap((k) => {
      const value = params.get(k);

      return value ? [[k, value]] : [];
    }),
  );
}

/** Whether a rule passes the filters: every word of the text, and the chosen language, type and severity. */
function passes(rule: Catalog["rules"][number], f: Filters): boolean {
  const words = f.text.trim().toLowerCase().split(/\s+/).filter(Boolean);

  return (
    words.every((w) => rule.search.includes(w)) &&
    (!f.plugin || rule.plugin === f.plugin) &&
    (!f.type || rule.type === f.type) &&
    (!f.severity || rule.severity === f.severity)
  );
}

/** A select of the catalog's filters. */
function select(
  name: keyof Filters,
  label: string,
  options: readonly DocCatalogOption[],
  filters: Filters,
  set: (f: Filters) => void,
  { looks, i18n: { t } }: DocsHost,
) {
  return (
    <label className={looks.filter}>
      <span className={looks.filterLabel}>{label}</span>
      <select
        className={looks.filterSelect}
        value={filters[name]}
        onChange={(e) => set({ ...filters, [name]: e.target.value })}
      >
        <option value="">{t("catalog.all")}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Every rule, with filters by text, language, type and severity. */
export function DocsCatalog({ catalog }: { catalog: Catalog }) {
  const host = useDocsHost();
  const {
    links,
    Link,
    looks,
    i18n: { t },
  } = host;
  const severities = new Map(catalog.severities.map(({ value, label }) => [value, label]));
  const query = useSyncExternalStore(addressQuery.subscribe, addressQuery.browser, addressQuery.server);
  // The reader's choices, once there are any; until then the filters of the address.
  const [chosen, setFilters] = useState<Filters | null>(null);
  const filters = chosen ?? { ...NO_FILTER, ...filtersOfAddress(query) };

  const shown = catalog.rules.filter((r) => passes(r, filters));

  return (
    <div className="not-prose">
      <div className={looks.filters}>
        <label className={looks.filter}>
          <span className={looks.filterLabel}>{t("catalog.search")}</span>
          <input
            className={looks.filterInput}
            value={filters.text}
            onChange={(e) => setFilters({ ...filters, text: e.target.value })}
            placeholder={t("catalog.placeholder")}
          />
        </label>
        {select("plugin", t("catalog.plugin"), catalog.plugins, filters, setFilters, host)}
        {select("type", t("catalog.type"), catalog.types, filters, setFilters, host)}
        {select("severity", t("catalog.severity"), catalog.severities, filters, setFilters, host)}
      </div>
      <p className={looks.ruleCount}>{t("catalog.count", { shown: shown.length, count: catalog.rules.length })}</p>
      <div className={looks.rules}>
        {shown.map((r) => (
          <Link key={r.id} href={links.page(r.page)} className={looks.rule}>
            <span className={looks.ruleText}>
              <span className={looks.ruleId}>{r.id}</span>
              <span className={looks.ruleName}>{r.name}</span>
            </span>
            <span className={looks.ruleType}>
              <span className={looks.badge} data-tone={TONES[r.type]}>
                {r.typeLabel}
              </span>
            </span>
            <span className={looks.ruleSeverity}>{severities.get(r.severity) ?? r.severity}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
