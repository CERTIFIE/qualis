import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { LogLevel, PluginFile, RulePackAnalysis } from "@qualis/plugin-api";
import { afterAll } from "vitest";
import createPlugin from "../src/index.js";
import { RULES } from "../src/rules.js";

export const APPLICATION = "module Shop\n  class Application < Rails::Application\n  end\nend\n";

const folders: string[] = [];

export function temporary(): string {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-brakeman-test-")));

  folders.push(folder);

  return folder;
}

afterAll(() => {
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

const ids = RULES.filter((rule) => rule.enabledByDefault).map((rule) => rule.id);

/** Runs the pack on a project; gives the issues of each file and what was logged. */
export async function analyse(
  contents: Record<string, string>,
  { rules = ids, options = {} }: { rules?: string[]; options?: Record<string, unknown> } = {},
) {
  const folder = temporary();
  const plugin = createPlugin();
  const logs: [LogLevel, string][] = [];
  const files: PluginFile[] = [];

  for (const [file, content] of Object.entries(contents)) {
    const absolutePath = path.join(folder, file);

    mkdirSync(path.dirname(absolutePath), { recursive: true });
    writeFileSync(absolutePath, content);

    if (/\.(?:rb|erb)$/.test(file)) {
      files.push({ path: file, absolutePath, language: file.endsWith(".erb") ? "erb" : "ruby" });
    }
  }

  const enabled = rules.map((id) => ({ id, params: {} }));
  const log = { log: (level: LogLevel, message: string) => logs.push([level, message]) };

  await plugin.prepare?.({ baseDir: folder, files, options, rules: enabled, log });

  const issues: Record<string, RulePackAnalysis["issues"]> = {};

  for (const file of files) {
    const result = await plugin.analyzeFile({ file, content: contents[file.path] ?? "", rules: enabled });

    if (result.issues.length > 0) {
      issues[file.path] = result.issues;
    }
  }

  await plugin.dispose?.();

  return { folder, issues, logs };
}
