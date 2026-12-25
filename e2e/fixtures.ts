import { test as base, expect, type Page } from "@playwright/test";
import { createAccount, type TestAccount } from "./server";

export async function login(page: Page, account: Pick<TestAccount, "username" | "password">) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(account.username);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Log In" }).click();
}

/** Logs in and waits for the initial sync to finish and the main app to show. */
export async function loginAndWait(page: Page, account: Pick<TestAccount, "username" | "password">) {
  await login(page, account);
  await expect(page.getByRole("tab", { name: "Calendar" })).toBeVisible({ timeout: 30_000 });
}

export const test = base.extend<{ account: TestAccount; loggedIn: TestAccount }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructuring pattern
  account: async ({}, use) => {
    const account = await createAccount();
    await use(account);
  },
  loggedIn: async ({ page, account }, use) => {
    await loginAndWait(page, account);
    await use(account);
  },
});

export { expect };
