import { useTranslations } from "next-intl";
import Link from "next/link";
import { Clock } from "@/components/icons";
import type { FileReport, Issue } from "@qualis/schema";
import { TYPE_ICON, cx } from "@/components/ui";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { TypeBadge } from "@/components/common/TypeBadge";
import { InlineCode } from "@/components/common/InlineCode";
import { markRanges, tokenize } from "@/lib/highlight";
import { fDebt } from "@/lib/format";
import { rangesOn } from "@/components/file/ranges";

export function SourceTable({ file, text: source, issues, selected, target, issueHref, lineHref, duplicated }: { file: FileReport; text: string; issues: Issue[]; selected: Issue | undefined; target: number; issueHref: (i: Issue) => string; lineHref: (line: number) => string; duplicated: (line: number) => boolean }) {
  const t = useTranslations("file.source");
  const ts = useTranslations("vocab.severity");
  const text = source.endsWith("\n") ? source.slice(0, -1) : source;
  const lines = text.split("\n");
  const tokens = tokenize(lines);
  const coverage = new Map<number, "ok" | "no" | "part">();
  const partial = new Map<number, { covered: number; total: number }>();

  for (const l of file.coverage?.coveredLines ?? []) {
    coverage.set(l, "ok");
  }

  for (const l of file.coverage?.uncoveredLines ?? []) {
    coverage.set(l, "no");
  }

  for (const p of file.coverage?.partialLines ?? []) {
    coverage.set(p.line, "part");
    partial.set(p.line, p);
  }

  const newLines = new Set(file.newLines ?? []);
  const byEnd = new Map<number, Issue[]>();

  for (const i of issues) {
    byEnd.set(i.range.endLine, [...(byEnd.get(i.range.endLine) ?? []), i]);
  }

  return (
    <table>
      <tbody>
        {lines.map((_, k) => {
          const ln = k + 1;
          const cv = coverage.get(ln);
          const marks = rangesOn(ln, issues);
          const p = partial.get(ln);
          const title = cv === "ok" ? t("covered") : cv === "no" ? t("notCovered") : cv === "part" && p ? t("partial", { covered: p.covered, total: p.total }) : undefined;
          const dup = duplicated(ln);

          return [
            <tr key={ln} id={`L${ln}`} className={cx(cv && `c-${cv}`, dup && "dup", newLines.has(ln) && "new", ln === target && "hl", marks.length > 0 && "issue-line")}>
              <td className="ln">
                <Link href={lineHref(ln)} scroll={false}>
                  {ln}
                </Link>
              </td>
              <td className="gut cov" title={title}>
                <i />
              </td>
              <td className="gut dupg" title={dup ? t("duplicated") : undefined}>
                <i />
              </td>
              <td className="src">
                {markRanges(tokens[k]!, marks).map((piece, j) => {
                  const inner = piece.kind ? <span className={`tk-${piece.kind}`}>{piece.text}</span> : piece.text;

                  return piece.mark !== undefined ? (
                    <span key={j} className={cx("rng", piece.mark)}>
                      {inner}
                    </span>
                  ) : (
                    <span key={j}>{inner}</span>
                  );
                })}
                {tokens[k]!.length === 0 && " "}
              </td>
            </tr>,
            ...(byEnd.get(ln) ?? []).map((i) => {
              const Icon = TYPE_ICON[i.type];

              return (
                <tr key={`i-${i.id}`} className="ibox">
                  <td className="ln" />
                  <td className="gut" />
                  <td className="gut" />
                  <td className="src">
                    <Link href={issueHref(i)} className={cx("ibx", i.type, selected === i && "sel")} scroll={false}>
                      <span className={`sev sev-${i.severity}`} title={ts(i.severity)}>
                        <Icon aria-hidden strokeWidth={1.75} className={`ty-${i.type}`} />
                      </span>
                      <span className="text-fg"><InlineCode text={i.message} /></span>
                      {i.isNew ? <span className="badge b-new">{t("new")}</span> : <span />}
                      <span className="x">
                        <TypeBadge type={i.type} />
                        <SeverityBadge severity={i.severity} />
                        <span className="mono">{i.ruleId}</span>
                        <span>
                          <Clock aria-hidden strokeWidth={1.75} /> {fDebt(i.effortMinutes)}
                        </span>
                      </span>
                    </Link>
                  </td>
                </tr>
              );
            }),
          ];
        })}
      </tbody>
    </table>
  );
}
