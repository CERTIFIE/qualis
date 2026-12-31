import type { Metadata } from "next";
import { Layouts } from "@/lib/layouts/layouts";
import { Workspace } from "@/lib/workspace";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return { title: t("page.projects") };
}

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const { Projects } = await Layouts.current();

  return <Projects snapshot={await Workspace.store().scan()} query={q} />;
}
