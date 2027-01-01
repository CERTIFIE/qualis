import { readdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import type { EvidenceEntry } from "./evidence-entry";

/** The compliance evidence of a project folder, `.qualis/evidence/<fingerprint>/`; the UI only reads it. */
export class EvidenceFolders {
  static readonly REPORT = "report.json";
  private static readonly PAGE = "evidence.html";
  private static readonly PDF = "evidence.pdf";

  /** The folders that hold a document and its data. Links are left out: they could lead out of the project. */
  static async list(project: string): Promise<EvidenceEntry[]> {
    const root = path.join(/*turbopackIgnore: true*/ project, ".qualis", "evidence");

    if (!(await EvidenceFolders.isInside(project, root))) {
      return [];
    }

    const found = await readdir(root, { withFileTypes: true }).catch(() => []);
    const folders = found.filter((e) => e.isDirectory() && !e.name.startsWith("."));
    const entries = await Promise.all(folders.map((e) => EvidenceFolders.entry(e.name, path.join(root, e.name))));

    return entries.filter((entry) => entry !== null);
  }

  /** The content of a file of an evidence; null when it has no such file. */
  static async file(project: string, id: string, name: string): Promise<Buffer | null> {
    const entry = (await EvidenceFolders.list(project)).find((e) => e.id === id);

    if (!entry || !EvidenceFolders.names(entry).includes(name)) {
      return null;
    }

    return readFile(path.join(/*turbopackIgnore: true*/ entry.folder, name)).catch(() => null);
  }

  private static names({ hasPage, hasPdf }: EvidenceEntry): string[] {
    return [
      EvidenceFolders.REPORT,
      ...(hasPage ? [EvidenceFolders.PAGE] : []),
      ...(hasPdf ? [EvidenceFolders.PDF] : []),
    ];
  }

  private static async entry(id: string, folder: string): Promise<EvidenceEntry | null> {
    const found = await readdir(folder, { withFileTypes: true }).catch(() => []);
    const files = new Set(found.filter((e) => e.isFile()).map((e) => e.name));
    const hasPage = files.has(EvidenceFolders.PAGE);
    const hasPdf = files.has(EvidenceFolders.PDF);

    return files.has(EvidenceFolders.REPORT) && (hasPage || hasPdf) ? { id, folder, hasPage, hasPdf } : null;
  }

  private static async isInside(project: string, folder: string): Promise<boolean> {
    try {
      return (await realpath(folder)).startsWith((await realpath(project)) + path.sep);
    } catch {
      return false;
    }
  }
}
