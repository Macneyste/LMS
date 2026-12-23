import { expect, type Page } from "@playwright/test";

/** Collects browser errors and failed API calls while a page is exercised. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`);
  });
  page.on("response", (r) => {
    const url = r.url();
    if (!url.includes("/api/v1/")) return;
    // LiveKit is not configured locally: token endpoints answer 503 by design.
    if (r.status() === 503 && /live-classes\/.+\/(join|start)/.test(url)) return;
    if (r.status() >= 500 || (r.status() >= 400 && r.status() !== 401)) problems.push(`${r.status()} ${r.request().method()} ${url.replace(/^.*\/api\/v1/, "")}`);
  });
  return problems;
}

/** Opens a route and asserts it rendered real content rather than an error screen. */
export async function openPage(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByText("Page not found")).toHaveCount(0);
  await expect(page.getByText("This could not be loaded")).toHaveCount(0);
  await expect(page.locator("main")).toBeVisible();
}
