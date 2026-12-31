import { describe, expect, it } from "vitest";
import { inLines, linesOf } from "./helpers.js";

describe("code built from strings", () => {
  it("reports eval on the global object only", async () => {
    const lines = await inLines("no-eval", [
      "eval(a);",
      "window.eval(a);",
      "globalThis.eval(a);",
      "engine.eval(a);",
      "window.run(a);",
      "handlers[0](a);",
    ]);

    expect(lines).toEqual([1, 2, 3]);
  });

  it("reports strings given to the timers and to Function", async () => {
    const lines = await inLines("no-implied-eval", [
      'setTimeout("run()", 1);',
      "window.setTimeout(`run(${a})`, 1);",
      'setInterval("run" + a, 1);',
      'setTimeout((a + "()"), 1);',
      'Function("return 1");',
      'clock.setTimeout("run()", 1);',
      "setTimeout();",
      "setTimeout(a + b, 1);",
      "setTimeout(run, 1);",
      'timers[0]("run()");',
      'window.alert("run()");',
      'new Other("return 1");',
    ]);

    expect(lines).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("shell commands", () => {
  const RULE = "no-os-command-injection";

  it("resolves every way of importing child_process", async () => {
    const lines = await inLines(RULE, [
      'import cp from "child_process";',
      'import * as all from "node:child_process";',
      'import { exec as run, spawn } from "node:child_process";',
      'import old = require("child_process");',
      "cp.exec(cmd);",
      "all.execSync(cmd);",
      "run(cmd);",
      "old.exec(cmd);",
      'require("child_process").exec(cmd);',
      "cp(cmd);",
      "all[name](cmd);",
      "run();",
      "other.exec(cmd);",
      "spawn(cmd);",
    ]);

    expect(lines).toEqual([5, 6, 7, 8, 9]);
  });

  it("reports spawn and execFile only with a shell", async () => {
    const lines = await inLines(RULE, [
      'import { spawn, execFile } from "node:child_process";',
      "spawn(cmd, { shell: true });",
      'execFile(cmd, [], { "shell": "/bin/sh" });',
      "spawn(cmd, { shell: false });",
      "spawn(cmd, { cwd: dir, ...options });",
      "spawn(cmd, options);",
      'spawn("ls", { shell: true });',
    ]);

    expect(lines).toEqual([2, 3]);
  });

  it("follows const aliases, not other variables", async () => {
    const lines = await inLines(RULE, [
      'import cp, { exec } from "node:child_process";',
      'import { promisify, inspect } from "node:util";',
      "const byMember = cp.exec;",
      "const twice = byMember;",
      "const promised = promisify(cp.exec);",
      "const inspected = inspect(exec);",
      "let changing = exec;",
      "const literal = 1;",
      "byMember(cmd);",
      "twice(cmd);",
      "promised(cmd);",
      "inspected(cmd);",
      "changing(cmd);",
      "literal(cmd);",
      "unknown(cmd);",
    ]);

    expect(lines).toEqual([9, 10, 11]);
  });

  it("stops following aliases after a few steps", async () => {
    const lines = await inLines(RULE, [
      'import { exec } from "node:child_process";',
      "const a = exec; const b = a; const c = b; const d = c; const e = d; const f = e; const g = f;",
      "d(cmd);",
      "g(cmd);",
    ]);

    expect(lines).toEqual([3]);
  });

  it("accepts commands made of constants", async () => {
    const lines = await inLines(RULE, [
      'import { exec } from "node:child_process";',
      'exec(("ls " + "-la"));',
      "exec(`ls`);",
      "const N = 5;",
      "const LIST = `ls -${N}`;",
      "exec(LIST);",
      "exec(`ls ${dir}`);",
      'exec("ls " + dir);',
      "exec(dir - 1);",
    ]);

    expect(lines).toEqual([7, 8, 9]);
  });

  // Without and with the type checker, which resolves the names in another way.
  it.each([{ typeCheck: false }, {}, { ext: ".js" }])("follows a name taken out of require (%o)", async (options) => {
    const lines = await linesOf(
      RULE,
      [
        'const { exec } = require("child_process");',
        'const { execSync: run, spawn } = require("node:child_process");',
        "exec(cmd);",
        "run(cmd);",
        'exec("ls");',
        "function own(exec) {",
        "  exec(cmd);",
        "}",
        "function inner() {",
        "  const { exec } = tools;",
        "  exec(cmd);",
        "}",
        "function deep() {",
        '  const { nested: { exec } } = require("child_process");',
        "  exec(cmd);",
        "}",
        "const later = exec;",
        "later(cmd);",
      ].join("\n"),
      options,
    );

    expect(lines).toEqual([3, 4, 18]);
  });
});

describe("cryptography and TLS", () => {
  it("follows a hash and a cipher taken out of require", async () => {
    const code = [
      'const { createHash, createCipheriv: cipher } = require("node:crypto");',
      'createHash("md5");',
      'cipher("des-ecb", key, iv);',
      "function own(createHash) {",
      '  createHash("md5");',
      "}",
    ];

    expect(await inLines("no-weak-hash", code)).toEqual([2]);
    expect(await inLines("no-weak-cipher", code)).toEqual([3]);
  });

  it("reports disabled certificate checks", async () => {
    const lines = await inLines("no-tls-verification-disabled", [
      "connect({ rejectUnauthorized: false });",
      'connect({ ["rejectUnauthorized"]: false });',
      'process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";',
      'process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;',
      'process.env.NODE_TLS_REJECT_UNAUTHORIZED = "1";',
      "process.env.NODE_TLS_REJECT_UNAUTHORIZED = value;",
      'process.env.OTHER = "0";',
      'process.env[NAME] = "0";',
      "connect({ rejectUnauthorized: true, [name]: false });",
      'NODE_TLS_REJECT_UNAUTHORIZED = "0";',
    ]);

    expect(lines).toEqual([1, 2, 3, 4]);
  });

  it("reports weak hashes of the crypto module", async () => {
    const lines = await inLines("no-weak-hash", [
      'import { createHash, randomBytes } from "node:crypto";',
      'createHash("md5");',
      'createHash("RSA-SHA1");',
      'createHash("sha256");',
      "createHash();",
      "createHash(name);",
      'randomBytes("md5");',
      'crypto.createHash("sha1");',
      'other.createHash("sha1");',
      'a.crypto.createHash("sha1");',
    ]);

    expect(lines).toEqual([2, 3, 8]);
    expect(await inLines("no-weak-hash", ['createHash("md5");'])).toEqual([]);
  });

  it("reports weak ciphers whatever the object they are called on", async () => {
    const lines = await inLines("no-weak-cipher", [
      'createCipheriv("rc4", key, iv);',
      'crypto.createDecipheriv("aes-128-ecb", key, iv);',
      'createCipheriv("aes-256-gcm", key, iv);',
      "createCipheriv(name, key, iv);",
      "createCipheriv();",
      'create("rc4");',
      'ciphers[0]("rc4");',
    ]);

    expect(lines).toEqual([1, 2]);
  });
});

describe("credentials", () => {
  it("reads variables, properties, parameters and assignments", async () => {
    const lines = await inLines("no-hardcoded-credentials", [
      'let password = "S3cr3t!2024";',
      'const o = { "password": "S3cr3t!2024" };',
      'const p = { ["password"]: "S3cr3t!2024" };',
      'class A { password = "S3cr3t!2024"; }',
      'class B { #password = ("S3cr3t!2024"); }',
      'function f(password = "S3cr3t!2024") {}',
      'password = "S3cr3t!2024";',
      'this.password = "S3cr3t!2024";',
      'const { password: q } = "S3cr3t!2024";',
      'this["password"] = "S3cr3t!2024";',
      'const r = { [password]: "S3cr3t!2024", [`password`]: 1 };',
      "const s = { password: read() };",
      "let secret;",
      'function g({ password } = "S3cr3t!2024") {}',
    ]);

    expect(lines).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("HTML sinks", () => {
  it("reports variable data only", async () => {
    const lines = await inLines("no-unsafe-html-sink", [
      "el.innerHTML = html;",
      "el.outerHTML += html;",
      'el.innerHTML = "<b>" + "</b>";',
      "el.title = html;",
      "innerHTML = html;",
      "same = el.innerHTML === html;",
      'document.write("<b>", html);',
      'document.writeln("<b>");',
      "stream.write(html);",
      'el.insertAdjacentHTML("beforeend", html);',
      'el.insertAdjacentHTML("beforeend", "<b></b>");',
      'el.insertAdjacentHTML("beforeend");',
      "write(html);",
    ]);

    expect(lines).toEqual([1, 2, 7, 10]);
  });

  it("asks to review dangerouslySetInnerHTML unless its value is seen to be constant", async () => {
    const lines = await linesOf(
      "dangerous-html-review",
      [
        "const a = <p dangerouslySetInnerHTML />;",
        'const b = <p dangerouslySetInnerHTML="x" />;',
        "const c = <p dangerouslySetInnerHTML={value} />;",
        "const d = <p dangerouslySetInnerHTML={{ ...value }} />;",
        'const e = <p dangerouslySetInnerHTML={{ other: 1, __html: "x" }} />;',
        "const f = <p title={value} />;",
      ].join("\n"),
      { ext: ".tsx", typeCheck: false },
    );

    expect(lines).toEqual([1, 2, 3, 4]);
  });
});
