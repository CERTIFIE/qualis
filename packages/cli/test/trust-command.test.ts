import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TrustCommand } from "../src/commands/trust-command.js";
import { TrustStore } from "../src/trust-store.js";
import { Trust } from "../src/trust.js";

const decideTrust = Trust.decide.bind(Trust);

let root: string;
let project: string;
let store: TrustStore;

const request = { project: "", commands: ["npm test"], plugins: [] };
const never = () => {
  throw new Error("asked");
};
const answering =
  (answer: string, written: string[] = []) =>
  () => ({
    ask: () => Promise.resolve(answer),
    write: (t: string) => void written.push(t),
    close: () => undefined,
  });

const run = (args: string[]) => {
  const out: string[] = [];
  const code = new TrustCommand(store, (t) => void out.push(t)).run(args);

  return { code, text: out.join("") };
};

/** Remembers an answer to the question about `request`. */
const save = (folder: string, trusted: boolean, now?: Date) =>
  store.save(folder, store.fingerprint(folder, [request]) ?? "", trusted, now);

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-trust-command-")));
  project = path.join(root, "project");
  mkdirSync(project);
  store = new TrustStore(path.join(root, "qualis.config.json"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("decideTrust with a remembered answer", () => {
  it("remembers the answer given on a terminal and does not ask again", async () => {
    const written: string[] = [];
    const memory = { folder: project, store };
    const notices: string[] = [];

    expect(
      await decideTrust([request], { flag: false, interactive: true, prompt: answering("y", written), memory }),
    ).toBe(true);

    expect(written.join("")).toContain("qualis trust revoke forgets it");

    expect(
      await decideTrust([request], {
        flag: false,
        interactive: false,
        prompt: never,
        memory,
        notice: (t) => void notices.push(t),
      }),
    ).toBe(true);

    expect(notices.join("")).toContain("Trusted: remembered answer");
  });

  it("remembers a no, asks again when what would run changes, and saves nothing without a terminal", async () => {
    const memory = { folder: project, store };

    await decideTrust([request], { flag: false, interactive: true, prompt: answering("n"), memory });

    expect(
      await decideTrust([request], { flag: false, interactive: true, prompt: never, memory, notice: () => undefined }),
    ).toBe(false);

    const changed = { ...request, commands: ["npm run other"] };

    expect(await decideTrust([changed], { flag: false, interactive: false, prompt: never, memory })).toBe(false);
    expect(store.find(project, [changed])).toBeNull();
  });

  it("is not consulted with --trust, and nothing is remembered then", async () => {
    expect(
      await decideTrust([request], {
        flag: true,
        interactive: true,
        prompt: never,
        memory: { folder: project, store },
      }),
    ).toBe(true);

    expect(store.list()).toEqual([]);
  });
});

describe("qualis trust", () => {
  it("lists the remembered answers", () => {
    expect(run(["list"])).toEqual({ code: 0, text: "No answer to the trust question is remembered.\n" });

    save(project, true, new Date("2026-12-29T10:00:00Z"));

    expect(run(["list"]).text).toContain(`2026-12-29`);
    expect(run(["list"]).text).toContain(project);
  });

  it("revokes the answer for a folder", () => {
    save(project, false);

    expect(run(["revoke", project]).text).toContain("Forgot the answer");
    expect(run(["revoke", project]).text).toContain("No answer is remembered");
    expect(store.list()).toEqual([]);
  });

  it("shows the usage for anything else", () => {
    expect(run([])).toEqual({ code: 2, text: TrustCommand.USAGE });
    expect(run(["list", "x"]).code).toBe(2);
    expect(run(["revoke", "a", "b"]).code).toBe(2);
  });
});
