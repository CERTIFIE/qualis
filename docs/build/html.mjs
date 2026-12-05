// HTML helpers of the documentation generator: escaping, slugs and the SVG icons embedded in the pages.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { DOCS } from "./settings.mjs";

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const icons = {};

for (const file of await readdir(path.join(DOCS, "src/icons"))) {
  const svg = await readFile(path.join(DOCS, "src/icons", file), "utf8");

  icons[file.replace(/\.svg$/, "")] = svg
    .replace(/\s*class="[^"]*"/, "")
    .replace(/<path stroke="none" d="M0 0h24v24H0z" fill="none"\s*\/>/, "")
    .replace(/\s+/g, " ")
    .replace(/width="24" height="24"/, "")
    .trim();
}

export const icon = (name, cls = "icon") => (icons[name] ?? "").replace("<svg", `<svg class="${cls}" aria-hidden="true"`);
