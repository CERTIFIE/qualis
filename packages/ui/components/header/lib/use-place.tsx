import { usePathname } from "next/navigation";

/** Where the current page is: the project of a /p/<slug>/… address (null elsewhere), its rules, the documentation. */
export function usePlace(): { pathname: string; slug: string | null; onRules: boolean; onDocs: boolean } {
  const pathname = usePathname();
  const [, area, slug, page] = pathname.split("/");
  const inProject = area === "p" && !!slug;

  return {
    pathname,
    slug: inProject ? decodeURIComponent(slug) : null,
    onRules: inProject && !!page?.startsWith("rules"),
    onDocs: area === "docs",
  };
}
