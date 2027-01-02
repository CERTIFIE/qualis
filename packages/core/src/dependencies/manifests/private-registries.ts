import path from "node:path";
import { Registries, type RegistryConfig } from "../registries.js";
import type { ManifestRead } from "./manifest-read.js";

/** Marks the npm packages a private registry of their folder serves (`.npmrc`, `.yarnrc.yml`). */
export class PrivateRegistries {
  private readonly configs = new Map<string, RegistryConfig>();

  private constructor(private readonly read: (rel: string) => Promise<string>) {}

  /** `read` reads a file of the project, and rejects for one that must not be read. */
  static async mark(manifests: ManifestRead[], read: (rel: string) => Promise<string>): Promise<void> {
    const registries = new PrivateRegistries(read);

    for (const m of manifests.filter(({ ecosystem }) => ecosystem === "npm")) {
      // The manifest's folder, then the project root (settings of a workspace root apply to its members).
      const own = await registries.configOf(path.posix.dirname(m.path));
      const root = await registries.configOf(".");

      for (const p of m.packages.filter(({ registry }) => !registry)) {
        const scope = p.name.startsWith("@") ? p.name.slice(0, p.name.indexOf("/")).toLowerCase() : null;
        const host = (scope && (own.scopes.get(scope) ?? root.scopes.get(scope))) || own.all || root.all;

        if (host) {
          p.registry = host;
        }
      }
    }
  }

  private async configOf(dir: string): Promise<RegistryConfig> {
    const known = this.configs.get(dir);

    if (known) {
      return known;
    }

    const at = (name: string) => (dir === "." ? name : `${dir}/${name}`);
    const [npmrc, yarnrc] = await Promise.all([
      this.read(at(".npmrc")).catch(() => null),
      this.read(at(".yarnrc.yml")).catch(() => null),
    ]);
    const config = Registries.parseConfig(npmrc, yarnrc);

    this.configs.set(dir, config);

    return config;
  }
}
