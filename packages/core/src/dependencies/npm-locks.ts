// Parsers of the npm, pnpm and Yarn lockfiles.
import { isVersion } from "./versions.js";
import { privateRegistry, lineIndex, unique } from "./lock-model.js";
import type { LockedPackage } from "./lock-model.js";

interface NpmLock {
  lockfileVersion?: number;
  packages?: Record<string, { name?: string; version?: string; link?: boolean; dev?: boolean; devOptional?: boolean; resolved?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string>; optionalDependencies?: Record<string, string> }>;
  dependencies?: Record<string, NpmV1Entry>;
}

interface NpmV1Entry {
  version?: string;
  resolved?: string;
  dev?: boolean;
  requires?: Record<string, string>;
  dependencies?: Record<string, NpmV1Entry>;
}

/** Locally linked, git or file dependencies: not published packages, no advisory applies. */
const notFromRegistry = (version: string | undefined, resolved?: string) =>
  !version || !isVersion(version) || (resolved !== undefined && /^(file:|git\+|git:|github:|link:)/.test(resolved));

export function parseNpmLock(text: string, manifest: string): LockedPackage[] {
  const lock = JSON.parse(text) as NpmLock;
  const line = lineIndex(text);
  const out: LockedPackage[] = [];

  if (lock.packages) {
    const root = lock.packages[""] ?? {};
    const direct = new Set([...Object.keys(root.dependencies ?? {}), ...Object.keys(root.devDependencies ?? {}), ...Object.keys(root.optionalDependencies ?? {})]);

    for (const [key, entry] of Object.entries(lock.packages)) {
      const at = key.lastIndexOf("node_modules/");

      if (key === "" || at < 0 || entry.link) {
        // the project itself, workspace members and links
        continue;
      }

      const name = entry.name ?? key.slice(at + "node_modules/".length);

      if (notFromRegistry(entry.version, entry.resolved)) {
        continue;
      }

      out.push({
        ecosystem: "npm",
        name,
        version: entry.version!,
        manifest,
        line: line(Math.max(0, text.indexOf(JSON.stringify(key) + ":"))),
        direct: key === `node_modules/${name}` && direct.has(name),
        dev: Boolean(entry.dev),
        ...(privateRegistry(entry.resolved) && { registry: privateRegistry(entry.resolved)! }),
      });
    }

    return unique(out);
  }

  // lockfileVersion 1: a tree of dependencies.
  const walk = (deps: Record<string, NpmV1Entry>, depth: number, from: number) => {
    for (const [name, entry] of Object.entries(deps)) {
      if (notFromRegistry(entry.version)) {
        continue;
      }

      const offset = text.indexOf(JSON.stringify(name) + ":", from);
      const registry = privateRegistry(entry.resolved);

      out.push({ ecosystem: "npm", name, version: entry.version!, manifest, line: line(Math.max(0, offset)), ...(depth > 0 && { direct: false }), dev: Boolean(entry.dev), ...(registry && { registry }) });

      if (entry.dependencies) {
        walk(entry.dependencies, depth + 1, Math.max(0, offset));
      }
    }
  };

  walk(lock.dependencies ?? {}, 0, 0);

  return unique(out);
}

/** pnpm-lock.yaml, lockfile versions 5 to 9. Reads the keys of the `packages` section. */
export function parsePnpmLock(text: string, manifest: string): LockedPackage[] {
  const lines = text.split(/\r?\n/);
  const out: LockedPackage[] = [];
  let inPackages = false;
  let current: LockedPackage | null = null;

  for (const [i, raw] of lines.entries()) {
    if (/^\S/.test(raw)) {
      inPackages = /^packages:\s*$/.test(raw);
      current = null;
      continue;
    }

    if (!inPackages) {
      continue;
    }

    const key = /^ {2}(\S.*):\s*$/.exec(raw);

    if (key) {
      current = null;
      let id = key[1]!.replace(/^['"]|['"]$/g, "").replace(/^\//, "");

      id = id.replace(/\(.*$/, ""); // peer dependency suffix (v6+)
      let name: string;
      let version: string;
      // v5: /name/version or /@scope/name/version_peer; v6+: name@version
      const v5 = /^((?:@[^/@]+\/)?[^/@]+)\/(\d[^/_]*)(?:_.+)?$/.exec(id);
      const at = id.lastIndexOf("@");

      if (v5) {
        name = v5[1]!;
        version = v5[2]!;
      } else if (at > 0) {
        name = id.slice(0, at);
        version = id.slice(at + 1);
      } else {
        continue;
      }

      if (!isVersion(version) || name.includes(":")) {
        continue;
      }

      current = { ecosystem: "npm", name, version, manifest, line: i + 1 };
      out.push(current);
      continue;
    }

    const tarball = current && /^ {4}resolution:.*\btarball:\s*['"]?([^,}'"\s]+)/.exec(raw);

    if (current && tarball && privateRegistry(tarball[1])) {
      current.registry = privateRegistry(tarball[1])!;
    }

    if (current && /^ {4}dev:\s*true\s*$/.test(raw)) {
      current.dev = true;
    } else if (current && /^ {4}dev:\s*false\s*$/.test(raw)) {
      current.dev = false;
    }
  }

  return unique(out);
}

/** yarn.lock, classic (v1) and Berry. */
export function parseYarnLock(text: string, manifest: string): LockedPackage[] {
  const lines = text.split(/\r?\n/);
  const out: LockedPackage[] = [];
  let entry: { name: string; line: number; skip: boolean } | null = null;
  let last: LockedPackage | null = null;

  for (const [i, raw] of lines.entries()) {
    if (raw.startsWith("#") || raw.trim() === "") {
      continue;
    }

    if (/^\S/.test(raw)) {
      entry = null;
      last = null;

      if (raw.startsWith("__metadata")) {
        continue;
      }

      const first = raw.replace(/:\s*$/, "").split(",")[0]!.trim().replace(/^"|"$/g, "");
      const at = first.indexOf("@", 1);

      if (at <= 0) {
        continue;
      }

      const spec = first.slice(at + 1);

      entry = { name: first.slice(0, at), line: i + 1, skip: /^(workspace|file|link|portal|git|github|https?):/.test(spec) || spec.includes("#") };
      continue;
    }

    const m = /^ {2}version:?\s+"?([^"\s]+)"?\s*$/.exec(raw);

    if (entry && m) {
      if (!entry.skip && isVersion(m[1]!)) {
        out.push((last = { ecosystem: "npm", name: entry.name, version: m[1]!, manifest, line: entry.line }));
      }

      entry = null;
      continue;
    }

    // classic: resolved "https://host/…"; Berry: resolution: "name@npm:1.0.0" (registry in .yarnrc.yml, see npmrcScopes)
    const resolved = /^ {2}resolved:?\s+"?([^"\s#]+)/.exec(raw);

    if (last && resolved && privateRegistry(resolved[1])) {
      last.registry = privateRegistry(resolved[1])!;
    }
  }

  return unique(out);
}
