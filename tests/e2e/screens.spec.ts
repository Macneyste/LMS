import path from "node:path";
import { expect, test } from "@playwright/test";
import { stateFile, type RoleKey } from "./accounts";
import { openPage } from "./helpers";

/** The eight viewports the layout must hold up at. */
const viewports = [
  [1440, 900],
  [1366, 768],
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [375, 812],
  [360, 800],
] as const;

const pages: { role: RoleKey | null; path: string; name: string }[] = [
  { role: null, path: "/login", name: "login" },
  { role: "student", path: "/student/dashboard", name: "student-dashboard" },
  { role: "student", path: "/student/assignments", name: "student-assignments" },
  { role: "student", path: "/student/planner", name: "student-planner" },
  { role: "teacher", path: "/teacher/dashboard", name: "teacher-dashboard" },
  { role: "teacher", path: "/teacher/grades", name: "teacher-gradebook" },
  { role: "admin", path: "/admin/dashboard", name: "admin-dashboard" },
  { role: "admin", path: "/admin/students", name: "admin-students" },
];

const outDir = process.env.E2E_SCREENSHOTS ?? path.join(__dirname, "..", "..", "docs", "screenshots");

for (const p of pages) {
  test.describe(p.name, () => {
    if (p.role) test.use({ storageState: stateFile(p.role) });
    for (const [width, height] of viewports) {
      test(`${width}x${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openPage(page, p.path);
        // Let charts finish their first layout.
        await page.waitForTimeout(400);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `horizontal overflow of ${overflow}px`).toBeLessThanOrEqual(1);
        await page.screenshot({ path: path.join(outDir, `${p.name}-${width}x${height}.png`), fullPage: true });
      });
    }
  });
}
