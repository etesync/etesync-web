import type { Locator, Page } from "@playwright/test";
import { expect, loginAndWait, test } from "./fixtures";
import type { TestAccount } from "./server";

// Wednesday, March 11 2026, 10:00 in Europe/Berlin (UTC+1). New York switched to EDT on March 8.
const NOW = new Date("2026-03-11T10:00:00+01:00");

async function openCalendar(page: Page, account: TestAccount, now = NOW) {
  await page.clock.setFixedTime(now);
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Calendar" }).click();
}

function timeZones(page: Page) {
  return page.getByRole("complementary", { name: "Calendars" }).getByRole("list", { name: "Time zones" });
}

async function addZone(page: Page, scope: Locator, search: string, option: string) {
  await scope.getByRole("button", { name: "Add time zone" }).click();
  await page.getByPlaceholder("Search timezones").fill(search);
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(page.getByPlaceholder("Search timezones")).toBeHidden();
}

async function expectClock(list: Locator, city: string, time: string, detail: string) {
  const row = list.getByRole("listitem", { name: city, exact: true });
  await expect(row.getByTestId("timezone-time")).toHaveText(time);
  await expect(row.getByTestId("timezone-detail")).toHaveText(detail);
}

test.describe("time zones", () => {
  test("shows clocks for extra time zones in the sidebar", async ({ page, account }) => {
    await openCalendar(page, account);
    const list = timeZones(page);
    await expectClock(list, "Berlin", "10:00 AM", "Local · GMT+1");

    const sidebar = page.getByRole("complementary", { name: "Calendars" });
    await addZone(page, sidebar, "New York", "America/New York");
    await addZone(page, sidebar, "Kolkata", "Asia/Kolkata");
    await addZone(page, sidebar, "Honolulu", "Pacific/Honolulu");

    await expect(list.getByRole("listitem")).toHaveText([/^Berlin/, /^New York/, /^Kolkata/, /^Honolulu/]);
    await expectClock(list, "New York", "5:00 AM", "\u22125h");
    await expectClock(list, "Kolkata", "2:30 PM", "+4h 30m");
    await expectClock(list, "Honolulu", "11:00 PM", "\u221211h · Mar 10");

    await page.reload();
    await expectClock(timeZones(page), "Kolkata", "2:30 PM", "+4h 30m");
    await expect(timeZones(page).getByRole("listitem")).toHaveCount(4);

    await timeZones(page).getByRole("button", { name: "Remove New York" }).click();
    await expect(timeZones(page).getByRole("listitem")).toHaveText([/^Berlin/, /^Kolkata/, /^Honolulu/]);
    await page.reload();
    await expect(timeZones(page).getByRole("listitem")).toHaveText([/^Berlin/, /^Kolkata/, /^Honolulu/]);
  });

  test("clocks tick every minute", async ({ page, account }) => {
    await page.clock.install({ time: new Date("2026-03-11T10:00:30+01:00") });
    await loginAndWait(page, account);
    await page.getByRole("tab", { name: "Calendar" }).click();
    const sidebar = page.getByRole("complementary", { name: "Calendars" });
    await addZone(page, sidebar, "Kolkata", "Asia/Kolkata");
    await expectClock(timeZones(page), "Kolkata", "2:30 PM", "+4h 30m");
    await page.clock.runFor(60_000);
    await expectClock(timeZones(page), "Kolkata", "2:31 PM", "+4h 30m");
    await expectClock(timeZones(page), "Berlin", "10:01 AM", "Local · GMT+1");
  });
});

test.describe("time zones on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows the clocks in the sheet", async ({ page, account }) => {
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Show calendars" }).click();
    const sheet = page.getByRole("dialog", { name: "Calendars" });
    await addZone(page, sheet, "New York", "America/New York");
    await addZone(page, sheet, "Kolkata", "Asia/Kolkata");
    const list = sheet.getByRole("list", { name: "Time zones" });
    await expectClock(list, "New York", "5:00 AM", "\u22125h");
    await expectClock(list, "Kolkata", "2:30 PM", "+4h 30m");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });
});
