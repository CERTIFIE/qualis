import { afterEach, describe, expect, it } from "vitest";
import { FakeCheckout, NO_SHELL } from "./script-kit.js";

let checkout: FakeCheckout;

afterEach(() => checkout.remove());

describe("copy-grammar.mjs", () => {
  it.each([
    ["csharp", "tree-sitter-c-sharp", "tree-sitter-c_sharp.wasm"],
    ["ruby", "tree-sitter-ruby", "tree-sitter-ruby.wasm"],
  ])("copies the grammar and its license into the %s plugin", (plugin, grammar, wasm) => {
    const module = `plugins/${plugin}/node_modules/${grammar}`;

    checkout = new FakeCheckout(`plugins/${plugin}/scripts`);
    checkout.write(`${module}/package.json`, { name: grammar });
    checkout.write(`${module}/${wasm}`, "wasm");
    checkout.write(`${module}/LICENSE`, "MIT");

    expect(checkout.run(`plugins/${plugin}/scripts/copy-grammar.mjs`)).toEqual({ status: 0, stdout: "", stderr: "" });
    expect(checkout.read(`plugins/${plugin}/grammar/${wasm}`)).toBe("wasm");
    expect(checkout.read(`plugins/${plugin}/grammar/LICENSE`)).toBe("MIT");
  });
});

describe.skipIf(NO_SHELL)("build-dotnet.mjs", () => {
  const SCRIPT = "plugins/roslyn/scripts/build-dotnet.mjs";
  const SKIPPED = {
    status: 0,
    stdout: "@qualis/plugin-roslyn: .NET SDK not found, the Roslyn rule pack is not built.\n",
    stderr: "",
  };

  const start = () => {
    checkout = new FakeCheckout("plugins/roslyn/scripts");
  };

  it("skips the build without dotnet, and never looks for it in the current folder", () => {
    start();
    checkout.write("dotnet", "#!/bin/sh\necho hijacked");

    expect(checkout.run(SCRIPT, [], {}, "/nowhere::.")).toEqual(SKIPPED);
  });

  it("skips the build when dotnet has no SDK", () => {
    start();
    checkout.command("dotnet", "exit 1");

    expect(checkout.run(SCRIPT)).toEqual(SKIPPED);
  });

  it("publishes the helper into bin and exits as dotnet does", () => {
    start();
    checkout.command("dotnet", '[ "$1" = --version ] && exit 0\necho "$@"\nexit 3');

    expect(checkout.run(SCRIPT)).toEqual({
      status: 3,
      stdout: `publish ${checkout.file("plugins/roslyn/dotnet/Qualis.Roslyn/Qualis.Roslyn.csproj")} -c Release -o ${checkout.file("plugins/roslyn/bin")} --nologo -v q\n`,
      stderr: "",
    });
  });
});
