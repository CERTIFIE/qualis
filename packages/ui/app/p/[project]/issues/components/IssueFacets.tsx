import type { IssuesView } from "@/lib/issues-view";
import { DirectoryFacet } from "./DirectoryFacet";
import { FileFacet } from "./FileFacet";
import { NewCodeSwitch } from "./NewCodeSwitch";
import { RuleFacet } from "./RuleFacet";
import { SeverityFacet } from "./SeverityFacet";
import { TypeFacet } from "./TypeFacet";

/** Every filter of the issues, with the count of each value. */
export function IssueFacets({ view }: { view: IssuesView }) {
  return (
    <>
      <NewCodeSwitch view={view} />
      <TypeFacet view={view} />
      <SeverityFacet view={view} />
      <RuleFacet view={view} />
      <DirectoryFacet view={view} />
      <FileFacet view={view} />
    </>
  );
}
