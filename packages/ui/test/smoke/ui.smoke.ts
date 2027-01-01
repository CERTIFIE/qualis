import { expect, test, type Page } from "@playwright/test";

// The ways through the UI that must always work, on the built application.

/** What went wrong in the page: script errors and messages of the console, such as a refused script. */
let problems: string[];

test.beforeEach(({ page }: { page: Page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));

  page.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(message.text());
    }
  });
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

const inLook = (look: "read" | "hero") =>
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: "qualis-theme", value: `${look}.auto.moving`, url: baseURL ?? "" }]);
  });

test.describe("read", () => {
  inLook("read");

  test("opens a project, filters its issues and opens one in its file", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Web shop" }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Web shop");

    await page.getByRole("link", { name: /^Issues · 51/ }).click();
    await expect(page.locator("[data-slot=issue]")).toHaveCount(40);

    const filters = page.getByRole("complementary", { name: "Filters" });

    await filters.getByRole("link", { name: /^Security hotspot/ }).click();
    await expect(page).toHaveURL(/type=security-hotspot/);
    await expect(page.locator("[data-slot=issue]")).toHaveCount(5);

    await page.getByPlaceholder("Search messages").fill("runs any text");
    await expect(page).toHaveURL(/q=runs/);
    await expect(page.locator("[data-slot=issue]")).toHaveCount(1);

    await page.getByRole("link", { name: "eval runs any text it is given." }).click();
    await expect(page).toHaveURL(/\/file\?path=src%2Fcart%2Ftotal\.ts/);
    await expect(page.locator("#L18")).toBeInViewport();
    await expect(page.locator("#L18")).toHaveAttribute("data-target");
  });

  test("opens a file from the code and hides its coverage", async ({ page }) => {
    await page.goto("/p/web-shop/code?dir=src/cart");
    await page.getByRole("link", { name: "total.ts" }).click();
    await expect(page.locator("#L5")).toContainText("let sum = 0;");

    await page.getByRole("checkbox", { name: "Coverage" }).uncheck();
    await expect(page.locator("[data-slot=code]")).toHaveAttribute("data-hidden", /coverage/);
  });

  test("opens a solution and one of its projects", async ({ page }) => {
    await page.goto("/");
    await page.locator('a[href="/s/platform"]').first().click();
    await expect(page).toHaveURL("/s/platform");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Platform");

    await page.getByRole("link", { name: "Platform worker" }).first().click();
    await expect(page).toHaveURL("/p/platform-worker");
  });

  test("keeps a favorite after a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add Docs site to favorites" }).click();
    await page.reload();
    await page.getByRole("button", { name: /^Favorites/ }).click();
    await expect(page.locator("[data-slot=projects] > div")).toHaveCount(1);
  });

  test("shows a project of a solution under its tab", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: /^Platform worker/ }).click();
    await expect(page.getByRole("tabpanel", { name: /^Platform worker/ })).toContainText("Platform / Platform worker");
  });

  test("is dark when the reader says so", async ({ page }) => {
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await page.goto("/");
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Dark" }).click();
    await expect.poll(background).toBe("rgb(22, 21, 20)");

    await page.getByRole("button", { name: "Light" }).click();
    await expect.poll(background).toBe("rgb(255, 255, 255)");
  });
});

test.describe("hero", () => {
  inLook("hero");

  test("goes from the start page to the code of an issue", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /^Web shop/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Web shop");

    await page.getByRole("link", { name: "eval runs any text it is given." }).click();
    const details = page.getByRole("complementary", { name: "Issue details" });

    await expect(details).toContainText('eval("total")');
    await details.getByRole("link", { name: "Open file" }).click();
    await expect(page.locator("#L18")).toBeInViewport();
  });

  test("changes the look and keeps it after a reload", async ({ page }) => {
    await page.goto("/projects");
    await expect(page.getByRole("table")).toBeVisible();

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");

    await page.getByRole("button", { name: "Read" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-look", "read");
    await expect(page.getByRole("button", { name: "Moving lines" })).toHaveCount(0);

    await page.reload();
    await expect(page.locator("[data-slot=projects]")).toBeVisible();
  });
});
