// Private registries configured in .npmrc and NuGet.config.
import path from "node:path";
import { privateRegistry } from "./lock-model.js";
import type { ManifestRead } from "./lock-model.js";

/** Registries configured for a folder: the default one and those of scopes (`@acme`), private ones only. */
interface RegistryConfig {
  all?: string;
  scopes: Map<string, string>;
}

/** Reads `.npmrc` (`registry=`, `@scope:registry=`) and `.yarnrc.yml` (`npmRegistryServer`, `npmScopes`). */
export function parseRegistryConfig(npmrc: string | null, yarnrc: string | null): RegistryConfig {
  const config: RegistryConfig = { scopes: new Map() };

  for (const raw of (npmrc ?? "").split(/\r?\n/)) {
    const m = /^\s*(?:(@[^:\s]+):)?registry\s*=\s*(\S+)/.exec(raw);
    const host = m && privateRegistry(m[2]);

    if (!m || !host) {
      continue;
    }

    if (m[1]) {
      config.scopes.set(m[1].toLowerCase(), host);
    } else {
      config.all = host;
    }
  }

  let scope: string | null = null;

  for (const raw of (yarnrc ?? "").split(/\r?\n/)) {
    const top = /^npmRegistryServer:\s*["']?([^"'\s]+)/.exec(raw);

    if (top && privateRegistry(top[1])) {
      config.all = privateRegistry(top[1])!;
    }

    const scopeLine = /^ {2}["']?@?([^"':\s]+)["']?:\s*$/.exec(raw);

    if (scopeLine) {
      scope = `@${scopeLine[1]!.toLowerCase()}`;
    } else if (/^\S/.test(raw)) {
      scope = null;
    }

    const server = /^ {4}npmRegistryServer:\s*["']?([^"'\s]+)/.exec(raw);

    if (scope && server && privateRegistry(server[1])) {
      config.scopes.set(scope, privateRegistry(server[1])!);
    }
  }

  return config;
}

/** Marks the npm packages of a manifest that a private registry of the folder serves (`.npmrc`, `.yarnrc.yml`). */
export async function markPrivateRegistries(manifests: ManifestRead[], read: (rel: string) => Promise<string>): Promise<void> {
  const configs = new Map<string, RegistryConfig>();
  const configOf = async (dir: string): Promise<RegistryConfig> => {
    let config = configs.get(dir);

    if (!config) {
      const at = (name: string) => (dir === "." ? name : `${dir}/${name}`);
      const [npmrc, yarnrc] = await Promise.all([read(at(".npmrc")).catch(() => null), read(at(".yarnrc.yml")).catch(() => null)]);

      config = parseRegistryConfig(npmrc, yarnrc);
      configs.set(dir, config);
    }

    return config;
  };

  for (const m of manifests.filter((m) => m.ecosystem === "npm")) {
    // The manifest's folder, then the project root (settings of a workspace root apply to its members).
    const own = await configOf(path.posix.dirname(m.path));
    const root = await configOf(".");

    for (const p of m.packages) {
      if (p.registry) {
        continue;
      }

      const scope = p.name.startsWith("@") ? p.name.slice(0, p.name.indexOf("/")).toLowerCase() : null;
      const host = (scope && (own.scopes.get(scope) ?? root.scopes.get(scope))) || own.all || root.all;

      if (host) {
        p.registry = host;
      }
    }
  }
}
