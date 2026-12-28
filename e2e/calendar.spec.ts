import type { Page } from "@playwright/test";
import * as Etebase from "etebase";
import { expect, loginAndWait, test } from "./fixtures";
import {
  addItem,
  COL_TYPES,
  createAccount,
  createCollection,
  DEFAULT_COLLECTIONS,
  findCollection,
  listItemContents,
  type TestAccount,
  vevent,
} from "./server";

const CALENDAR = DEFAULT_COLLECTIONS.calendar;
// Wednesday, March 11 2026, Europe/Berlin (UTC+1)
const NOW = new Date("2026-03-11T10:00:00+01:00");

function berlinEvent(opts: {
  uid: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  attendees?: string[];
  rrule?: string;
}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//etesync-web e2e//EN",
    "BEGIN:VEVENT",
    `UID:${opts.uid}`,
    "DTSTAMP:20260301T000000Z",
    `SUMMARY:${opts.summary}`,
    `DTSTART;TZID=Europe/Berlin:${opts.start}`,
    `DTEND;TZID=Europe/Berlin:${opts.end}`,
  ];
  if (opts.location) {
    lines.push(`LOCATION:${opts.location}`);
  }
  if (opts.description) {
    lines.push(`DESCRIPTION:${opts.description}`);
  }
  for (const attendee of opts.attendees ?? []) {
    lines.push(`ATTENDEE:mailto:${attendee}`);
  }
  if (opts.rrule) {
    lines.push(`RRULE:${opts.rrule}`);
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

async function seed(account: TestAccount, ics: string, collection: string = CALENDAR) {
  const uid = /^UID:(.*)$/m.exec(ics)![1];
  await addItem(account, collection, uid, ics);
}

async function openCalendar(page: Page, account: TestAccount) {
  await page.clock.setFixedTime(NOW);
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("button", { name: "March 2026", exact: true })).toBeVisible();
}

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("button", { name: "Settings", exact: true })
    .or(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Settings", exact: true }))
    .click();
  await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
}

async function eventsOnServer(account: TestAccount, collection: string = CALENDAR) {
  return (await listItemContents(account, collection)).map(unfold);
}

/** Creates a calendar owned by someone else and shares it read-only with the account. */
async function seedReadOnlyCalendar(account: TestAccount, name: string, events: string[] = []) {
  const owner = await createAccount({ prefix: "owner", withDefaultCollections: false });
  await createCollection(owner, COL_TYPES.calendar, name, "#3F51B5");
  for (const ics of events) {
    await seed(owner, ics, name);
  }
  const col = await findCollection(owner, name);
  const inviteMgr = owner.etebase.getInvitationManager();
  const profile = await inviteMgr.fetchUserProfile(account.username);
  await inviteMgr.invite(col, account.username, profile.pubkey, Etebase.CollectionAccessLevel.ReadOnly);
  const incoming = account.etebase.getInvitationManager();
  for (const invite of (await incoming.listIncoming()).data) {
    await incoming.accept(invite);
  }
  return owner;
}

function unfold(ics: string) {
  return ics.replace(/\r?\n[ \t]/g, "");
}

function eventWithSummary(contents: string[], summary: string) {
  const ret = contents.find((x) => x.includes(`SUMMARY:${summary}\r\n`) || x.includes(`SUMMARY:${summary}\n`));
  expect(ret, `event "${summary}" on the server`).toBeDefined();
  return ret!;
}

type PickerField = "Start" | "End";

function timeText(hour: number, minute = 0) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

/** Picks a day in March 2026 with the date picker popover, and optionally types a time. */
async function pickDateTime(page: Page, field: PickerField, d: { day: number; hour?: number; minute?: number }) {
  await page.getByRole("button", { name: `change date (${field} date)` }).click();
  const picker = page.getByRole("dialog", { name: `Pick ${field} date` });
  await picker.getByRole("button", { name: new RegExp(`March ${d.day}(st|nd|rd|th), 2026`) }).click();
  await picker.getByRole("button", { name: "Done" }).click();
  await expect(picker).toBeHidden();
  if (d.hour !== undefined) {
    const time = page.getByRole("combobox", { name: `${field} time` });
    await time.fill(timeText(d.hour, d.minute));
    await time.press("Tab");
  }
}

/** Checks the date field, and the time field if the value has a time ("03/12/2026 1:00 PM"). */
async function expectDateTime(page: Page, field: PickerField, value: string) {
  const [date, ...time] = value.split(" ");
  await expect(page.getByLabel(`${field} date`, { exact: true })).toHaveValue(date);
  if (time.length > 0) {
    await expect(page.getByRole("combobox", { name: `${field} time` })).toHaveValue(time.join(" "));
  }
}

