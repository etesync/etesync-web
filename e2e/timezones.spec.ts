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

function gutterLabel(page: Page, column: string, hour: number) {
  return page
    .locator(`.rbc-time-content .rbc-time-gutter ${column} .rbc-timeslot-group`)
    .nth(hour)
    .locator(".rbc-label");
}

async function expectGutterRow(page: Page, hour: number, labels: Record<string, string>) {
  const primary = gutterLabel(page, ".etesync-primary-column", hour);
  const primaryBox = (await primary.boundingBox())!;
  for (const [zone, label] of Object.entries(labels)) {
    const cell = gutterLabel(page, `[data-zone="${zone}"]`, hour);
    await expect(cell).toHaveText(label);
    expect((await cell.boundingBox())!.y).toBeCloseTo(primaryBox.y, 0);
  }
}

async function expectHeaders(page: Page, headers: string[]) {
  await expect(page.locator(".rbc-time-header-gutter .etesync-gutter-header > span")).toHaveText(headers);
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

  test("week view shows a time column per extra zone", async ({ page, account }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.locator(".etesync-gutter-header")).toHaveCount(0);

    const sidebar = page.getByRole("complementary", { name: "Calendars" });
    await addZone(page, sidebar, "New York", "America/New York");
    await addZone(page, sidebar, "Kolkata", "Asia/Kolkata");
    await addZone(page, sidebar, "Honolulu", "Pacific/Honolulu");

    await expect(page.locator(".rbc-time-content .etesync-zone-column")).toHaveCount(2);
    await expectHeaders(page, ["EDT", "GMT+5:30", "GMT+1"]);
    await expectGutterRow(page, 9, { "America/New_York": "4:00 AM", "Asia/Kolkata": "1:30 PM" });
    await expect(gutterLabel(page, ".etesync-primary-column", 9)).toHaveText("9:00 AM");
    await expectGutterRow(page, 0, { "America/New_York": "7:00 PM", "Asia/Kolkata": "4:30 AM" });

    const header = (await page.locator(".rbc-time-header-gutter").boundingBox())!;
    const gutter = (await page.locator(".rbc-time-content > .rbc-time-gutter").boundingBox())!;
    expect(header.x).toBeCloseTo(gutter.x, 0);
    expect(header.width).toBeCloseTo(gutter.width, 0);
    const dayHeader = (await page.locator(".rbc-time-header-content").boundingBox())!;
    const firstDay = (await page.locator(".rbc-time-content > .rbc-day-slot").first().boundingBox())!;
    expect(dayHeader.x).toBeCloseTo(firstDay.x, 0);

    await page.getByRole("button", { name: "Day", exact: true }).click();
    await expectGutterRow(page, 9, { "America/New_York": "4:00 AM", "Asia/Kolkata": "1:30 PM" });

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await timeZones(page).getByRole("button", { name: "Remove New York" }).click();
    await expectHeaders(page, ["GMT+5:30", "HST", "GMT+1"]);
    await expectGutterRow(page, 9, { "Asia/Kolkata": "1:30 PM", "Pacific/Honolulu": "10:00 PM" });
  });

  test("gutter labels use the current offsets, whichever week is shown", async ({ page, account }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openCalendar(page, account);
    const sidebar = page.getByRole("complementary", { name: "Calendars" });
    await addZone(page, sidebar, "New York", "America/New York");
    await addZone(page, sidebar, "Kolkata", "Asia/Kolkata");
    await page.getByRole("button", { name: "Week", exact: true }).click();

    // Now, March 11: New York is on EDT, Berlin still on CET.
    await expectHeaders(page, ["EDT", "GMT+5:30", "GMT+1"]);
    await expectGutterRow(page, 9, { "America/New_York": "4:00 AM", "Asia/Kolkata": "1:30 PM" });

    // March 1-7, before New York's change, still shows the current offsets.
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("button", { name: /^March 01/ })).toBeVisible();
    await expectHeaders(page, ["EDT", "GMT+5:30", "GMT+1"]);
    await expectGutterRow(page, 9, { "America/New_York": "4:00 AM", "Asia/Kolkata": "1:30 PM" });

    // So does March 29, after Berlin's change, and its day view.
    for (let i = 0; i < 4; i++) {
      await page.getByRole("button", { name: "Next", exact: true }).click();
    }
    await expect(page.getByRole("button", { name: /^March 29/ })).toBeVisible();
    await expectHeaders(page, ["EDT", "GMT+5:30", "GMT+1"]);
    await expectGutterRow(page, 9, { "America/New_York": "4:00 AM", "Asia/Kolkata": "1:30 PM" });
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await expectGutterRow(page, 9, { "America/New_York": "4:00 AM", "Asia/Kolkata": "1:30 PM" });
  });

  for (const { today, headers, newYork, kolkata, toMarch8 } of [
    {
      today: "2026-03-05T10:00:00+01:00",
      headers: ["EST", "GMT+5:30", "GMT+1"],
      newYork: "3:00 AM",
      kolkata: "1:30 PM",
      toMarch8: ["Next"],
    },
    {
      today: "2026-03-30T10:00:00+02:00",
      headers: ["EDT", "GMT+5:30", "GMT+2"],
      newYork: "3:00 AM",
      kolkata: "12:30 PM",
      toMarch8: ["Back", "Back", "Back"],
    },
  ]) {
    test(`gutter labels follow the current DST on ${today.slice(0, 10)}`, async ({ page, account }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await openCalendar(page, account, new Date(today));
      const sidebar = page.getByRole("complementary", { name: "Calendars" });
      await addZone(page, sidebar, "New York", "America/New York");
      await addZone(page, sidebar, "Kolkata", "Asia/Kolkata");
      await page.getByRole("button", { name: "Week", exact: true }).click();

      await expectHeaders(page, headers);
      await expectGutterRow(page, 9, { "America/New_York": newYork, "Asia/Kolkata": kolkata });
      // The week of March 8 straddles New York's change.
      for (const button of toMarch8) {
        await page.getByRole("button", { name: button, exact: true }).click();
      }
      await expect(page.getByRole("button", { name: /^March 08/ })).toBeVisible();
      await expectHeaders(page, headers);
      await expectGutterRow(page, 9, { "America/New_York": newYork, "Asia/Kolkata": kolkata });
    });
  }

  test("gutter labels use the offsets as they are now, even on the day of a change", async ({ page, account }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    // Berlin moved to CEST at 2:00 this morning, so midnight was still CET.
    await openCalendar(page, account, new Date("2026-03-29T10:00:00+02:00"));
    const sidebar = page.getByRole("complementary", { name: "Calendars" });
    await addZone(page, sidebar, "New York", "America/New York");
    await page.getByRole("button", { name: "Day", exact: true }).click();

    await expectHeaders(page, ["EDT", "GMT+2"]);
    await expectGutterRow(page, 0, { "America/New_York": "6:00 PM" });
    await expectGutterRow(page, 9, { "America/New_York": "3:00 AM" });
  });

  test("manages time zones from the settings", async ({ page, account }) => {
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .getByRole("dialog", { name: "Menu" })
      .getByRole("button", { name: "Settings", exact: true })
      .or(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Settings", exact: true }))
      .click();
    const main = page.getByRole("main");
    await addZone(page, main, "Kolkata", "Asia/Kolkata");
    await expectClock(main.getByRole("list", { name: "Time zones" }), "Kolkata", "2:30 PM", "+4h 30m");

    await page.goBack();
    await page.getByRole("tab", { name: "Calendar" }).click();
    await expectClock(timeZones(page), "Kolkata", "2:30 PM", "+4h 30m");
  });
});

test.describe("time zones on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("keeps the days usable and shows the clocks in the sheet", async ({ page, account }) => {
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

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.locator(".rbc-time-content .rbc-day-slot")).toHaveCount(7);
    await expect(page.locator(".etesync-zone-column")).toHaveCount(0);
    const day = (await page.locator(".rbc-time-content > .rbc-day-slot").first().boundingBox())!;
    expect(day.width).toBeGreaterThan(35);
  });
});
