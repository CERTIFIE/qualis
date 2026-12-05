// pnpm docker:up [frontend|backend]   builds the Qualis UI image and starts the containers of .docker/
//                                     (both by default: local mode on :3000, server mode with login on :3001)
// pnpm docker:down                    stops and removes them (the data volumes stay; add --volumes to remove them)
// pnpm docker:test                    runs the test suite in a container
// pnpm docker:link                    prints the last sign-in link of the server (it sends no e-mail)
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [command = "up", ...args] = process.argv.slice(2);
const FILES = { frontend: "compose.frontend.yml", backend: "compose.backend.yml", test: "compose.test.yml" };
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

const run = (cmd, argv) => spawnSync(cmd, argv, { cwd: root, stdio: "inherit" }).status ?? 1;
const compose = (names, argv) => run("docker", ["compose", ...names.flatMap((n) => ["-f", path.join(".docker", FILES[n])]), ...argv]);

if (spawnSync("docker", ["compose", "version"], { stdio: "ignore" }).status !== 0) {
  console.error("Docker with the compose plugin is required (Docker Desktop, or docker-ce with docker-compose-plugin).");
  process.exit(1);
}

const which = args.filter((a) => a in FILES && a !== "test");
const flags = args.filter((a) => !(a in FILES));
const names = which.length ? which : ["frontend", "backend"];

if (command === "up") {
  // The image shows the documentation under /docs: its pages are built on the host first (see apps/ui/Dockerfile).
  if (!existsSync(path.join(root, "docs/site/app/nav.json"))) {
    console.log("Building the documentation for the image (first run)…");
    if (run(pnpm, ["docs:build"]) !== 0) process.exit(1);
  }
  const status = compose(names, ["up", "-d", "--build", "--remove-orphans", ...flags]);
  if (status === 0) {
    if (names.includes("frontend")) console.log("\nLocal mode (no login):   http://localhost:3000");
    if (names.includes("backend")) {
      console.log("Server mode (login):     http://localhost:3001   admin@example.com (then pnpm docker:link for the link), or Test SSO (any name)");
      console.log("Test identity provider:  http://localhost:3200");
    }
    console.log("Stop: pnpm docker:down\n");
  }
  process.exit(status);
} else if (command === "down") {
  process.exit(compose(["frontend", "backend", "test"], ["down", "--remove-orphans", ...flags]));
} else if (command === "test") {
  process.exit(compose(["test"], ["run", "--rm", "--build", "test", ...flags]));
} else if (command === "link") {
  // The server has no mail settings, so it writes the sign-in links to its log.
  const logs = spawnSync("docker", ["compose", "-f", path.join(".docker", FILES.backend), "logs", "--no-log-prefix", "server"], { cwd: root, encoding: "utf8" });
  const links = `${logs.stdout ?? ""}`.match(/https?:\/\/\S+\/magic-link\/verify\S+/g);
  if (!links) {
    console.error("No sign-in link yet: ask for one on http://localhost:3001 (admin@example.com), then run this again.");
    process.exit(1);
  }
  console.log(links.at(-1));
} else {
  console.error(`Unknown command "${command}": use up, down, test or link.`);
  process.exit(2);
}
