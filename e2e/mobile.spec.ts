import type { Page } from "@playwright/test";
import { expect, loginAndWait, test } from "./fixtures";
import { addItem, DEFAULT_COLLECTIONS, vtodo } from "./server";

test.use({ viewport: { width: 390, height: 844 } });

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

async function formWidth(page: Page) {
  const box = await page.locator("form").first().boundingBox();
  return box!.width;
}

test("login and signup forms are the same width on a phone", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("Username")).toBeVisible();
  const login = await formWidth(page);
  await expectNoHorizontalScroll(page);

  await page.goto("/signup");
  await expect(page.getByLabel("Username")).toBeVisible();
  const signup = await formWidth(page);
  await expectNoHorizontalScroll(page);

  expect(Math.abs(login - signup)).toBeLessThanOrEqual(1);
  expect(login).toBeGreaterThan(300);
});

test("tasks fit on a phone screen", async ({ page, account }) => {
  await addItem(
    account,
    DEFAULT_COLLECTIONS.tasks,
    "t1",
    vtodo({ uid: "t1", summary: "A task with a rather long title that should wrap or truncate nicely on a phone" })
  );
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Tasks" }).click();

  const task = page.getByText("A task with a rather long title", { exact: false });
  await expect(task).toBeVisible();
  await expectNoHorizontalScroll(page);
  const box = (await task.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(page.getByRole("button", { name: "Options" })).toBeInViewport();
  await expect(page.getByRole("checkbox").first()).toBeInViewport();
});
