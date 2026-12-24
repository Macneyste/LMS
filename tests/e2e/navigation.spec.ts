import { expect, test } from "@playwright/test";
import { accounts, stateFile, type RoleKey } from "./accounts";
import { openPage, watch } from "./helpers";

const shared = ["live-classes", "calendar", "resources", "messages", "notifications", "announcements", "search?q=data", "settings", "settings/profile", "settings/account", "settings/notifications", "settings/privacy", "settings/help"];

const routes: Record<RoleKey, string[]> = {
  student: ["dashboard", "courses", "assignments", "attendance", "grades", "progress", "achievements", "planner", "planner/new", "planner/goals", "planner/goals/new", ...shared],
  teacher: ["dashboard", "courses", "assignments", "assignments?tab=review", "assignments/new", "attendance", "grades", "students", "live-classes/new", ...shared],
  admin: ["dashboard", "students", "students/new", "teachers", "teachers/new", "courses", "courses/new", "courses/categories", "enrollments", "assignments", "attendance", "grades", "reports", "reports?kind=grades", "settings/platform", "settings/audit-log", ...shared],
};

for (const role of Object.keys(routes) as RoleKey[]) {
  test.describe(`${role} pages`, () => {
    test.use({ storageState: stateFile(role) });

    for (const route of routes[role]) {
      test(`/${accounts[role].segment}/${route}`, async ({ page }) => {
        const problems = watch(page);
        await openPage(page, `/${accounts[role].segment}/${route}`);
        expect(problems, problems.join("\n")).toEqual([]);
      });
    }

    test("first item detail pages open", async ({ page }) => {
      const problems = watch(page);
      const seg = accounts[role].segment;
      const details: [string, RegExp][] = [
        [`/${seg}/courses`, new RegExp(`/${seg}/courses/[0-9a-f-]{36}$`)],
        [`/${seg}/live-classes?tab=past`, new RegExp(`/${seg}/live-classes/[0-9a-f-]{36}$`)],
        [`/${seg}/assignments${role === "student" ? "" : "?tab=past"}`, new RegExp(`/${seg}/assignments/[0-9a-f-]{36}`)],
      ];
      if (role !== "student") details.push([`/${seg}/students`, new RegExp(`/${seg}/students/[0-9a-f-]{36}$`)], [`/${seg}/attendance`, new RegExp(`/${seg}/attendance/[0-9a-f-]{36}$`)]);
      if (role === "admin") details.push(["/admin/teachers", /\/admin\/teachers\/[0-9a-f-]{36}$/]);
      for (const [list, pattern] of details) {
        await openPage(page, list);
        const link = page.locator("main a").filter({ has: page.locator("*") }).locator(`xpath=self::a[contains(@href, '/')]`);
        const hrefs = await link.evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute("href") ?? ""));
        const target = hrefs.find((h) => pattern.test(h.split("?")[0]) || pattern.test(h));
        expect(target, `no detail link on ${list}`).toBeTruthy();
        await openPage(page, target!);
      }
      expect(problems, problems.join("\n")).toEqual([]);
    });
  });
}
