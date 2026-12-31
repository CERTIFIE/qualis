import Link from "next/link";
import { Badge } from "@/components/shared/Badge";
import { Looks } from "@/components/shared/lib/looks";
import { ChevronLeft } from "@/lib/icons";
import { FileMark } from "@/components/shared/FileMark";
import type { FileView } from "@/lib/file-view";
import { useI18n } from "#i18n";

/** The folders of the file, its name, and the way back. */
export function FileHeading({ view }: { view: FileView }) {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-0.5 font-mono text-[12px] text-faint [&_a:hover]:text-fg [&_a:hover]:underline">
          {view.folders.map(({ name, path }) => (
            <span key={path} className="contents">
              <Link href={view.folderLink(path)}>{name}</Link>
              <span className="mx-[3px] text-line-strong">/</span>
            </span>
          ))}
          <b className="font-normal text-fg">{view.name}</b>
        </div>
        <div className="mt-2 flex items-center gap-2.5">
          <FileMark isLarge path={view.file.path} />
          <h2 className="font-mono text-[22px] font-medium tracking-[-0.02em] wrap-anywhere">{view.name}</h2>
          {view.isChanged && <Badge tone="new">{t("file.changed")}</Badge>}
        </div>
      </div>
      <Link className={Looks.BUTTON_SMALL} href={view.backLink()}>
        <ChevronLeft aria-hidden />
        {view.fromIssues ? t("file.backToIssues") : t("file.backToCode")}
      </Link>
    </div>
  );
}
