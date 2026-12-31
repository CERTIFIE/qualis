import type { PageBandProps } from "./types/page-band-props";
import { PageWidth } from "../PageWidth";

/** The band at the top of a page: what the page is about, and its tabs. */
export function PageBand({ children, tabs }: PageBandProps) {
  return (
    <section data-slot="page-band" className="mb-8 border-b border-line phone:mb-6">
      <PageWidth>
        <div className="pt-7 pb-5">{children}</div>
        {tabs}
      </PageWidth>
    </section>
  );
}
