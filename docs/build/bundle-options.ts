import path from "node:path";
import type { BuildOptions } from "rolldown";
import { DOCS } from "./settings.ts";
import { clientDirectivePlugin } from "./without-use-client.ts";

/** How a file of docs/website is bundled for Node (the server rendering) or for the browser (the hydration). */
export function bundleOptions(input: string, file: string, target: "node" | "browser"): BuildOptions {
  return {
    input: path.join(DOCS, "website", input),
    platform: target,
    external: target === "node" ? [/^react(-dom)?(\/|$)/, /^lucide-react/] : [],
    plugins: [clientDirectivePlugin()],
    transform: { define: { "process.env.NODE_ENV": JSON.stringify("production") } },
    output: { file, format: target === "node" ? "esm" : "iife", minify: target === "browser" },
    logLevel: "warn",
  };
}
