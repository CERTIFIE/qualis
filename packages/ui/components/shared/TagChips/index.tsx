import { useI18n } from "#i18n";
import { Chip } from "../Chip";
import type { TagChipsProps } from "./types/tag-chips-props";

/** What a project is made of, a word for each part; its meaning, and where it shows, are in the title. */
export function TagChips({ tags, files = {} }: TagChipsProps) {
  const { t } = useI18n();

  return tags.map((tag) => {
    const about = t(`tagAbout.${tag}`);
    const file = files[tag];

    return (
      <Chip key={tag} title={file === undefined ? about : [about, t("tag.foundIn", { file })].join(" · ")}>
        {t(`tag.${tag}`)}
      </Chip>
    );
  });
}