async function chooseRepeat(page: Page, label: string) {
  await page.getByRole("combobox", { name: "Repeat", exact: true }).click();
  await page.getByRole("option", { name: label, exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Repeat", exact: true })).toHaveText(label);
}

async function chooseOption(page: Page, combobox: string, option: string) {
  await page.getByRole("combobox", { name: combobox, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

function rruleOf(ics: string) {
  const vevent = ics.slice(ics.indexOf("BEGIN:VEVENT"), ics.indexOf("END:VEVENT"));
  return /^RRULE:(.*)$/m.exec(vevent)?.[1];
}

async function pickTimezone(page: Page, zone: string) {
  await page.getByRole("combobox", { name: "Timezone" }).click();
  await page.getByPlaceholder("Search timezones").fill(zone);
  await page.getByRole("option", { name: zone, exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Timezone" })).toHaveText(zone);
}

async function startNewEvent(page: Page) {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New Event" })).toBeVisible();
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Save" })).toBeHidden();
}

async function openEvent(page: Page, summary: string) {
  await page.getByText(summary).first().click();
  await expect(page.getByRole("heading", { name: summary })).toBeVisible();
}

/** Clicks an empty spot in the day/week time grid, just right of the given time label. */
async function clickEmptySlot(page: Page, timeLabel: string) {
  const box = (await page.getByText(timeLabel, { exact: true }).boundingBox())!;
  await page.mouse.click(box.x + box.width + 100, box.y + box.height / 2 + 5);
}

/** The top of the hour row with the given label in the day/week time grid. */
async function hourTop(page: Page, label: string) {
  const group = page.locator(".rbc-time-gutter .rbc-timeslot-group", { hasText: new RegExp(`^${label}$`) });
  return (await group.boundingBox())!.y;
}

async function columnCenter(page: Page, header: string) {
  const box = (await page.locator(".rbc-time-header .rbc-header", { hasText: header }).boundingBox())!;
  return box.x + box.width / 2;
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 5, from.y + 5, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 15 });
  await page.mouse.up();
}

/** Drags an event in the time grid so that its start lands on the given day and hour. */
async function dragEventTo(page: Page, summary: string, header: string, hourLabel: string) {
  const box = (await page.locator(".rbc-event", { hasText: summary }).first().boundingBox())!;
  const grab = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 20) };
  await drag(page, grab, {
    x: await columnCenter(page, header),
    y: (await hourTop(page, hourLabel)) + (grab.y - box.y),
  });
}

test.describe("calendar", () => {
  test("seeded events show up in month, week, day and agenda views", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Team Sync", start: "20260312T100000", end: "20260312T110000" })
    );
    await seed(
      account,
      berlinEvent({ uid: "e2", summary: "Dentist", start: "20260320T150000", end: "20260320T160000" })
    );
    await openCalendar(page, account);

    await expect(page.getByText("Team Sync")).toBeVisible();
    await expect(page.getByText("Dentist")).toBeVisible();

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.getByText("Team Sync")).toBeVisible();
    await expect(page.getByText("10:00 AM – 11:00 AM")).toBeVisible();
    await expect(page.getByText("Dentist")).toBeHidden();

    await page.getByRole("button", { name: "Day", exact: true }).click();
    await expect(page.getByText("Team Sync")).toBeHidden();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Team Sync")).toBeVisible();

    await page.getByRole("button", { name: "Agenda" }).click();
    await expect(page.getByRole("row", { name: /Team Sync/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /Mar 20 .*Dentist/ })).toBeVisible();
  });

  test("remembers the last calendar view", async ({ page, account }) => {
    await openCalendar(page, account);
    await expect(page.getByRole("button", { name: "Month", exact: true })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.getByRole("button", { name: "Week", exact: true })).toHaveAttribute("aria-pressed", "true");

    await page.reload();
    await expect(page.getByRole("button", { name: "Week", exact: true })).toHaveAttribute("aria-pressed", "true", {
      timeout: 30_000,
    });
  });

  test("navigates between periods", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "April Fools", start: "20260415T090000", end: "20260415T100000" })
    );
    await openCalendar(page, account);

    await expect(page.getByText("April Fools")).toBeHidden();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("button", { name: "April 2026", exact: true })).toBeVisible();
    await expect(page.getByText("April Fools")).toBeVisible();

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByRole("button", { name: "February 2026", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Today", exact: true }).click();
    await expect(page.getByRole("button", { name: "March 2026", exact: true })).toBeVisible();
  });

  test("jumps to a month and year from the header", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Old Times", start: "20190710T090000", end: "20190710T100000" })
    );
    await seed(
      account,
      berlinEvent({ uid: "e2", summary: "Next Year", start: "20270205T090000", end: "20270205T100000" })
    );
    await openCalendar(page, account);

    await page.getByRole("button", { name: "March 2026" }).click();
    const picker = page.getByRole("dialog", { name: "Jump to a month" });
    await picker.getByRole("combobox", { name: "Year" }).click();
    await page.getByRole("option", { name: "2019", exact: true }).click();
    await picker.getByRole("button", { name: "July" }).click();
    await expect(picker).toBeHidden();
    await expect(page.getByRole("button", { name: "July 2019" })).toBeVisible();
    await expect(page.getByText("Old Times")).toBeVisible();

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await page.getByRole("button", { name: "June 30 – July 06" }).click();
    await expect(picker.getByRole("combobox", { name: "Year" })).toHaveText("2019");
    for (let i = 0; i < 8; i++) {
      await picker.getByRole("button", { name: "Next year" }).click();
    }
    await expect(picker.getByRole("combobox", { name: "Year" })).toHaveText("2027");
    await picker.getByRole("button", { name: "February" }).click();
    await expect(picker).toBeHidden();
    await page.getByRole("button", { name: "Month", exact: true }).click();
    await expect(page.getByRole("button", { name: "February 2027" })).toBeVisible();
    await expect(page.getByText("Next Year")).toBeVisible();

    await page.getByRole("button", { name: "Today", exact: true }).click();
    await expect(page.getByRole("button", { name: "March 2026" })).toBeVisible();
  });

  test("the sidebar's mini calendar jumps to a date and highlights the shown period", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Spring Party", start: "20260422T180000", end: "20260422T200000" })
    );
    await openCalendar(page, account);
    const mini = page.getByRole("grid", { name: "March 2026" });
    await expect(mini).toBeVisible();

    await page.getByRole("button", { name: "Go to the Next Month" }).click();
    await page.getByRole("button", { name: /April 22nd, 2026/ }).click();
    await expect(page.getByRole("button", { name: "April 2026", exact: true })).toBeVisible();
    await expect(page.getByText("Spring Party")).toBeVisible();

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.getByRole("button", { name: "April 19 – 25" })).toBeVisible();
    const highlighted = page.locator(".rdp-day.bg-primary\\/15");
    await expect(highlighted).toHaveCount(7);
    await expect(highlighted.first()).toHaveAttribute("data-day", "2026-04-19");

    await page.getByRole("button", { name: /April 8th, 2026/ }).click();
    await expect(page.getByRole("button", { name: "April 05 – 11" })).toBeVisible();
    await expect(page.getByText("Spring Party")).toBeHidden();
  });

  test("hides and shows calendars from the sidebar, remembering the choice", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.calendar, "Work", "#E91E63");
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Personal Thing", start: "20260312T100000", end: "20260312T110000" })
    );
    await seed(
      account,
      berlinEvent({ uid: "e2", summary: "Work Thing", start: "20260313T100000", end: "20260313T110000" }),
      "Work"
    );
    await openCalendar(page, account);
    const work = page.getByRole("checkbox", { name: "Work" });
    await expect(work).toBeChecked();
    await expect(page.getByRole("checkbox", { name: CALENDAR })).toBeChecked();
    await expect(page.getByText("Work Thing")).toBeVisible();

    await work.click();
    await expect(work).not.toBeChecked();
    await expect(page.getByText("Work Thing")).toBeHidden();
    await expect(page.getByText("Personal Thing")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Personal Thing")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("checkbox", { name: "Work" })).not.toBeChecked();
    await expect(page.getByText("Work Thing")).toBeHidden();

    await page.getByText("Work", { exact: true }).click();
    await expect(page.getByRole("checkbox", { name: "Work" })).toBeChecked();
    await expect(page.getByText("Work Thing")).toBeVisible();
  });

  test("lists read-only calendars with a lock", async ({ page, account }) => {
    await seedReadOnlyCalendar(account, "Holidays", [
      berlinEvent({ uid: "h1", summary: "Some Holiday", start: "20260316T090000", end: "20260316T100000" }),
    ]);
    await openCalendar(page, account);
    const row = page.getByRole("listitem").filter({ hasText: "Holidays" });
    await expect(row.getByLabel("Read-only")).toBeVisible();
    await expect(page.getByText("Some Holiday")).toBeVisible();
    await page.getByRole("checkbox", { name: "Holidays" }).uncheck();
    await expect(page.getByText("Some Holiday")).toBeHidden();
  });

  test("shows event details", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({
        uid: "e1",
        summary: "Planning",
        start: "20260312T100000",
        end: "20260312T113000",
        location: "Room 42",
        description: "Quarterly planning session",
        attendees: ["alice@example.com", "bob@example.com"],
      })
    );
    await openCalendar(page, account);
    await openEvent(page, "Planning");

    await expect(page.getByText("Thursday, March 12, 2026 10:00 AM - 11:30 AM")).toBeVisible();
    await expect(page.getByText("GMT+01:00")).toBeVisible();
    await expect(page.getByText("Room 42")).toBeVisible();
    await expect(page.getByText("Quarterly planning session")).toBeVisible();
    await expect(page.getByText(/alice@example\.com/)).toBeVisible();
    await expect(page.getByText(/bob@example\.com/)).toBeVisible();
  });

  test("clicking an event opens a preview next to it", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.calendar, "Work", "#E91E63");
    await seed(
      account,
      berlinEvent({
        uid: "e1",
        summary: "Retro",
        start: "20260311T140000",
        end: "20260311T150000",
        location: "Room 7",
        description: "What went well",
        rrule: "FREQ=WEEKLY;BYDAY=WE;COUNT=4",
      }),
      "Work"
    );
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();

    const event = page.locator(".rbc-event", { hasText: "Retro" });
    await event.click();
    const preview = page.getByRole("dialog", { name: "Retro" });
    await expect(preview).toBeVisible();
    await expect(page).toHaveURL(/\/pim\/events\/[^/]+$/);
    await expect(preview.getByText("Wednesday, March 11, 2026 2:00 PM - 3:00 PM")).toBeVisible();
    await expect(preview.getByText("Every week on Wednesday, 4 times")).toBeVisible();
    await expect(preview.getByText("Work", { exact: true })).toBeVisible();
    await expect(preview.getByText("Room 7")).toBeVisible();
    await expect(preview.getByText("What went well")).toBeVisible();

    const eventBox = (await event.boundingBox())!;
    const previewBox = (await preview.boundingBox())!;
    expect(previewBox.x).toBeGreaterThanOrEqual(eventBox.x + eventBox.width - 1);
    expect(previewBox.y).toBeLessThanOrEqual(eventBox.y + eventBox.height);
    expect(previewBox.y + previewBox.height).toBeGreaterThanOrEqual(eventBox.y);

    await page.keyboard.press("Escape");
    await expect(preview).toBeHidden();
    await expect(page).toHaveURL(/\/pim\/events$/);

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.locator(".rbc-event", { hasText: "Retro" }).click();
    await expect(preview.getByText("Wednesday, March 18, 2026 2:00 PM - 3:00 PM")).toBeVisible();
    await preview.getByRole("button", { name: "Close" }).click();
    await expect(preview).toBeHidden();
  });

  test("clicking another event while a preview is open switches to it", async ({ page, account }) => {
    await seed(account, berlinEvent({ uid: "e1", summary: "First", start: "20260312T100000", end: "20260312T110000" }));
    await seed(
      account,
      berlinEvent({ uid: "e2", summary: "Second", start: "20260313T100000", end: "20260313T110000" })
    );
    await openCalendar(page, account);
    await page.getByText("First").click();
    await expect(page.getByRole("dialog", { name: "First" })).toBeVisible();
    await page.getByText("Second").click();
    await expect(page.getByRole("dialog", { name: "Second" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "First" })).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Second" })).toBeHidden();
    await expect(page).toHaveURL(/\/pim\/events$/);
  });

  test("deletes an event from its preview after confirmation", async ({ page, account }) => {
    await seed(account, berlinEvent({ uid: "e1", summary: "Gone", start: "20260312T100000", end: "20260312T110000" }));
    await openCalendar(page, account);
    await openEvent(page, "Gone");
    const preview = page.getByRole("dialog", { name: "Gone" });

    await preview.getByRole("button", { name: "Delete" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete Confirmation" });
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    await expect(preview).toBeVisible();

    await preview.getByRole("button", { name: "Delete" }).click();
    await confirm.getByRole("button", { name: "Delete" }).click();
    await expect(preview).toBeHidden();
    await expect(page.getByText("Gone")).toBeHidden();
    await expect.poll(() => eventsOnServer(account)).toHaveLength(0);
  });

  test("the preview of a read-only event has no edit or delete", async ({ page, account }) => {
    await seedReadOnlyCalendar(account, "Holidays", [
      berlinEvent({ uid: "h1", summary: "Some Holiday", start: "20260316T090000", end: "20260316T100000" }),
    ]);
    await openCalendar(page, account);
    await openEvent(page, "Some Holiday");
    const preview = page.getByRole("dialog", { name: "Some Holiday" });
    await expect(preview.getByText("Holidays", { exact: true })).toBeVisible();
    await expect(preview.getByRole("button", { name: "Duplicate" })).toBeVisible();
    await expect(preview.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(preview.getByRole("button", { name: "Delete" })).toHaveCount(0);
  });

  test("opening an event's address directly shows it over the calendar", async ({ page, account }) => {
    const item = await addItem(
      account,
      CALENDAR,
      "e1",
      berlinEvent({ uid: "e1", summary: "Far Away", start: "20260715T100000", end: "20260715T110000" })
    );
    const col = await findCollection(account, CALENDAR);
    await page.clock.setFixedTime(NOW);
    await loginAndWait(page, account);
    await page.goto(`/pim/events/${col.uid}|${item.uid}`);

    const preview = page.getByRole("dialog", { name: "Far Away" });
    await expect(preview).toBeVisible({ timeout: 30_000 });
    await expect(preview.getByText("Wednesday, July 15, 2026 10:00 AM - 11:00 AM")).toBeVisible();
    await preview.getByRole("button", { name: "Close" }).click();
    await expect(preview).toBeHidden();
    await expect(page.getByRole("button", { name: "July 2026", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/pim\/events$/);
    await expect(page.locator(".rbc-event", { hasText: "Far Away" })).toBeVisible();
  });

  test("drags an event to another day and time", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Movable", start: "20260312T100000", end: "20260312T113000" })
    );
    await page.setViewportSize({ width: 1280, height: 1200 });
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();

    await dragEventTo(page, "Movable", "13 Fri", "2:00 PM");
    await expect(page.locator(".rbc-event", { hasText: "2:00 PM – 3:30 PM" })).toBeVisible();

    await expect
      .poll(async () => (await eventsOnServer(account))[0])
      .toContain("DTSTART;TZID=Europe/Berlin:20260313T140000");
    const ics = (await eventsOnServer(account))[0];
    expect(ics).toContain("UID:e1");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20260313T153000");
    expect(await eventsOnServer(account)).toHaveLength(1);
  });

  test("dragging an event keeps its timezone", async ({ page, account }) => {
    await seed(
      account,
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//etesync-web e2e//EN",
        "BEGIN:VEVENT",
        "UID:ny1",
        "DTSTAMP:20260301T000000Z",
        "SUMMARY:NY Standup",
        "DTSTART;TZID=America/New_York:20260312T090000",
        "DTEND;TZID=America/New_York:20260312T093000",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n")
    );
    await page.setViewportSize({ width: 1280, height: 1200 });
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.locator(".rbc-event", { hasText: "2:00 PM – 2:30 PM" })).toBeVisible();

    await dragEventTo(page, "NY Standup", "12 Thu", "4:00 PM");
    await expect
      .poll(async () => (await eventsOnServer(account))[0])
      .toContain("DTSTART;TZID=America/New_York:20260312T110000");
    expect((await eventsOnServer(account))[0]).toContain("DTEND;TZID=America/New_York:20260312T113000");
  });

  test("resizes an event by dragging its bottom edge", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Stretchy", start: "20260312T100000", end: "20260312T110000" })
    );
    await page.setViewportSize({ width: 1280, height: 1200 });
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();

    const event = page.locator(".rbc-event", { hasText: "Stretchy" });
    await event.hover();
    const handle = event.locator(".rbc-addons-dnd-resize-ns-icon").last();
    await expect(handle).toBeVisible();
    const box = (await handle.boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await drag(page, from, { x: from.x, y: (await hourTop(page, "12:00 PM")) + 3 });
    await expect(page.locator(".rbc-event", { hasText: "10:00 AM – 12:00 PM" })).toBeVisible();
    await expect
      .poll(async () => (await eventsOnServer(account))[0])
      .toContain("DTEND;TZID=Europe/Berlin:20260312T120000");
    expect((await eventsOnServer(account))[0]).toContain("DTSTART;TZID=Europe/Berlin:20260312T100000");
  });

  test("drags an all-day event to another day in the month view", async ({ page, account }) => {
    await seed(
      account,
      vevent({
        uid: "ad1",
        summary: "Offsite",
        start: new Date("2026-03-12T00:00:00Z"),
        end: new Date("2026-03-14T00:00:00Z"),
        allDay: true,
      })
    );
    await openCalendar(page, account);
    const event = page.locator(".rbc-event", { hasText: "Offsite" });
    const box = (await event.boundingBox())!;
    const target = (await page.locator(".rbc-month-row").nth(2).locator(".rbc-day-bg").nth(2).boundingBox())!;
    await drag(page, { x: box.x + 20, y: box.y + box.height / 2 }, { x: target.x + 20, y: target.y + 30 });

    await expect.poll(async () => (await eventsOnServer(account))[0]).toMatch(/^DTSTART;VALUE=DATE:20260317$/m);
    expect((await eventsOnServer(account))[0]).toMatch(/^DTEND;VALUE=DATE:20260319$/m);
  });

  test("moves a timed event into the all-day row", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Promote", start: "20260312T100000", end: "20260312T110000" })
    );
    await page.setViewportSize({ width: 1280, height: 1200 });
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();
    const box = (await page.locator(".rbc-event", { hasText: "Promote" }).boundingBox())!;
    const allDay = (await page.locator(".rbc-allday-cell .rbc-day-bg").nth(5).boundingBox())!;
    await drag(page, { x: box.x + box.width / 2, y: box.y + 10 }, { x: allDay.x + allDay.width / 2, y: allDay.y + 10 });

    await expect.poll(async () => (await eventsOnServer(account))[0]).toMatch(/^DTSTART;VALUE=DATE:20260313$/m);
    expect((await eventsOnServer(account))[0]).toMatch(/^DTEND;VALUE=DATE:20260314$/m);
  });

  test("read-only and repeating events can't be dragged", async ({ page, account }) => {
    await seedReadOnlyCalendar(account, "Holidays", [
      berlinEvent({ uid: "h1", summary: "Fixed Holiday", start: "20260312T100000", end: "20260312T110000" }),
    ]);
    await seed(
      account,
      berlinEvent({
        uid: "r1",
        summary: "Series",
        start: "20260310T140000",
        end: "20260310T150000",
        rrule: "FREQ=DAILY;COUNT=2",
      })
    );
    await page.setViewportSize({ width: 1280, height: 1200 });
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();

    await dragEventTo(page, "Fixed Holiday", "13 Fri", "4:00 PM");
    await dragEventTo(page, "Series", "13 Fri", "6:00 PM");
    await expect(page.locator(".rbc-event", { hasText: "10:00 AM – 11:00 AM" })).toBeVisible();
    await expect(page.locator(".rbc-event", { hasText: "Series" })).toHaveCount(2);
    await expect(page.locator(".rbc-addons-dnd-resizable")).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect((await eventsOnServer(account))[0]).toContain("DTSTART;TZID=Europe/Berlin:20260310T140000");
  });

  test("events without a COLOR property show up and open (ical.js 1.5 regression)", async ({ page, account }) => {
    await seed(
      account,
      vevent({
        uid: "utc-1",
        summary: "UTC Event",
        start: new Date("2026-03-12T09:00:00Z"),
        end: new Date("2026-03-12T10:00:00Z"),
      })
    );
    await openCalendar(page, account);
    await openEvent(page, "UTC Event");
    await expect(page.getByText("Thursday, March 12, 2026 10:00 AM - 11:00 AM")).toBeVisible();
  });

  test("creates a timed event", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("Lunch with Bob");
    await pickDateTime(page, "Start", { day: 12, hour: 12, minute: 30 });
    await expectDateTime(page, "End", "03/12/2026 1:30 PM");
    await pickDateTime(page, "End", { day: 12, hour: 14, minute: 0 });
    await page.getByPlaceholder("Add location").fill("Cafe");
    await page.getByPlaceholder("Add description").fill("Bring the notes");
    await save(page);

    await expect(page.getByText("Lunch with Bob")).toBeVisible();
    await openEvent(page, "Lunch with Bob");
    await expect(page.getByText("Thursday, March 12, 2026 12:30 PM - 2:00 PM")).toBeVisible();
    await expect(page.getByText("Cafe")).toBeVisible();
    await expect(page.getByText("Bring the notes")).toBeVisible();

    const ics = eventWithSummary(await eventsOnServer(account), "Lunch with Bob");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260312T123000");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20260312T140000");
    expect(ics).toContain("LOCATION:Cafe");
    expect(ics).toContain("DESCRIPTION:Bring the notes");
    expect(ics).not.toMatch(/^COLOR[:;]/m);
  });

  test("accepts a date and time typed into the start field", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("Typed");
    const start = page.getByLabel("Start date", { exact: true });
    await start.fill("03/12/2026");
    await expect(start).toHaveValue("03/12/2026");
    const time = page.getByRole("combobox", { name: "Start time" });
    await time.fill("12:30pm");
    await time.press("Tab");
    await expect(time).toHaveValue("12:30 PM");
    await save(page);

    const ics = eventWithSummary(await eventsOnServer(account), "Typed");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260312T123000");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20260312T133000");
  });

  test("moving the start keeps the duration, also while typing", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Review", start: "20260312T100000", end: "20260312T113000" })
    );
    await openCalendar(page, account);
    await openEvent(page, "Review");
    await page.getByRole("button", { name: "Edit" }).click();

    await pickDateTime(page, "Start", { day: 13, hour: 15, minute: 0 });
    await expectDateTime(page, "End", "03/13/2026 4:30 PM");

    const start = page.getByLabel("Start date", { exact: true });
    await start.clear();
    await start.pressSequentially("03/16/2026");
    await expectDateTime(page, "End", "03/16/2026 4:30 PM");
    const time = page.getByRole("combobox", { name: "Start time" });
    await time.clear();
    await time.pressSequentially("9:00 AM");
    await expectDateTime(page, "End", "03/16/2026 10:30 AM");
    await time.press("Tab");
    await save(page);

    await openEvent(page, "Review");
    await expect(page.getByText("Monday, March 16, 2026 9:00 AM - 10:30 AM")).toBeVisible();
  });

  test("picks times from 15-minute lists, showing durations for the end", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);
    await page.getByPlaceholder("Enter title").fill("Listed");
    await pickDateTime(page, "Start", { day: 12 });

    await page.getByRole("combobox", { name: "Start time" }).click();
    const startList = page.getByRole("listbox", { name: "Start time" });
    await expect(startList.getByRole("option")).toHaveCount(96);
    await expect(startList.getByRole("option").first()).toHaveAccessibleName("12:00 AM");
    await startList.getByRole("option", { name: "2:15 PM", exact: true }).click();
    await expect(startList).toBeHidden();
    await expectDateTime(page, "Start", "03/12/2026 2:15 PM");
    await expectDateTime(page, "End", "03/12/2026 3:15 PM");
    await expect(page.getByRole("status", { name: "Duration" })).toHaveText("1 h");

    await page.getByRole("combobox", { name: "End time" }).click();
    const endList = page.getByRole("listbox", { name: "End time" });
    await expect(endList.getByRole("option").first()).toHaveAccessibleName("2:30 PM (15 min)");
    await endList.getByRole("option", { name: "3:45 PM (1 h 30 min)" }).click();
    await expect(page.getByRole("status", { name: "Duration" })).toHaveText("1 h 30 min");
    await save(page);

    const ics = eventWithSummary(await eventsOnServer(account), "Listed");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260312T141500");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20260312T154500");
  });

  test("the time lists work with the keyboard and accept typed times", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);
    await page.getByPlaceholder("Enter title").fill("Keyed");
    await expectDateTime(page, "Start", "03/11/2026 11:00 AM");

    const start = page.getByRole("combobox", { name: "Start time" });
    await start.focus();
    await expect(start).toHaveAttribute("aria-expanded", "true");
    await start.press("ArrowDown");
    await start.press("ArrowDown");
    await start.press("Enter");
    await expectDateTime(page, "Start", "03/11/2026 11:30 AM");
    await expectDateTime(page, "End", "03/11/2026 12:30 PM");

    const end = page.getByRole("combobox", { name: "End time" });
    await end.fill("4pm");
    await end.press("Tab");
    await expect(end).toHaveValue("4:00 PM");
    await expect(page.getByRole("status", { name: "Duration" })).toHaveText("4 h 30 min");

    await end.fill("half past nope");
    await expect(end).toHaveAttribute("aria-invalid", "true");
    await end.fill("16:10");
    await end.press("Tab");
    await save(page);

    const ics = eventWithSummary(await eventsOnServer(account), "Keyed");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260311T113000");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20260311T161000");
  });

  test("all-day hides the times and shows the number of days", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);
    await page.getByRole("checkbox", { name: "All Day" }).check();
    await expect(page.getByRole("combobox", { name: "Start time" })).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "End time" })).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Timezone" })).toHaveCount(0);
    await pickDateTime(page, "Start", { day: 16 });
    await pickDateTime(page, "End", { day: 17 });
    await expect(page.getByRole("status", { name: "Duration" })).toHaveText("2 days");
  });

  test("creates an all-day event", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("Conference");
    await page.getByRole("checkbox", { name: "All Day" }).check();
    await pickDateTime(page, "Start", { day: 16 });
    await pickDateTime(page, "End", { day: 17 });
    await save(page);

    await openEvent(page, "Conference");
    await expect(page.getByText(/Monday, March 16, 2026 - Tuesday, March 17, 2026/)).toBeVisible();

    const ics = eventWithSummary(await eventsOnServer(account), "Conference");
    expect(ics).toMatch(/^DTSTART;VALUE=DATE:20260316$/m);
    expect(ics).toMatch(/^DTEND;VALUE=DATE:20260318$/m);
  });

  test("stores all-day events as plain dates without a timezone", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("Holiday");
    await page.getByRole("checkbox", { name: "All Day" }).check();
    await pickDateTime(page, "Start", { day: 16 });
    await pickDateTime(page, "End", { day: 16 });
    await save(page);

    const ics = eventWithSummary(await eventsOnServer(account), "Holiday");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260316");
    expect(ics).toContain("DTEND;VALUE=DATE:20260317");
  });

  test("clicking an empty slot quick-creates an event at that time", async ({ page, account }) => {
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await expect(page.getByText("2:00 PM", { exact: true })).toBeVisible();

    await clickEmptySlot(page, "2:00 PM");
    const quick = page.getByRole("dialog", { name: "New event" });
    await expect(quick.getByText("Wednesday, March 11 · 2:00 PM – 2:30 PM")).toBeVisible();
    await expect(quick.getByRole("combobox", { name: "Calendar" })).toHaveText(CALENDAR);
    await expect(page.locator(".etesync-draft-event")).toBeVisible();
    await expect(quick.getByLabel("Title")).toBeFocused();
    await page.keyboard.type("Slot Event");
    await page.keyboard.press("Enter");
    await expect(quick).toBeHidden();
    await expect(page.locator(".rbc-event", { hasText: "Slot Event" })).toBeVisible();
    await expect(page.locator(".etesync-draft-event")).toHaveCount(0);

    await expect.poll(async () => (await eventsOnServer(account)).length).toBe(1);
    const ics = eventWithSummary(await eventsOnServer(account), "Slot Event");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260311T140000");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20260311T143000");
  });

  test("dragging across empty time quick-creates an event for that range in the chosen calendar", async ({
    page,
    account,
  }) => {
    await createCollection(account, COL_TYPES.calendar, "Work", "#E91E63");
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Day", exact: true }).click();
    const from = (await page.getByText("9:00 AM", { exact: true }).boundingBox())!;
    const to = (await page.getByText("11:00 AM", { exact: true }).boundingBox())!;
    const x = from.x + from.width + 200;
    await page.mouse.move(x, from.y + 2);
    await page.mouse.down();
    await page.mouse.move(x, to.y - 5, { steps: 10 });
    await page.mouse.up();

    const quick = page.getByRole("dialog", { name: "New event" });
    await expect(quick.getByText("Wednesday, March 11 · 9:00 AM – 11:00 AM")).toBeVisible();
    await quick.getByLabel("Title").fill("Workshop");
    await quick.getByRole("combobox", { name: "Calendar" }).click();
    await page.getByRole("option", { name: "Work" }).click();
    await expect(quick.getByRole("combobox", { name: "Calendar" })).toHaveText("Work");
    await quick.getByRole("button", { name: "Save" }).click();
    await expect(quick).toBeHidden();

    await expect.poll(async () => (await eventsOnServer(account, "Work")).length).toBe(1);
    const ics = eventWithSummary(await eventsOnServer(account, "Work"), "Workshop");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260311T090000");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20260311T110000");
    expect(await eventsOnServer(account)).toHaveLength(0);
  });

  test("clicking a day in the month view quick-creates an all-day event", async ({ page, account }) => {
    await openCalendar(page, account);
    const cell = page.locator(".rbc-month-row").nth(2).locator(".rbc-day-bg").nth(4);
    await cell.click({ position: { x: 40, y: 60 } });
    const quick = page.getByRole("dialog", { name: "New event" });
    await expect(quick.getByText("Thursday, March 19 · All day")).toBeVisible();
    await quick.getByLabel("Title").fill("Day Off");
    await quick.getByLabel("Title").press("Enter");
    await expect(page.getByText("Day Off")).toBeVisible();

    await expect.poll(async () => (await eventsOnServer(account)).length).toBe(1);
    const ics = eventWithSummary(await eventsOnServer(account), "Day Off");
    expect(ics).toMatch(/^DTSTART;VALUE=DATE:20260319$/m);
    expect(ics).toMatch(/^DTEND;VALUE=DATE:20260320$/m);
  });

  test("escape discards a quick-created event", async ({ page, account }) => {
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await clickEmptySlot(page, "2:00 PM");
    const quick = page.getByRole("dialog", { name: "New event" });
    await quick.getByLabel("Title").fill("Nope");
    await page.keyboard.press("Escape");
    await expect(quick).toBeHidden();
    await expect(page.locator(".etesync-draft-event")).toHaveCount(0);
    await expect(page.getByText("Nope")).toHaveCount(0);
    expect(await eventsOnServer(account)).toHaveLength(0);
  });

  test("more options opens the full editor with what was typed", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.calendar, "Work", "#E91E63");
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await clickEmptySlot(page, "2:00 PM");
    const quick = page.getByRole("dialog", { name: "New event" });
    await quick.getByLabel("Title").fill("Detailed");
    await quick.getByRole("combobox", { name: "Calendar" }).click();
    await page.getByRole("option", { name: "Work" }).click();
    await quick.getByRole("button", { name: "More options" }).click();

    await expect(page.getByRole("heading", { name: "New Event" })).toBeVisible();
    await expect(page.getByPlaceholder("Enter title")).toHaveValue("Detailed");
    await expectDateTime(page, "Start", "03/11/2026 2:00 PM");
    await expectDateTime(page, "End", "03/11/2026 2:30 PM");
    await expect(page.getByLabel("Saving to")).toHaveText("Work");
    await page.getByPlaceholder("Add location").fill("Lab");
    await save(page);

    await expect.poll(async () => (await eventsOnServer(account, "Work")).length).toBe(1);
    const ics = eventWithSummary(await eventsOnServer(account, "Work"), "Detailed");
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260311T140000");
    expect(ics).toContain("LOCATION:Lab");
  });

  test("more options from the month view opens an all-day event in the editor", async ({ page, account }) => {
    await openCalendar(page, account);
    const cell = page.locator(".rbc-month-row").nth(2).locator(".rbc-day-bg").nth(4);
    await cell.click({ position: { x: 40, y: 60 } });
    await page.getByRole("dialog", { name: "New event" }).getByRole("button", { name: "More options" }).click();
    await expect(page.getByRole("checkbox", { name: "All Day" })).toBeChecked();
    await expectDateTime(page, "Start", "03/19/2026");
    await expectDateTime(page, "End", "03/19/2026");
  });

  test("edits an event's title and time", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Review", start: "20260312T100000", end: "20260312T110000" })
    );
    await openCalendar(page, account);
    await openEvent(page, "Review");

    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("heading", { name: "Edit Event" })).toBeVisible();
    await expect(page.getByPlaceholder("Enter title")).toHaveValue("Review");
    await expectDateTime(page, "Start", "03/12/2026 10:00 AM");

    await page.getByPlaceholder("Enter title").fill("Code Review");
    await pickDateTime(page, "Start", { day: 13, hour: 15, minute: 0 });
    await pickDateTime(page, "End", { day: 13, hour: 16, minute: 15 });
    await save(page);

    await expect(page.getByRole("heading", { name: "Edit Event" })).toBeHidden();
    await expect(page).toHaveURL(/\/pim\/events$/);
    await openEvent(page, "Code Review");
    await expect(page.getByText("Friday, March 13, 2026 3:00 PM - 4:15 PM")).toBeVisible();

    const contents = await eventsOnServer(account);
    expect(contents).toHaveLength(1);
    expect(contents[0]).toContain("UID:e1");
    expect(contents[0]).toContain("SUMMARY:Code Review");
    expect(contents[0]).toContain("DTSTART;TZID=Europe/Berlin:20260313T150000");
    expect(contents[0]).toContain("DTEND;TZID=Europe/Berlin:20260313T161500");
  });

  test("cancelling an edit discards the changes", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Keep Me", start: "20260312T100000", end: "20260312T110000" })
    );
    await openCalendar(page, account);
    await openEvent(page, "Keep Me");

    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByPlaceholder("Enter title").fill("Changed");
    await page.getByRole("button", { name: "Cancel" }).click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await discard.getByRole("button", { name: "Cancel" }).click();
    await expect(discard).toBeHidden();
    await expect(page.getByPlaceholder("Enter title")).toHaveValue("Changed");

    await page.keyboard.press("Escape");
    await discard.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("heading", { name: "Edit Event" })).toBeHidden();
    await expect(page.getByText("Keep Me")).toBeVisible();
    await expect(page.getByText("Changed")).toHaveCount(0);
    const contents = await eventsOnServer(account);
    expect(contents).toHaveLength(1);
    expect(contents[0]).toContain("SUMMARY:Keep Me");
  });

  test("the editor opens in a panel over the calendar and its addresses still work", async ({ page, account }) => {
    const item = await addItem(
      account,
      CALENDAR,
      "e1",
      berlinEvent({ uid: "e1", summary: "Linked", start: "20260312T100000", end: "20260312T110000" })
    );
    const col = await findCollection(account, CALENDAR);
    await openCalendar(page, account);

    await startNewEvent(page);
    await expect(page).toHaveURL(/\/pim\/events\/new$/);
    const panel = page.getByRole("dialog", { name: "New Event" });
    await expect(panel).toBeVisible();
    await expect(panel.getByPlaceholder("Enter title")).toBeFocused();
    await expect
      .poll(async () => {
        const box = (await panel.boundingBox())!;
        return Math.round(box.x + box.width);
      })
      .toBe(1280);
    await expect(page.locator(".rbc-calendar")).toBeAttached();
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/\/pim\/events$/);

    await page.goto(`/pim/events/${col.uid}|${item.uid}/edit`);
    const edit = page.getByRole("dialog", { name: "Edit Event" });
    await expect(edit).toBeVisible({ timeout: 30_000 });
    await expect(edit.getByPlaceholder("Enter title")).toHaveValue("Linked");
    await edit.getByPlaceholder("Enter title").fill("Linked Again");
    await save(page);
    await expect(page).toHaveURL(/\/pim\/events$/);
    await expect(page.getByText("Linked Again")).toBeVisible();
    await expect.poll(async () => (await eventsOnServer(account))[0]).toContain("SUMMARY:Linked Again");

    await page.goto("/pim/events/new");
    await expect(page.getByRole("dialog", { name: "New Event" })).toBeVisible({ timeout: 30_000 });
  });

  test("warns before closing the editor with unsaved changes", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "New Event" })).toBeHidden();

    await startNewEvent(page);
    await page.getByPlaceholder("Add location").fill("Somewhere");
    await page.getByRole("button", { name: "Close" }).click();
    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard.getByText("You have unsaved changes")).toBeVisible();
    await discard.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByPlaceholder("Add location")).toHaveValue("Somewhere");
    await page.getByRole("button", { name: "Close" }).click();
    await discard.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("dialog", { name: "New Event" })).toBeHidden();
    expect(await eventsOnServer(account)).toHaveLength(0);
  });

  test("cancelling a new event does not create it", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);
    await page.getByPlaceholder("Enter title").fill("Never Saved");
    await pickDateTime(page, "Start", { day: 12, hour: 9, minute: 0 });
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("dialog", { name: "Discard changes?" }).getByRole("button", { name: "Discard" }).click();

    await expect(page.getByRole("button", { name: "March 2026", exact: true })).toBeVisible();
    await expect(page.getByText("Never Saved")).toBeHidden();
    expect(await eventsOnServer(account)).toHaveLength(0);
  });

  test("rejects an end time before the start time", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("Backwards");
    await pickDateTime(page, "Start", { day: 12, hour: 15, minute: 0 });
    await pickDateTime(page, "End", { day: 12, hour: 14, minute: 0 });
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText(/End time must be later than start time/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "New Event" })).toBeVisible();
    expect(await eventsOnServer(account)).toHaveLength(0);
  });

  test("keeps the form open and reports it when saving fails", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Standup", start: "20260312T100000", end: "20260312T110000" })
    );
    await openCalendar(page, account);
    await openEvent(page, "Standup");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByPlaceholder("Enter title").fill("Renamed");

    await page.route(/\/item\/batch\//, (route) => route.fulfill({ status: 500, body: "Simulated failure" }));
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText(/Could not save event/)).toBeVisible();
    await expect(page.getByPlaceholder("Enter title")).toHaveValue("Renamed");
  });

  test("requires a start time", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("No Time");
    await page.getByLabel("Start date", { exact: true }).clear();
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText(/start and end time must be set/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "New Event" })).toBeVisible();
    expect(await eventsOnServer(account)).toHaveLength(0);
  });

  test("duplicates an event", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({
        uid: "e1",
        summary: "Weekly 1:1",
        start: "20260312T100000",
        end: "20260312T110000",
        location: "Office",
      })
    );
    await openCalendar(page, account);
    await openEvent(page, "Weekly 1:1");

    await page.getByRole("button", { name: "Duplicate" }).click();
    await expect(page.getByRole("heading", { name: "New Event" })).toBeVisible();
    await expect(page.getByPlaceholder("Enter title")).toHaveValue("Copy of Weekly 1:1");
    await expect(page.getByPlaceholder("Add location")).toHaveValue("Office");
    await pickDateTime(page, "Start", { day: 19, hour: 10, minute: 0 });
    await pickDateTime(page, "End", { day: 19, hour: 11, minute: 0 });
    await save(page);

    await page.getByRole("tab", { name: "Calendar" }).click();
    await expect(page.getByText("Weekly 1:1", { exact: true })).toBeVisible();
    await expect(page.getByText("Copy of Weekly 1:1")).toBeVisible();

    const contents = await eventsOnServer(account);
    expect(contents).toHaveLength(2);
    const copy = eventWithSummary(contents, "Copy of Weekly 1:1");
    expect(copy).not.toContain("UID:e1");
    expect(copy).toContain("LOCATION:Office");
    expect(copy).toContain("DTSTART;TZID=Europe/Berlin:20260319T100000");
    const original = eventWithSummary(contents, "Weekly 1:1");
    expect(original).toContain("UID:e1");
    expect(original).toContain("DTSTART;TZID=Europe/Berlin:20260312T100000");
  });

  test("deletes an event after confirmation", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Obsolete", start: "20260312T100000", end: "20260312T110000" })
    );
    await openCalendar(page, account);
    await openEvent(page, "Obsolete");
    await page.getByRole("button", { name: "Edit" }).click();

    await page.getByRole("button", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete Confirmation" });
    await expect(dialog.getByText("Are you sure you would like to delete this event?")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Edit Event" })).toBeVisible();
    expect(await eventsOnServer(account)).toHaveLength(1);

    await page.getByRole("button", { name: "Delete" }).click();
    await dialog.getByRole("button", { name: "Delete" }).click();

    await expect(page.getByRole("button", { name: "March 2026", exact: true })).toBeVisible();
    await expect(page.getByText("Obsolete")).toBeHidden();
    await expect.poll(() => eventsOnServer(account)).toHaveLength(0);
  });

  test("seeded recurring events show on every occurrence", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({
        uid: "e1",
        summary: "Standup",
        start: "20260309T091500",
        end: "20260309T093000",
        rrule: "FREQ=DAILY;COUNT=3",
      })
    );
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.getByText("Standup")).toHaveCount(3);

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Standup")).toHaveCount(0);
  });

  test("creates a recurring event", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("Gym");
    await pickDateTime(page, "Start", { day: 9, hour: 7, minute: 0 });
    await pickDateTime(page, "End", { day: 9, hour: 8, minute: 0 });
    await chooseRepeat(page, "Custom…");

    await page.getByLabel("Repeat frequency").click();
    await page.getByRole("option", { name: "daily" }).click();
    await page.getByLabel("Repeat interval").fill("2");
    await page.getByLabel("Repeat ends").click();
    await page.getByRole("option", { name: "For", exact: true }).click();
    await page.getByLabel("Number of events").fill("3");
    await save(page);

    await page.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.getByText("Gym")).toHaveCount(3);

    const ics = eventWithSummary(await eventsOnServer(account), "Gym");
    expect(ics).toMatch(/^RRULE:.*FREQ=DAILY/m);
    expect(ics).toMatch(/^RRULE:.*INTERVAL=2/m);
    expect(ics).toMatch(/^RRULE:.*COUNT=3/m);
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20260309T070000");
  });

  test("saves the right rule for each repeat preset", async ({ page, account }) => {
    // Wednesday, March 25 2026: the fourth and also the last Wednesday of the month
    const presets: [string, string][] = [
      ["Every day", "FREQ=DAILY"],
      ["Every week on Wednesday", "FREQ=WEEKLY;BYDAY=WE"],
      ["Every month on the fourth Wednesday", "FREQ=MONTHLY;BYDAY=4WE"],
      ["Every month on the last Wednesday", "FREQ=MONTHLY;BYDAY=-1WE"],
      ["Every year on March 25", "FREQ=YEARLY"],
      ["Every weekday (Mon–Fri)", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
    ];
    test.setTimeout(180_000);
    await openCalendar(page, account);
    for (const [index, [label]] of presets.entries()) {
      await startNewEvent(page);
      await page.getByPlaceholder("Enter title").fill(`Preset ${index}`);
      await pickDateTime(page, "Start", { day: 25, hour: 18 });
      await chooseRepeat(page, label);
      await save(page);
    }
    await expect.poll(async () => (await eventsOnServer(account)).length).toBe(presets.length);
    const contents = await eventsOnServer(account);
    for (const [index, [, rule]] of presets.entries()) {
      expect(rruleOf(eventWithSummary(contents, `Preset ${index}`))).toBe(rule);
    }
  });

  test("repeat presets follow the start date", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);
    await page.getByPlaceholder("Enter title").fill("Follower");
    await pickDateTime(page, "Start", { day: 25, hour: 9 });
    await chooseRepeat(page, "Every month on the last Wednesday");

    await pickDateTime(page, "Start", { day: 19 });
    await expect(page.getByRole("combobox", { name: "Repeat", exact: true })).toHaveText(
      "Every month on the third Thursday"
    );
    await chooseRepeat(page, "Every week on Thursday");
    await pickDateTime(page, "Start", { day: 20 });
    await expect(page.getByRole("combobox", { name: "Repeat", exact: true })).toHaveText("Every week on Friday");
    await save(page);

    await expect.poll(async () => rruleOf((await eventsOnServer(account))[0] ?? "")).toBe("FREQ=WEEKLY;BYDAY=FR");
  });

  test("an existing rule shows as its preset, or as custom", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({
        uid: "e1",
        summary: "Thursdays",
        start: "20260312T100000",
        end: "20260312T110000",
        rrule: "FREQ=WEEKLY;BYDAY=TH",
      })
    );
    await seed(
      account,
      berlinEvent({
        uid: "e2",
        summary: "Thrice",
        start: "20260313T100000",
        end: "20260313T110000",
        rrule: "FREQ=DAILY;COUNT=3",
      })
    );
    await openCalendar(page, account);
    await openEvent(page, "Thursdays");
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("combobox", { name: "Repeat", exact: true })).toHaveText("Every week on Thursday");
    await expect(page.getByLabel("Repeat frequency")).toHaveCount(0);

    await chooseRepeat(page, "Does not repeat");
    await save(page);
    await expect
      .poll(async () => rruleOf(eventWithSummary(await eventsOnServer(account), "Thursdays")))
      .toBeUndefined();

    await openEvent(page, "Thrice");
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("combobox", { name: "Repeat", exact: true })).toHaveText("Custom…");
    await expect(page.getByLabel("Number of events")).toHaveValue("3");
  });

  test("the custom rule editor repeats on the last weekday of a month or of a year", async ({ page, account }) => {
    await openCalendar(page, account);
    await startNewEvent(page);
    await page.getByPlaceholder("Enter title").fill("Last Saturday");
    await pickDateTime(page, "Start", { day: 28, hour: 20 });
    await chooseRepeat(page, "Custom…");
    await chooseOption(page, "Repeat frequency", "monthly");
    await chooseOption(page, "Repeat on", "On a weekday");
    await expect(page.getByRole("combobox", { name: "Week of the month" })).toHaveText("Fourth");
    await expect(page.getByRole("combobox", { name: "Day of the week" })).toHaveText("Saturday");
    await chooseOption(page, "Week of the month", "Last");
    await save(page);

    await startNewEvent(page);
    await page.getByPlaceholder("Enter title").fill("February Party");
    await pickDateTime(page, "Start", { day: 11, hour: 20 });
    await chooseRepeat(page, "Custom…");
    await chooseOption(page, "Repeat frequency", "yearly");
    await page.getByRole("toolbar", { name: "Months" }).getByRole("button", { name: "Feb" }).click();
    await chooseOption(page, "Repeat on", "On a weekday");
    await chooseOption(page, "Week of the month", "Last");
    await chooseOption(page, "Day of the week", "Saturday");
    await save(page);

    await expect.poll(async () => (await eventsOnServer(account)).length).toBe(2);
    const contents = await eventsOnServer(account);
    expect(rruleOf(eventWithSummary(contents, "Last Saturday"))).toBe("FREQ=MONTHLY;BYDAY=-1SA");
    const yearly = rruleOf(eventWithSummary(contents, "February Party"))!.split(";").sort();
    expect(yearly).toEqual(["BYDAY=-1SA", "BYMONTH=2", "FREQ=YEARLY"]);

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Last Saturday")).toBeVisible();
    await page.getByText("Last Saturday").click();
    await expect(page.getByText("Every month on the last Saturday")).toBeVisible();
  });

  test("duplicates an event into another calendar", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.calendar, "Work");
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Standup", start: "20260312T100000", end: "20260312T103000" })
    );
    await openCalendar(page, account);
    await openEvent(page, "Standup");

    await page.getByRole("button", { name: "Duplicate" }).click();
    await expect(page.getByRole("heading", { name: "New Event" })).toBeVisible();
    await page.getByLabel("Saving to").click();
    await page.getByRole("option", { name: "Work" }).click();
    await expect(page.getByRole("listbox")).toBeHidden();
    await save(page);

    await expect.poll(async () => (await eventsOnServer(account, "Work")).length).toBe(1);
    const copy = eventWithSummary(await eventsOnServer(account, "Work"), "Copy of Standup");
    expect(copy).not.toContain("UID:e1");
    expect(copy).toContain("DTSTART;TZID=Europe/Berlin:20260312T100000");
    const original = await eventsOnServer(account);
    expect(original).toHaveLength(1);
    expect(original[0]).toContain("UID:e1");
  });

  test("moves an event to another calendar", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.calendar, "Work", "#E91E63");
    await seed(
      account,
      berlinEvent({
        uid: "move-me",
        summary: "Wrong Place",
        start: "20260312T100000",
        end: "20260312T110000",
        location: "Office",
      })
    );
    await openCalendar(page, account);
    await openEvent(page, "Wrong Place");
    await page.getByRole("button", { name: "Edit" }).click();

    await expect(page.getByLabel("Saving to")).toBeEnabled();
    await page.getByLabel("Saving to").click();
    await page.getByRole("option", { name: "Work" }).click();
    await expect(page.getByText(`The event will be moved from ${CALENDAR}.`)).toBeVisible();
    await save(page);

    await expect.poll(async () => (await eventsOnServer(account, "Work")).length).toBe(1);
    const moved = (await eventsOnServer(account, "Work"))[0];
    expect(moved).toContain("UID:move-me");
    expect(moved).toContain("SUMMARY:Wrong Place");
    expect(moved).toContain("LOCATION:Office");
    expect(moved).toContain("DTSTART;TZID=Europe/Berlin:20260312T100000");
    await expect.poll(async () => (await eventsOnServer(account)).length).toBe(0);

    await openEvent(page, "Wrong Place");
    await expect(page.getByRole("dialog", { name: "Wrong Place" }).getByText("Work", { exact: true })).toBeVisible();
    await expect(page.locator(".rbc-event", { hasText: "Wrong Place" })).toHaveCount(1);
  });

  test("read-only calendars can't be the source or the target of a move", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "mine", summary: "Mine", start: "20260312T100000", end: "20260312T110000" })
    );
    await seedReadOnlyCalendar(account, "Holidays", [
      berlinEvent({ uid: "h1", summary: "Some Holiday", start: "20260316T090000", end: "20260316T100000" }),
    ]);
    await openCalendar(page, account);

    await openEvent(page, "Mine");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByLabel("Saving to").click();
    await expect(page.getByRole("option", { name: CALENDAR })).toBeVisible();
    await expect(page.getByRole("option", { name: "Holidays" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { name: "Edit Event" })).toBeHidden();

    await page.getByText("Some Holiday").click();
    await page.getByRole("button", { name: "Duplicate" }).click();
    await expect(page.getByLabel("Saving to")).toHaveText(CALENDAR);
    await save(page);
    await expect.poll(async () => (await eventsOnServer(account)).length).toBe(2);
    expect(eventWithSummary(await eventsOnServer(account), "Copy of Some Holiday")).not.toContain("UID:h1");
    expect(await eventsOnServer(account, "Holidays")).toHaveLength(1);

    const holidays = await findCollection(account, "Holidays");
    const holiday = (await account.etebase.getCollectionManager().getItemManager(holidays).list()).data[0];
    await page.goto(`/pim/events/${holidays.uid}|${holiday.uid}/edit`);
    await expect(page.getByText("This event is in a read-only calendar")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel("Saving to")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
  });

  test("new events go to the default calendar chosen in the settings", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.calendar, "Work", "#E91E63");
    await seedReadOnlyCalendar(account, "Holidays");
    await openCalendar(page, account);

    await openSettings(page);
    const setting = page.getByRole("combobox", { name: "Default calendar" });
    await expect(setting).toHaveText(CALENDAR);
    await setting.click();
    await expect(page.getByRole("option", { name: "Holidays" })).toHaveCount(0);
    await page.getByRole("option", { name: "Work" }).click();
    await expect(setting).toHaveText("Work");

    await page.reload();
    await expect(page.getByRole("combobox", { name: "Default calendar" })).toHaveText("Work", { timeout: 30_000 });
    await page.goBack();
    await page.getByRole("tab", { name: "Calendar" }).click();

    await startNewEvent(page);
    await expect(page.getByLabel("Saving to")).toHaveText("Work");
    await page.getByPlaceholder("Enter title").fill("By Default");
    await save(page);
    await expect.poll(async () => (await eventsOnServer(account, "Work")).length).toBe(1);

    await page.getByRole("button", { name: "Day", exact: true }).click();
    await clickEmptySlot(page, "2:00 PM");
    const quick = page.getByRole("dialog", { name: "New event" });
    await expect(quick.getByRole("combobox", { name: "Calendar" })).toHaveText("Work");
    await page.keyboard.press("Escape");
  });

  test("falls back to the first writable calendar when the default one is gone", async ({ page, account }) => {
    const work = await createCollection(account, COL_TYPES.calendar, "Work", "#E91E63");
    await openCalendar(page, account);
    await openSettings(page);
    await page.getByRole("combobox", { name: "Default calendar" }).click();
    await page.getByRole("option", { name: "Work" }).click();

    const colMgr = account.etebase.getCollectionManager();
    work.delete();
    await colMgr.upload(work);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Default calendar" })).toHaveText(CALENDAR, {
      timeout: 30_000,
    });
    await page.goto("/pim/events/new");
    await expect(page.getByLabel("Saving to")).toHaveText(CALENDAR, { timeout: 30_000 });
  });

  test("saves to the chosen calendar", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.calendar, "Work");
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("Board Meeting");
    await pickDateTime(page, "Start", { day: 12, hour: 16, minute: 0 });
    await page.getByLabel("Saving to").click();
    await page.getByRole("option", { name: "Work" }).click();
    await expect(page.getByRole("listbox")).toBeHidden();
    await save(page);

    await expect(page.getByText("Board Meeting")).toBeVisible();
    await expect.poll(async () => (await eventsOnServer(account, "Work")).length).toBe(1);
    expect(eventWithSummary(await eventsOnServer(account, "Work"), "Board Meeting")).toContain(
      "DTSTART;TZID=Europe/Berlin:20260312T160000"
    );
    expect(await eventsOnServer(account)).toHaveLength(0);
  });

  test("saves an event in another timezone, interpreting the entered times in that timezone", async ({
    page,
    account,
  }) => {
    await openCalendar(page, account);
    await startNewEvent(page);

    await page.getByPlaceholder("Enter title").fill("NY Call");
    await pickDateTime(page, "Start", { day: 12, hour: 17, minute: 0 });
    await pickDateTime(page, "End", { day: 12, hour: 18, minute: 0 });
    await pickTimezone(page, "America/New York");
    await save(page);

    await openEvent(page, "NY Call");
    await expect(page.getByText("Thursday, March 12, 2026 10:00 PM - 11:00 PM")).toBeVisible();

    const ics = eventWithSummary(await eventsOnServer(account), "NY Call");
    expect(ics).toContain("DTSTART;TZID=America/New_York:20260312T170000");
    expect(ics).toContain("DTEND;TZID=America/New_York:20260312T180000");

    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("combobox", { name: "Timezone" })).toHaveText("America/New York");
    await expectDateTime(page, "Start", "03/12/2026 5:00 PM");
  });

  test("shows the change history of an event", async ({ page, account }) => {
    await seed(account, berlinEvent({ uid: "e1", summary: "Draft", start: "20260312T100000", end: "20260312T110000" }));
    await openCalendar(page, account);
    await openEvent(page, "Draft");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByPlaceholder("Enter title").fill("Final");
    await save(page);

    await openEvent(page, "Final");
    await page.getByRole("button", { name: "Change History" }).click();
    await expect(page.getByText("Final")).toBeVisible();
    await expect(page.getByText("Draft")).toBeVisible();

    await page.getByText("Draft").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/SUMMARY:Draft/)).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  });
});

