import { Suspense } from "react";
import { Search } from "@/lib/icons";
import { ParamInput } from "./ParamInput";
import { SearchLooks } from "./lib/search-looks";

/** The search of a list: its text is the parameter `q` of the address. */
export function SearchField({ placeholder, className }: { placeholder: string; className: string }) {
  return (
    <div className={`${SearchLooks.BOX} ${className}`}>
      <Search className={SearchLooks.ICON} aria-hidden strokeWidth={1.75} />
      <Suspense>
        <ParamInput className={SearchLooks.INPUT} name="q" placeholder={placeholder} />
      </Suspense>
    </div>
  );
}
