import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { readManifest } from "./workspace.mjs";

/** The release/ folder of a checkout, emptied: the artifacts and, until `close`, the work in progress in tmp/. */
export class ReleaseFolder {
  /** `npm pack --json` lists every file of a package: with the pages of all the rules, more than the 1 MiB of Node.js. */
  static MAX_OUTPUT = 64 * 1024 * 1024;

  /** @param {string} root */
  constructor(root) {
    const out = path.join(root, "release");

    this.root = root;
    this.npm = path.join(out, "npm");
    this.npmjs = path.join(out, "npmjs");
    this.assets = path.join(out, "assets");
    this.tmp = path.join(out, "tmp");
    rmSync(out, { recursive: true, force: true });

    for (const dir of [this.npm, this.npmjs, this.assets, this.tmp]) {
      mkdirSync(dir, { recursive: true });
    }

    this.version = readManifest(path.join(root, "package.json")).version;
  }

  /**
   * Runs a command and returns what it prints.
   *
   * @param {string} command
   * @param {string[]} args
   * @param {string} cwd
   */
  run(command, args, cwd = this.root) {
    return execFileSync(command, args, {
      cwd,
      stdio: ["ignore", "pipe", "inherit"],
      encoding: "utf8",
      maxBuffer: ReleaseFolder.MAX_OUTPUT,
    }).trim();
  }

  /**
   * Packs the `package` folder of a work folder with npm; returns the name of the tarball.
   *
   * @param {string} work
   * @param {string} destination
   */
  npmPack(work, destination) {
    const output = this.run("npm", ["pack", "--json", "--pack-destination", destination, "./package"], work);
    const [packed] = /** @type {{ filename: string }[]} */ (JSON.parse(output));

    if (packed === undefined) {
      throw new Error(`npm pack made no package of ${work}.`);
    }

    return packed.filename;
  }

  /**
   * Packs a package published on every registry, with a copy among the assets; returns the name of the tarball.
   *
   * @param {string} work
   */
  packScoped(work) {
    const filename = this.npmPack(work, this.npm);

    cpSync(path.join(this.npm, filename), path.join(this.assets, filename));

    return filename;
  }

  /**
   * Apache-2.0 section 4: every redistributed package carries the license and the attribution notices.
   *
   * @param {string} folder
   */
  addLicense(folder) {
    for (const file of ["LICENSE", "NOTICE"]) {
      cpSync(path.join(this.root, file), path.join(folder, file));
    }
  }

  /** Writes the checksums of the assets and removes the work in progress. */
  close() {
    const sums = readdirSync(this.assets)
      .sort()
      .map((file) => {
        const content = readFileSync(path.join(this.assets, file));

        return `${createHash("sha256").update(content).digest("hex")}  ${file}`;
      });

    writeFileSync(path.join(this.assets, "SHA256SUMS.txt"), `${sums.join("\n")}\n`);
    rmSync(this.tmp, { recursive: true, force: true });
  }
}