test.describe("calendar on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the event preview is a bottom sheet", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Phone Event", start: "20260312T100000", end: "20260312T110000" })
    );
    await openCalendar(page, account);
    await page.getByText("Phone Event").click();
    const sheet = page.getByRole("dialog", { name: "Phone Event" });
    await expect(sheet).toBeVisible();
    await expect
      .poll(async () => {
        const box = (await sheet.boundingBox())!;
        return [box.x, box.width, Math.round(box.y + box.height)];
      })
      .toEqual([0, 390, 844]);
    await expect(sheet.getByRole("button", { name: "Edit" })).toBeVisible();
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toBeHidden();
  });

  test("quick create is a bottom sheet", async ({ page, account }) => {
    await openCalendar(page, account);
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await clickEmptySlot(page, "2:00 PM");
    const sheet = page.getByRole("dialog", { name: "New event" });
    await expect(sheet).toBeInViewport({ ratio: 1 });
    await sheet.getByLabel("Title").fill("On The Go");
    await sheet.getByLabel("Title").press("Enter");
    await expect(sheet).toBeHidden();
    await expect.poll(async () => (await eventsOnServer(account)).length).toBe(1);
    expect(eventWithSummary(await eventsOnServer(account), "On The Go")).toContain(
      "DTSTART;TZID=Europe/Berlin:20260311T140000"
    );
  });

  test("the sidebar opens from a button", async ({ page, account }) => {
    await seed(
      account,
      berlinEvent({ uid: "e1", summary: "Phone Event", start: "20260312T100000", end: "20260312T110000" })
    );
    await openCalendar(page, account);
    await expect(page.getByRole("checkbox", { name: CALENDAR })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: "Show calendars" }).click();
    const sheet = page.getByRole("dialog", { name: "Calendars" });
    await sheet.getByRole("checkbox", { name: CALENDAR }).uncheck();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Phone Event")).toBeHidden();

    await page.getByRole("button", { name: "Show calendars" }).click();
    await sheet.getByRole("button", { name: /April 1st, 2026/ }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("button", { name: "April 2026", exact: true })).toBeVisible();
  });
});
