"use client";

import { useLocale, useTranslations } from "next-intl";
import { rich } from "@/i18n/rich";
import { fDate } from "@/lib/format";
import { Banner } from "../Banner";
import { SolutionPicker } from "./SolutionPicker";
import type { ImportState } from "./useImportFolder";

/** What the dialog says about the folder shown: an error, what it contains, or the projects found below it. */
export function ImportNote({ state }: { state: ImportState }) {
  const t = useTranslations("dialogs.import.note");
  const locale = useLocale();
  const { error, data, path, failure, shown, offerSolution, status } = state;

  if (error === "outside") {
    return <Banner warn>{t.rich("outside", { root: data?.root ?? "", ...rich })}</Banner>;
  } else if (error === "not-found" || error === "not-a-folder") {
    return <Banner warn>{t.rich("notFound", { path, ...rich })}</Banner>;
  } else if (error === "root-missing") {
    return <Banner warn>{t.rich("rootMissing", { root: data?.root ?? "", ...rich })}</Banner>;
  } else if (failure) {
    return <Banner warn>{failure}</Banner>;
  } else if (shown?.solution) {
    return <Banner>{t.rich("solutionImported", { name: shown.solution.name, count: shown.solution.projects.length, ...rich })}</Banner>;
  } else if (offerSolution) {
    return (
      <>
        {status?.solutionAnalysis ? (
          <Banner ok>
            {t.rich("analysedAsSolution", { name: status.solutionAnalysis.name, count: status.solutionAnalysis.members.length, ...rich })}
            {status.imported && <> {t.rich("importedEarlier", { name: status.imported.name, ...rich })}</>}
          </Banner>
        ) : status?.qualis && status.latest && (
          <Banner ok>{t.rich("foundWithOthers", { count: status.qualis.analyses, name: status.latest.name, ...rich })}</Banner>
        )}
        <SolutionPicker state={state} />
      </>
    );
  } else if (status?.imported) {
    return <Banner>{t.rich("imported", { name: status.imported.name, ...rich })}</Banner>;
  } else if (status?.qualis && status.conflict) {
    return <Banner warn>{t.rich("conflict", { key: status.conflict.key, folder: status.conflict.folder, ...rich })}</Banner>;
  } else if (status?.qualis && status.linkTo) {
    return (
      <Banner ok>
        {t.rich("linkTo", { count: status.qualis.analyses, name: status.latest?.name ?? status.linkTo.name, key: status.linkTo.key, uploads: status.linkTo.uploads, ...rich })}
      </Banner>
    );
  } else if (status?.qualis && status.latest) {
    return (
      <Banner ok>
        {t.rich("found", { count: status.qualis.analyses, name: status.latest.name, key: status.latest.key, date: fDate(status.latest.finishedAt, locale), ...rich })}
      </Banner>
    );
  } else if (status?.qualis) {
    return <Banner>{t.rich("noReport", rich)}</Banner>;
  } else if (shown) {
    return <Banner warn>{t.rich(shown.entries.length ? "noQualisBelow" : "noQualis", rich)}</Banner>;
  }

  return null;
}
