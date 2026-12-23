import { expect, test as setup } from "@playwright/test";
import { accounts, password, stateFile, type RoleKey } from "./accounts";

for (const role of Object.keys(accounts) as RoleKey[]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(accounts[role].email);
    await page.locator("#password").fill(password());
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(new RegExp(`/${accounts[role].segment}/dashboard`), { timeout: 20_000 });
    await page.context().storageState({ path: stateFile(role) });
  });
}
