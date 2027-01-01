// @vitest-environment jsdom
import { NextRequest } from "next/server";
import { screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { proxy } from "../proxy";
import { DemoUi } from "./kit/demo-ui.ts";
import { linkOf, pageText, props, show, textOf } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;

beforeAll(async () => {
  demo = await DemoUi.start({ evidence: true });
});

afterAll(() => demo.stop());

const sheets = () =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=evidence]")]
    .sort((a, b) => Number(a.dataset.depth) - Number(b.dataset.depth))
    .map((sheet) => textOf(sheet.querySelector("button")));

describe("the evidence of a project", () => {
  const open = async (project: string) => {
    const { default: Page } = await import("../app/p/[project]/evidence/page");

    await show(await Page(props({ project })));
  };

  it("shows the latest in front and the earlier ones behind it", async () => {
    await open("web-shop");

    expect(sheets()).toEqual(["30 Nov 2026Web shopFailed", "24 Nov 2026Web shopPassed", "10 Nov 2026Web shopFailed"]);
    expect(textOf(document.querySelector("[data-slot=evidence-now]"))).toContain("Latest · 3 of 3 · Web shop");
  });

  it("links the files of the one in front", async () => {
    await open("web-shop");
    const folder = "/api/evidence/web-shop/aaaa00000030";

    expect(linkOf("Open")).toBe(`${folder}/evidence.html`);
    expect(linkOf("Download the PDF")).toBe(`${folder}/evidence.pdf`);
    expect(linkOf("report.json")).toBe(`${folder}/report.json`);
  });

  it("says how many cannot be read, and which one has only the PDF", async () => {
    await open("web-shop");

    expect(pageText()).toContain("1 evidence is not shown");
    expect(pageText()).toContain("This evidence has no web page");
  });

  it("has a tab with their number, only where there is some", async () => {
    await open("web-shop");
    expect(textOf(screen.getByRole("link", { name: /^Evidence/, current: "page" }))).toBe("Evidence· 4");

    await open("docs-site");
    expect(screen.queryByRole("link", { name: /^Evidence/ })).toBeNull();
    expect(pageText()).toContain("qualis evidence");
  });

  it("names the page", async () => {
    const { generateMetadata } = await import("../app/p/[project]/evidence/page");

    expect(await generateMetadata(props({ project: "web-shop" }))).toEqual({ title: "Evidence · web-shop" });
  });
});

describe("the evidence of a solution", () => {
  it("puts the evidence of its projects on one line of time", async () => {
    const { default: Page, generateMetadata } = await import("../app/s/[solution]/evidence/page");

    await show(await Page(props({ solution: "platform" })));

    expect(sheets()).toEqual(["21 Nov 2026Platform workerPassed", "20 Nov 2026Platform APIPassed"]);
    expect(linkOf("Overview")).toBe("/s/platform");
    expect(await generateMetadata(props({ solution: "platform" }))).toEqual({ title: "Evidence · Platform" });
  });

  it("is a tab of the solution, only where there is some", async () => {
    const { default: Page } = await import("../app/s/[solution]/page");

    await show(await Page(props({ solution: "platform" })));
    expect(linkOf(/^Evidence/)).toBe("/s/platform/evidence");

    await show(await Page(props({ solution: "libraries" })));
    expect(linkOf(/^Evidence/)).toBeNull();
  });
});

describe("GET /api/evidence", () => {
  const get = async (project: string, id: string, file: string) => {
    const { GET } = await import("../app/api/evidence/[project]/[id]/[file]/route");

    return GET(new NextRequest("http://localhost:3000/"), { params: Promise.resolve({ project, id, file }) });
  };

  it("shows the page and downloads the other files", async () => {
    const page = await get("web-shop", "aaaa00000030", "evidence.html");
    const pdf = await get("web-shop", "aaaa00000030", "evidence.pdf");

    expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(page.headers.get("content-disposition")).toBeNull();
    expect(await page.text()).toBe("<h1>aaaa00000030 as html</h1>");
    expect(pdf.headers.get("content-type")).toBe("application/pdf");

    expect(pdf.headers.get("content-disposition")).toBe(
      "attachment; filename*=UTF-8''web-shop-aaaa00000030-evidence.pdf",
    );
  });

  it.each([
    ["nothing", "aaaa00000030", "evidence.html"],
    ["web-shop", "..", "report.json"],
    ["web-shop", "linked", "evidence.html"],
    ["web-shop", "no-document", "report.json"],
    ["web-shop", "aaaa00000030", "../../report.json"],
    ["web-shop", "aaaa00000024", "evidence.html"],
  ])("has no file %s/%s/%s", async (project, id, file) => {
    expect((await get(project, id, file)).status).toBe(404);
  });

  it("gives the document a policy that runs no script", () => {
    const url = "http://localhost:3000/api/evidence/web-shop/aaaa00000030/evidence.html";
    const policy = proxy(new NextRequest(url, { headers: { host: "localhost:3000" } })).headers.get(
      "content-security-policy",
    );

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("sandbox allow-popups");
    expect(policy).toContain("frame-ancestors 'self'");
    expect(policy).not.toContain("script-src");
  });
});
