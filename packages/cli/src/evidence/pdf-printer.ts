import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { findExecutable } from "@qualis/plugin-api";

/** Prints an HTML file to PDF with the Chrome, Chromium or Edge of the computer, without a window. */
export class PdfPrinter {
  private static readonly TIMEOUT_MS = 60_000;
  private static readonly PROGRAMS = [
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
    "microsoft-edge",
    "chrome",
    "msedge",
  ];
  private static readonly WINDOWS_FOLDERS = ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"];
  private static readonly WINDOWS_PROGRAMS = [
    String.raw`Google\Chrome\Application\chrome.exe`,
    String.raw`Microsoft\Edge\Application\msedge.exe`,
  ];
  private static readonly MAC_PROGRAMS = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ];

  private constructor(private readonly browser: string) {}

  /** The printer; null when the computer has no browser. `QUALIS_BROWSER` names one that is not found by itself. */
  static find(env: NodeJS.ProcessEnv = process.env): PdfPrinter | null {
    const chosen = env["QUALIS_BROWSER"];

    if (chosen) {
      if (!existsSync(chosen)) {
        throw new Error(`QUALIS_BROWSER: no such file: ${chosen}`);
      }

      return new PdfPrinter(chosen);
    }

    const windows = PdfPrinter.WINDOWS_FOLDERS.flatMap((name) => env[name] ?? []).flatMap((folder) =>
      PdfPrinter.WINDOWS_PROGRAMS.map((program) => path.join(folder, program)),
    );
    const found =
      [...PdfPrinter.MAC_PROGRAMS, ...windows].find((file) => existsSync(file)) ??
      PdfPrinter.PROGRAMS.map((name) => findExecutable(name, env)).find((file) => file !== undefined);

    return found === undefined ? null : new PdfPrinter(found);
  }

  /** Writes `pdf` from `html`, with a browser profile of its own that is deleted afterwards. */
  async print(html: string, pdf: string): Promise<void> {
    const profile = await mkdtemp(path.join(tmpdir(), "qualis-browser-"));
    // Chrome refuses to run as root with its sandbox, as in most CI containers. The page runs no script.
    const asRoot = process.getuid?.() === 0 ? ["--no-sandbox"] : [];

    try {
      await promisify(execFile)(
        this.browser,
        [
          "--headless",
          "--disable-gpu",
          "--no-first-run",
          // The page is a file and names nothing outside it: the browser reaches no host.
          "--host-resolver-rules=MAP * ~NOTFOUND",
          "--no-pdf-header-footer",
          ...asRoot,
          `--user-data-dir=${profile}`,
          `--print-to-pdf=${pdf}`,
          pathToFileURL(html).href,
        ],
        { timeout: PdfPrinter.TIMEOUT_MS },
      );
    } catch (error) {
      throw new Error(`${this.browser} could not print the PDF: ${(error as Error).message}`, { cause: error });
    } finally {
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }

    if (!existsSync(pdf)) {
      throw new Error(`${this.browser} did not write the PDF`);
    }
  }
}
