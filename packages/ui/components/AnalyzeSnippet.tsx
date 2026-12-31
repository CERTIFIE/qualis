import { CodeBlock } from "@/components/shared/CodeBlock";
import { useI18n } from "#i18n";

/** How analyses get into a project folder: `qualis analyze` writes .qualis/report.json and .qualis/history/. */
export function AnalyzeSnippet() {
  const { t } = useI18n();
  const scripts = 'package.json → "scripts": { "analyze": "qualis analyze" }';
  const script = `# ${t("analyze.asScript")}`;
  const commands = `npx qualis analyze\n\n${script}\npnpm add -D qualis\n# ${scripts}\npnpm analyze`;

  return (
    <CodeBlock heading={<span>{t("analyze.where")}</span>} text={commands}>
      <span className="text-faint"># {t("analyze.writes")}</span>
      {"\n"}npx qualis analyze{"\n\n"}
      <span className="text-faint">{script}</span>
      {"\n"}pnpm add -D qualis{"\n"}
      <span className="text-faint"># {scripts}</span>
      {"\n"}pnpm analyze
    </CodeBlock>
  );
}
