/** Registries configured for a folder: the default one and those of scopes (`@acme`), private ones only. */
export type RegistryConfig = {
  all?: string;
  scopes: Map<string, string>;
};

/** The registries packages come from: which are private, and which a folder's configuration names. */
export class Registries {
  /** Registries whose packages are public: their names may be sent to the advisory databases. */
  private static readonly PUBLIC_REGISTRIES = new Set([
    "registry.npmjs.org",
    "registry.yarnpkg.com",
    "registry.npmjs.com",
    "rubygems.org",
    "index.rubygems.org",
  ]);

  /** The host of a registry URL when it is not a public registry, otherwise undefined. */
  static privateRegistry(url: string | undefined): string | undefined {
    if (!url || !/^https?:\/\//i.test(url)) {
      return undefined;
    }

    try {
      const host = new URL(url).hostname.toLowerCase();

      return Registries.PUBLIC_REGISTRIES.has(host) ? undefined : host;
    } catch {
      return undefined;
    }
  }

  /** Reads `.npmrc` (`registry=`, `@scope:registry=`) and `.yarnrc.yml` (`npmRegistryServer`, `npmScopes`). */
  static parseConfig(npmrc: string | null, yarnrc: string | null): RegistryConfig {
    const config: RegistryConfig = { scopes: new Map() };

    Registries.readNpmrc(npmrc ?? "", config);
    Registries.readYarnrc(yarnrc ?? "", config);

    return config;
  }

  private static readNpmrc(npmrc: string, config: RegistryConfig): void {
    for (const raw of npmrc.split(/\r?\n/)) {
      const m = /^\s*(?:(@[^:\s]+):)?registry\s*=\s*(\S+)/.exec(raw);
      const host = m && Registries.privateRegistry(m[2]);

      if (!m || !host) {
        continue;
      }

      if (m[1]) {
        config.scopes.set(m[1].toLowerCase(), host);
      } else {
        config.all = host;
      }
    }
  }

  private static readYarnrc(yarnrc: string, config: RegistryConfig): void {
    let scope: string | null = null;

    for (const raw of yarnrc.split(/\r?\n/)) {
      const top = Registries.privateRegistry(/^npmRegistryServer:\s*["']?([^"'\s]+)/.exec(raw)?.[1]);

      if (top) {
        config.all = top;
      }

      const scopeLine = /^ {2}["']?@?([^"':\s]+)["']?:\s*$/.exec(raw);

      if (scopeLine?.[1]) {
        scope = `@${scopeLine[1].toLowerCase()}`;
      } else if (/^\S/.test(raw)) {
        scope = null;
      }

      const server = Registries.privateRegistry(/^ {4}npmRegistryServer:\s*["']?([^"'\s]+)/.exec(raw)?.[1]);

      if (scope && server) {
        config.scopes.set(scope, server);
      }
    }
  }
}
