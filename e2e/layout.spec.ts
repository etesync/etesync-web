import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";

async function box(locator: Locator) {
  await expect(locator).toBeVisible();
  return (await locator.boundingBox())!;
}

test("each app has its sidebar on the left and uses the full width of the window", async ({ page, loggedIn: _ }) => {
  await page.setViewportSize({ width: 1600, height: 900 });

  await page.getByRole("tab", { name: "Calendar" }).click();
  const calendars = await box(page.getByRole("complementary", { name: "Calendars" }));
  const calendar = await box(page.locator(".etesync-calendar"));
  expect(calendars.x).toBe(0);
  expect(calendar.x).toBeGreaterThanOrEqual(calendars.x + calendars.width);
  expect(calendar.x - (calendars.x + calendars.width)).toBeLessThan(40);
  expect(calendar.x + calendar.width).toBeGreaterThan(1600 - 40);

  await page.getByRole("tab", { name: "Tasks" }).click();
  const lists = await box(page.getByRole("complementary", { name: "Lists" }));
  const search = await box(page.getByRole("searchbox", { name: "Search tasks" }));
  expect(lists.x).toBe(0);
  expect(lists.width).toBe(calendars.width);
  expect(search.x - (lists.x + lists.width)).toBeLessThan(40);
  expect(search.x + search.width).toBeGreaterThan(1600 - 200);
});
