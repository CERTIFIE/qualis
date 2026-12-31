import { hydrateRoot } from "react-dom/client";
import { SitePage } from "./components/SitePage/index.tsx";
import type { SitePageProps } from "./types/site-page-props.ts";

// The browser side of a page of the website: React takes over the HTML the build rendered, with the same data.
const root = document.getElementById("app");
const data = document.getElementById("page-data")?.textContent;

if (root && data) {
  hydrateRoot(root, <SitePage {...(JSON.parse(data) as SitePageProps)} />);
}
