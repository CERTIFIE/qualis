import { useTranslations } from "next-intl";
import Link from "next/link";
import { TriangleAlert } from "@/components/icons";
import { Note } from "@/components/common/Note";
import { type OverviewCardProps } from "./model";

/** Warnings about the repository itself (links leaving it, its own code not run, a plugin copy ignored): shown first, so that nobody misses them. */
export function SecurityNote({ report }: { report: OverviewCardProps["report"] }) {
  const t = useTranslations("overview.security");
  const security = report.diagnostics.filter((d) => d.source === "security");

  if (security.length === 0) {
    return null;
  }

  return (
    <div className="mt mb-4" role="alert">
      <Note warn icon={TriangleAlert}>
        <b>
          {t("warnings", { count: security.length })}
        </b>{" "}
        <Link href="/docs/security" className="text-xs">
          {t("model")}
        </Link>
        <ul className="mt-1 list-disc pl-[18px] text-xs">
          {security.map((d, i) => (
            <li key={i} className="mb-1">
              {d.path && <code>{d.path}</code>} {d.message}
            </li>
          ))}
        </ul>
      </Note>
    </div>
  );
}
