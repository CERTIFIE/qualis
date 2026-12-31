// Run by `pnpm test:coverage` after the tests: gives each project its part of the reports of the whole repository.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeProjectReports } from "./project-reports.mjs";

const folders = writeProjectReports(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));

console.log(`Coverage and test reports of ${folders.length} projects: ${folders.join(", ")}`);
