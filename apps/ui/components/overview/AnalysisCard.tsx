import { useLocale, useTranslations } from "next-intl";
import { LANGUAGE } from "@/lib/vocab";
import { TriangleAlert } from "@/components/icons";
import { Badge } from "@/components/common/Badge";
import { CardHeader } from "@/components/common/CardHeader";
import { Stack } from "@/components/common/Stack";
import { fDate, fInt, fSeconds } from "@/lib/format";
import { type OverviewCardProps } from "./model";

/** Analysis card: languages, test code, plugins, timing, schema and diagnostics. */
export function AnalysisCard({ report }: { report: OverviewCardProps["report"] }) {
  const t = useTranslations("overview.analysis");
  const locale = useLocale();
  const o = report.measures.overall;
  const langs = new Map<string, { ncloc: number; files: number }>();

  for (const f of report.files) {
    if (f.test) {
      // test code is shown on its own line
      continue;
    }

    const l = langs.get(f.language) ?? { ncloc: 0, files: 0 };

    l.ncloc += f.measures.ncloc;
    l.files++;
    langs.set(f.language, l);
  }

  const diags = report.diagnostics;

  return (
    <div className="card">
      <CardHeader title={t("title")} subtitle={<span className="mono text-[11.5px]">{report.analysis.id}</span>} />
      <div className="card-bd">
        <div className="sec-label">{t("languages")}</div>
        <Stack
          label={t("languagesLabel")}
          total={o.ncloc}
          rows={[...langs.entries()]
            .sort((a, b) => b[1].ncloc - a[1].ncloc)
            .map(([k, v]) => ({ key: k, label: <>{LANGUAGE[k]?.name ?? k} <span className="muted">{t("files", { count: v.files })}</span></>, text: LANGUAGE[k]?.name ?? k, value: v.ncloc, color: LANGUAGE[k]?.color ?? "#b9b7ad" }))}
        />
        <dl className="kv mt-4">
          {o.testCode && o.testCode.files > 0 && (
            <div>
              <dt>{t("testCode")}</dt>
              <dd>
                {t("testCodeSize", { ncloc: fInt(o.testCode.ncloc), files: fInt(o.testCode.files) })}{" "}
                <span className="text-xs text-faint">{t("notInMeasures")}</span>
              </dd>
            </div>
          )}
          <div>
            <dt>{t("plugins")}</dt>
            <dd className="flex flex-wrap gap-1.5">
              {report.tool.plugins.map((p) => (
                <span key={p.id} className="chip" title={`${p.kind} · ${p.transport}`}>
                  {p.name} <span className="muted">{p.version}</span>
                </span>
              ))}
            </dd>
          </div>
          <div>
            <dt>{t("started")}</dt>
            <dd>
              {fDate(report.analysis.startedAt, locale)} · {fSeconds(report.analysis.durationMs)}
            </dd>
          </div>
          <div>
            <dt>{t("schema")}</dt>
            <dd>
              {report.schemaVersion} · Qualis {report.tool.version}
            </dd>
          </div>
          <div>
            <dt>{t("diagnostics")}</dt>
            <dd>
              {diags.length ? (
                <details>
                  <summary className="inline-flex cursor-pointer flex-wrap items-center gap-1.5">
                    <Badge className="b-warn">
                      <TriangleAlert aria-hidden strokeWidth={1.75} />
                      {t("messages", { count: diags.length })}
                    </Badge>
                    <span className="text-xs text-faint">{t("from", { sources: [...new Set(diags.map((d) => d.source))].join(", ") })}</span>
                  </summary>
                  <ul className="mt-2 list-disc pl-[18px] text-xs text-muted">
                    {diags.slice(0, 8).map((d, i) => (
                      <li key={i} className="mb-1">
                        {d.message}
                      </li>
                    ))}
                    {diags.length > 8 && <li className="text-faint">{t("more", { count: diags.length - 8 })}</li>}
                  </ul>
                </details>
              ) : (
                <span className="text-faint">{t("none")}</span>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
