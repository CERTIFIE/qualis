import { useTranslations } from "next-intl";
import { CopyButton } from "@/components/common/CopyButton";

/** How analyses get into a project folder: `qualis analyze` writes .qualis/report.json and .qualis/history/. */
export function AnalyzeSnippet() {
  const t = useTranslations("analyzeSnippet");
  const commands = `npx qualis analyze

# ${t("script")}
pnpm add -D qualis
# ${t("packageJson")}
pnpm analyze`;

  return (
    <div className="code-block">
      <div className="code-head">
        <span>{t("title")}</span>
        <CopyButton text={commands} />
      </div>
      <pre>
        <span className="c"># {t("writes")}</span>
        {"\n"}npx qualis analyze{"\n\n"}
        <span className="c"># {t("script")}</span>
        {"\n"}pnpm add -D qualis{"\n"}
        <span className="c"># {t("packageJson")}</span>
        {"\n"}pnpm analyze
      </pre>
    </div>
  );
}
