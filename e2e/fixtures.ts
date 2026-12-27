import { test as base, expect, type Page, type Route } from "@playwright/test";
import { createAccount, serverUrl, type TestAccount } from "./server";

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

// The SQLite test server fails concurrent writes ("database is locked" / 500), while the app legitimately sends some
// writes in parallel (e.g. a contact and its groups), so writes from the browser are sent to the server one at a time.
// Reads can hit the same lock, so they, like writes, are retried, which the app would otherwise show as a failure.
let writeQueue = Promise.resolve();

async function fetchWithRetry(route: Route) {
  let response = await route.fetch();
  for (let i = 1; i < 4 && response.status() === 500; i++) {
    await new Promise((resolve) => setTimeout(resolve, 200 * i));
    response = await route.fetch();
  }
  await route.fulfill({ response });
}

export async function serializeServerWrites(page: Page) {
  await page.route(
    (url) => url.href.startsWith(serverUrl),
    async (route) => {
      if (route.request().method() === "GET") {
        await fetchWithRetry(route);
        return;
      }
      const previous = writeQueue;
      let release = () => {};
      writeQueue = new Promise((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        await fetchWithRetry(route);
      } finally {
        release();
      }
    }
  );
}

export const test = base.extend<{ account: TestAccount; loggedIn: TestAccount }>({
  page: async ({ page }, use) => {
    await serializeServerWrites(page);
    await use(page);
  },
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
