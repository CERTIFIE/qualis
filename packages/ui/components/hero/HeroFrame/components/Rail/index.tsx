"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { BookOpen, Folders, LayoutGrid } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import { ProjectItems } from "./lib/project-items";
import type { RailProps } from "./types/rail-props";
import { RailGroup } from "./components/RailGroup";
import { RailLink } from "./components/RailLink";
import { useI18n } from "#i18n";

/** The way to every page, on the side; on a phone, a bar at the bottom. */
export function Rail({ projects, solutions }: RailProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const [, area, id = "", page = ""] = usePathname().split("/");
  const analysis = useSearchParams().get("a");
  const project = area === "p" ? projects.find(({ key }) => key === decodeURIComponent(id)) : undefined;

  return (
    <nav
      aria-label={t("page.navigation")}
      className="sticky top-14 h-[calc(100dvh-56px)] w-[200px] flex-none overflow-y-auto border-r border-line bg-bg px-[9px] py-3.5 phone:fixed phone:inset-x-0 phone:top-auto phone:bottom-0 phone:z-40 phone:flex phone:h-auto phone:w-auto phone:border-t phone:border-r-0 phone:px-1 phone:pt-1 phone:pb-[max(4px,env(safe-area-inset-bottom))]"
    >
      <RailGroup title={t("page.workspace")}>
        <RailLink
          item={{
            icon: LayoutGrid,
            label: t("page.projects"),
            href: "/projects",
            count: projects.length,
            isCurrent: area === "projects",
          }}
        />
        <RailLink
          item={{ icon: BookOpen, label: t("page.docs"), href: "/docs", isCurrent: area === "docs" }}
          {...(project && { className: "phone:hidden" })}
        />
      </RailGroup>
      {project?.issues !== null && project && (
        <RailGroup title={project.name}>
          {ProjectItems.of(project, page, analysis, i18n).map((item) => (
            <RailLink key={item.href} item={item} />
          ))}
        </RailGroup>
      )}
      {solutions.length > 0 && (
        <RailGroup title={t("page.solutions")}>
          {solutions.map((solution) => (
            <RailLink
              key={solution.id}
              className="phone:hidden"
              item={{
                icon: Folders,
                label: solution.name,
                href: ProjectLinks.toSolution(solution.id),
                isCurrent: area === "s" && decodeURIComponent(id) === solution.id,
              }}
            />
          ))}
        </RailGroup>
      )}
    </nav>
  );
}
