import type { Locator, Page } from "@playwright/test";
import { expect, loginAndWait, test } from "./fixtures";
import { addItem, DEFAULT_COLLECTIONS, listItemContents, type TestAccount } from "./server";

const CALENDAR = DEFAULT_COLLECTIONS.calendar;
const TASKS = DEFAULT_COLLECTIONS.tasks;
// Wednesday, March 11 2026
const NOW = new Date("2026-03-11T10:00:00Z");

function calendarItem(comp: "VEVENT" | "VTODO", uid: string, summary: string, lines: string[]) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//etesync-web e2e//EN",
    `BEGIN:${comp}`,
    `UID:${uid}`,
    "DTSTAMP:20260301T000000Z",
    `SUMMARY:${summary}`,
    ...lines,
    `END:${comp}`,
    "END:VCALENDAR",
  ].join("\r\n");
}

const event = (uid: string, summary: string, lines: string[]) => calendarItem("VEVENT", uid, summary, lines);
const todo = (uid: string, summary: string, lines: string[]) => calendarItem("VTODO", uid, summary, lines);

const goodEvent = event("good", "Good Meeting", ["DTSTART:20260312T090000Z", "DTEND:20260312T100000Z"]);

async function seed(account: TestAccount, collection: string, items: string[]) {
  for (const ics of items) {
    await addItem(account, collection, /^UID:(.*)$/m.exec(ics)![1], ics);
  }
}

function clickable(scope: Page | Locator, name: string) {
  return scope.getByRole("button", { name, exact: true }).or(scope.getByRole("link", { name, exact: true }));
}

async function openCalendar(page: Page, account: TestAccount) {
  await page.clock.setFixedTime(NOW);
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByText("March 2026")).toBeVisible();
}

async function openCollection(page: Page, name: string) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await clickable(page, "Collections").click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expect(page.getByText("Address Books", { exact: true })).toBeVisible();
  await clickable(page, name).click();
  await expect(clickable(page, "Import")).toBeVisible();
}

async function expectErrors(page: Page, messages: (string | RegExp)[]) {
  await page.getByRole("button", { name: "Errors" }).click();
  const dialog = page.getByRole("dialog", { name: "Sync Errors" });
  for (const message of messages) {
    await expect(dialog.getByText(message)).toBeVisible();
  }
  await dialog.getByRole("button", { name: "OK", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test("events with broken dates don't break the calendar", async ({ page, account }) => {
  await seed(account, CALENDAR, [
    goodEvent,
    // #270: DTEND without DTSTART
    event("no-start", "Only An End", ["DTEND:20260313T100000Z"]),
    // #272: a mangled DTSTART, recoverable from DTEND
    event("bad-start", "Mangled Start", ["DTSTART:2024020T2", "DTEND:20260316T100000Z"]),
    // #182: a broken EXDATE shouldn't stop the recurrence from being expanded
    event("bad-exdate", "Daily Standup", [
      "DTSTART:20260302T080000Z",
      "DTEND:20260302T081500Z",
      "RRULE:FREQ=DAILY;COUNT=3",
      "EXDATE:--",
    ]),
    // Nothing to place on the calendar at all
    event("no-dates", "Dateless Event", ["DTSTART:", "DTEND:"]),
  ]);
  await openCalendar(page, account);

  await expect(page.getByText("Good Meeting")).toBeVisible();
  await expect(page.getByText("Only An End")).toBeVisible();
  await expect(page.getByText("Mangled Start")).toBeVisible();
  await expect(page.getByText("Daily Standup")).toHaveCount(3);
  await expect(page.getByText("Dateless Event")).toHaveCount(0);

  await expectErrors(page, [
    'Event "Only An End": missing DTSTART, assumed it from DTEND',
    /^Event "Mangled Start": ignored invalid DTSTART/,
    /^Event "Daily Standup": ignored invalid EXDATE/,
    /^Event "Dateless Event": .*missing a start date/,
  ]);

  await page.getByText("Only An End").click();
  await expect(page.getByRole("heading", { name: "Only An End" })).toBeVisible();
});

test("the collection page lists events with broken dates", async ({ page, account }) => {
  await seed(account, CALENDAR, [
    goodEvent,
    event("bad-start", "Mangled Start", ["DTSTART:2024020T2"]),
    event("no-start", "Only An End", ["DTEND:20260313T100000Z"]),
  ]);
  await loginAndWait(page, account);
  await openCollection(page, CALENDAR);

  await expect(page.getByText("Good Meeting")).toBeVisible();
  await expect(page.getByText("Mangled Start")).toBeVisible();
  await expect(page.getByText("Only An End")).toBeVisible();
});

test("tasks with broken dates don't break the task list and are saved cleanly", async ({ page, account }) => {
  await seed(account, TASKS, [
    todo("good", "Good Task", ["DUE;VALUE=DATE:20260320"]),
    // #258: what saving a blank task used to produce
    todo("nan-due", "Broken Due", ["DUE:NaN-"]),
    todo("blank-start", "Blank Start", ["DTSTART:"]),
  ]);
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Tasks" }).click();

  await expect(page.getByText("Good Task", { exact: true })).toBeVisible();
  await expect(page.getByText("Broken Due", { exact: true })).toBeVisible();
  await expect(page.getByText("Blank Start", { exact: true })).toBeVisible();
  await expectErrors(page, [/^Task "Broken Due": ignored invalid DUE/, /^Task "Blank Start": ignored invalid DTSTART/]);

  await page.getByRole("checkbox", { name: "Completed: Broken Due" }).click();
  await expect
    .poll(async () => (await listItemContents(account, TASKS)).find((x) => x.includes("SUMMARY:Broken Due")))
    .toContain("STATUS:COMPLETED");
  const saved = (await listItemContents(account, TASKS)).find((x) => x.includes("SUMMARY:Broken Due"))!;
  expect(saved).not.toMatch(/^(DUE|DTSTART)/m);
  expect(saved).not.toContain("NaN");
});
