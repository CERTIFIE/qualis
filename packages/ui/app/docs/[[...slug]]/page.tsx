import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocsArticle } from "@docs/components/DocsArticle/index.tsx";
import { DocsToc } from "@docs/components/DocsToc.tsx";
import { ClassNames } from "@/lib/class-names";
import { DocsData } from "@/lib/docs-data";
import type { DocsPageProps } from "@/types/docs-page-props";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: DocsPageProps): Promise<Metadata> {
  const { t, language } = await CurrentI18n.read();
  const page = await DocsData.page((await params).slug, language);

  return page ? { title: page.title, description: page.description } : { title: t("page.documentation") };
}

export default async function DocsRoute({ params }: DocsPageProps) {
  const { language } = await CurrentI18n.read();
  const page = await DocsData.page((await params).slug, language);

  if (!page) {
    notFound();
  }

  return (
    // Keyed by page: each page enters with the same short fade.
    <div
      key={page.slug}
      className={ClassNames.join(
        "group/page grid animate-page-in gap-10 motion-reduce:animate-none",
        page.toc.length ? "grid-cols-[minmax(0,1fr)_200px] docs-column:grid-cols-1" : "grid-cols-1",
      )}
      data-wide={page.wide || undefined}
    >
      <DocsArticle page={page} />
      {page.toc.length > 0 && <DocsToc toc={page.toc} />}
    </div>
  );
}
