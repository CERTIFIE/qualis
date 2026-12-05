import { useTranslations } from "next-intl";
import { FileUpload } from "@/components/icons";
import { fInt } from "@/lib/format";
import { type ProjectView } from "@/lib/store";
import { FolderFoot } from "./FolderFoot";

export function SourceFoot({ p }: { p: ProjectView }) {
  const t = useTranslations("cards");

  return p.folder ? (
    <FolderFoot folder={p.folder} />
  ) : (
    <span>
      <FileUpload aria-hidden />
      {t("uploads", { count: p.uploads, value: fInt(p.uploads) })}
    </span>
  );
}
