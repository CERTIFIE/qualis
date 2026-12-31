import type { DependencyReport } from "@qualis/schema";

/** Props of VulnerabilitiesCard. */
export interface VulnerabilitiesCardProps {
  dependencies: DependencyReport;
  /** The manifest to show alone. */
  path: string | undefined;
  /** This screen with every manifest. */
  allHref: string;
}
