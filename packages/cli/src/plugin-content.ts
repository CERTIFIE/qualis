import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The content of a plugin the analysed project provides, as a digest: the folder of the plugin (or its package), the
 * files its code names elsewhere in the project and the packages it imports, with theirs. What cannot be read whole
 * has no digest: it leaves the project, also through a link, is not a regular file, or is over the limits.
 */
export class PluginContent {
  static readonly MAX_FILES = 10_000;
  static readonly MAX_BYTES = 128 * 1024 * 1024;

  /** Code that can import packages; type declarations (`.d.ts`) run nothing. */
  private static readonly SCRIPT = /(?<!\.d)\.[cm]?[jt]sx?$/;
  private static readonly QUOTED_PATH = /["'`](\.{1,2}\/[^"'`\n]*)["'`]/g;
  private static readonly IMPORTED = /\b(?:from|import|require(?:\.resolve)?)(?:\s*\()?\s*["'`]([^"'`\n]+)["'`]/g;
  private static readonly PACKAGE = /^(?:@[\w.~-]+\/)?[\w~-][\w.~-]*/;

  /** Each path that was read, with the real one (a link can be pointed elsewhere) and the digest of its content. */
  private readonly entries = new Map<string, string>();
  private readonly seen = new Set<string>();
  private readonly queue: string[] = [];
  private bytes = 0;

  /** @param root real path of the analysed folder: nothing outside it is read */
  private constructor(private readonly root: string) {}

  /** The digest of the plugins that start from `files` (absolute paths); null when one cannot be read whole. */
  static digest(folder: string, files: readonly string[]): string | null {
    try {
      const content = new PluginContent(realpathSync(folder));

      for (const file of files) {
        content.addPlugin(file);
      }

      return content.read();
    } catch {
      return null;
    }
  }

  /** The folder of a plugin's file: its package, or the folder it is in. */
  private addPlugin(file: string): void {
    this.add(file);

    const real = realpathSync(file);

    if (statSync(real).isFile()) {
      this.add(this.packageFolder(path.dirname(real)) ?? path.dirname(real));
    }
  }

  /** The nearest folder with a package.json, below the analysed folder. */
  private packageFolder(from: string): string | null {
    for (let dir = from; dir !== this.root && path.dirname(dir) !== dir; dir = path.dirname(dir)) {
      if (existsSync(path.join(dir, "package.json"))) {
        return dir;
      }
    }

    return null;
  }

  private read(): string {
    for (let next = this.queue.pop(); next !== undefined; next = this.queue.pop()) {
      this.visit(next);
    }

    const lines = [...this.entries].map(([file, entry]) => JSON.stringify([file, entry])).sort();

    return createHash("sha256").update(lines.join("\n")).digest("hex");
  }

  private add(file: string): void {
    if (!this.entries.has(this.name(file))) {
      this.queue.push(file);
    }
  }

  private name(file: string): string {
    return path.relative(this.root, file);
  }

  private visit(file: string): void {
    const real = realpathSync(file);

    if (real !== this.root && !real.startsWith(this.root + path.sep)) {
      throw new Error(`${file} is outside the analysed folder`);
    }

    this.entries.set(this.name(file), this.name(real));

    if (this.seen.has(real)) {
      return;
    }

    this.seen.add(real);

    if (this.seen.size > PluginContent.MAX_FILES) {
      throw new Error("Too many files");
    }

    if (statSync(real).isDirectory()) {
      this.visitFolder(real);
    } else {
      this.visitFile(real);
    }
  }

  /** The packages in `node_modules` are read when the code imports them, not all those installed. */
  private visitFolder(folder: string): void {
    for (const name of readdirSync(folder)) {
      if (name !== "node_modules") {
        this.add(path.join(folder, name));
      }
    }
  }

  private visitFile(file: string): void {
    const info = statSync(file);

    this.bytes += info.size;

    if (!info.isFile() || this.bytes > PluginContent.MAX_BYTES) {
      throw new Error(`${file} cannot be read whole`);
    }

    const content = readFileSync(file);

    this.entries.set(`${this.name(file)}\0content`, createHash("sha256").update(content).digest("hex"));

    if (!content.subarray(0, 8000).includes(0)) {
      this.follow(file, content.toString("utf8"));
    }
  }

  /** The files and the packages the code of a file names. */
  private follow(file: string, text: string): void {
    for (const [, named = ""] of text.matchAll(PluginContent.QUOTED_PATH)) {
      this.addNamed(path.resolve(path.dirname(file), named), file);
    }

    if (!PluginContent.SCRIPT.test(file)) {
      return;
    }

    for (const [, specifier = ""] of text.matchAll(PluginContent.IMPORTED)) {
      this.addImported(specifier, file);
    }
  }

  /** A path the code names, also without its extension; not a folder the file is in, which is only a starting point. */
  private addNamed(named: string, from: string): void {
    const found = [named, ...[".js", ".cjs", ".mjs", ".json", ".node", ".ts"].map((extension) => named + extension)];

    for (const file of found.filter((candidate) => existsSync(candidate))) {
      if (!`${from}${path.sep}`.startsWith(path.join(file, path.sep))) {
        this.add(file);
      } else if (existsSync(path.join(file, "index.js"))) {
        this.add(path.join(file, "index.js"));
      }
    }
  }

  private addImported(specifier: string, from: string): void {
    if (path.isAbsolute(specifier)) {
      this.addNamed(specifier, from);
    } else if (URL.canParse(specifier) && new URL(specifier).protocol === "file:") {
      this.addNamed(fileURLToPath(specifier), from);
    } else if (specifier.startsWith("#")) {
      // An entry of `imports` in package.json, which can name any file.
      this.add(createRequire(from).resolve(specifier));
    } else if (!isBuiltin(specifier)) {
      this.addPackage(PluginContent.PACKAGE.exec(specifier)?.[0], from);
    }
  }

  /** The package as Node.js finds it, in the folders above the file; one that is not installed is not code. */
  private addPackage(name: string | undefined, from: string): void {
    const above = path.dirname(from);

    if (name === undefined || above === from) {
      return;
    }

    const folder = path.join(above, "node_modules", name);

    if (existsSync(folder)) {
      this.add(folder);
    } else {
      this.addPackage(name, above);
    }
  }
}
