import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { vi } from "vitest";
import { DEMO_NOW, DemoWorkspace } from "./demo-workspace.ts";

/** The demo projects in a folder of their own, shown by the UI's store, at the time the demo is looked at. */
export class DemoUi {
  /** Where the projects are. */
  readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  /** Call it before importing the UI: lib/workspace.ts reads the folder when it loads. */
  static async start(options: { edgeCases?: boolean; evidence?: boolean } = {}): Promise<DemoUi> {
    const root = await realpath(await mkdtemp(path.join(tmpdir(), "qualis-demo-")));

    const workspace = new DemoWorkspace(root);

    workspace.write();

    if (options.edgeCases) {
      workspace.addEdgeCases();
    }

    if (options.evidence) {
      workspace.addEvidence();
    }

    vi.stubEnv("QUALIS_FOLDERS", "");
    vi.stubEnv("QUALIS_BROWSE_ROOT", root);
    vi.useFakeTimers({ now: new Date(DEMO_NOW), toFake: ["Date"] });

    return new DemoUi(root);
  }

  async stop(): Promise<void> {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await rm(this.root, { recursive: true, force: true });
  }
}
