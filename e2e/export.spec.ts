import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { expect, loginAndWait, test } from "./fixtures";
import {
  addItem,
  COL_TYPES,
  createCollection,
  DEFAULT_COLLECTIONS,
  listItemContents,
  type TestAccount,
  vcard,
  vtodo,
} from "./server";

function clickable(scope: Page | Locator, name: string) {
  return scope.getByRole("button", { name, exact: true }).or(scope.getByRole("link", { name, exact: true }));
}

async function openCollection(page: Page, name: string) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await clickable(page, "Collections").click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await clickable(page, name).click();
  await expect(clickable(page, "Export")).toBeVisible();
}

async function downloadBytes(page: Page, action: () => Promise<void>) {
  const pending = page.waitForEvent("download");
  await action();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

async function download(page: Page, action: () => Promise<void>) {
  const { name, bytes } = await downloadBytes(page, action);
  return { name, content: bytes.toString("utf8") };
}

async function openImportExport(page: Page) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await clickable(page, "Import & Export").click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Export all" })).toBeEnabled();
}

async function importInto(page: Page, file: { name: string; content: string }, imported: number) {
  const dialog = page.getByRole("dialog").filter({ hasText: /import/i });
  await expect(dialog).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByText(/drag 'n' drop/i).click();
  await (await chooser).setFiles({ name: file.name, mimeType: "text/plain", buffer: Buffer.from(file.content) });
  await expect(dialog.getByText(new RegExp(`Imported ${imported} items?\\.`))).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
}

function berlinEvent(uid: string, summary: string, extra: string[] = []) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//etesync-web e2e//EN",
    "BEGIN:VTIMEZONE",
    "TZID:Europe/Berlin",
    "BEGIN:STANDARD",
    "DTSTART:19701025T030000",
    "TZOFFSETFROM:+0200",
    "TZOFFSETTO:+0100",
    "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    "DTSTAMP:20260301T000000Z",
    `SUMMARY:${summary}`,
    "DTSTART;TZID=Europe/Berlin:20260311T090000",
    "DTEND;TZID=Europe/Berlin:20260311T100000",
    ...extra,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

async function seedCalendar(account: TestAccount) {
  await addItem(account, DEFAULT_COLLECTIONS.calendar, "ev-1", berlinEvent("ev-1", "Standup", ["X-CUSTOM-FIELD:kept"]));
  await addItem(account, DEFAULT_COLLECTIONS.calendar, "ev-2", berlinEvent("ev-2", "Retro"));
}

function count(content: string, line: string) {
  return content.split("\r\n").filter((x) => x === line).length;
}

// https://github.com/etesync/etesync-web/issues/220
test.describe("export", () => {
  test("exports a calendar from its collection page as one iCalendar file", async ({ page, account }) => {
    await seedCalendar(account);
    await loginAndWait(page, account);
    await openCollection(page, DEFAULT_COLLECTIONS.calendar);

    const file = await download(page, () => clickable(page, "Export").click());
    expect(file.name).toBe(`${DEFAULT_COLLECTIONS.calendar}.ics`);
    expect(file.content.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(file.content.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(file.content).not.toMatch(/[^\r]\n/);
    expect(count(file.content, "BEGIN:VCALENDAR")).toBe(1);
    expect(count(file.content, "BEGIN:VEVENT")).toBe(2);
    expect(count(file.content, "BEGIN:VTIMEZONE")).toBe(1);
    expect(file.content).toContain("SUMMARY:Standup\r\n");
    expect(file.content).toContain("SUMMARY:Retro\r\n");
    expect(file.content).toContain("X-CUSTOM-FIELD:kept\r\n");
  });

  test("exports and imports calendars from the calendar sidebar", async ({ page, account }) => {
    await seedCalendar(account);
    await createCollection(account, COL_TYPES.calendar, "Copy");
    await loginAndWait(page, account);
    await page.getByRole("tab", { name: "Calendar" }).click();

    const options = page.getByRole("button", { name: "Import or export calendars" });
    await options.click();
    await expect(page.getByRole("menuitem", { name: /Export My Calendar/ })).toContainText("2");
    await expect(page.getByRole("menuitem", { name: /Export Copy/ })).toBeDisabled();
    const file = await download(page, () => page.getByRole("menuitem", { name: /Export My Calendar/ }).click());
    expect(file.name).toBe("My Calendar.ics");

    await options.click();
    await page.getByRole("menuitem", { name: "Import into Copy" }).click();
    await importInto(page, file, 2);

    const copied = await listItemContents(account, "Copy");
    expect(copied).toHaveLength(2);
    expect(copied.some((c) => c.includes("SUMMARY:Standup") && c.includes("X-CUSTOM-FIELD:kept"))).toBe(true);
    expect(copied.every((c) => c.includes("TZID=Europe/Berlin"))).toBe(true);
  });

  test("exports and imports task lists from the tasks toolbar", async ({ page, account }) => {
    await addItem(account, DEFAULT_COLLECTIONS.tasks, "t-1", vtodo({ uid: "t-1", summary: "Buy milk" }));
    await addItem(
      account,
      DEFAULT_COLLECTIONS.tasks,
      "t-2",
      vtodo({ uid: "t-2", summary: "File taxes", status: "COMPLETED" })
    );
    await createCollection(account, COL_TYPES.tasks, "Archive");
    await loginAndWait(page, account);
    await page.getByRole("tab", { name: "Tasks" }).click();

    const options = page.getByRole("button", { name: "Import or export lists" });
    await options.click();
    const file = await download(page, () => page.getByRole("menuitem", { name: /Export My Tasks/ }).click());
    expect(file.name).toBe("My Tasks.ics");
    expect(count(file.content, "BEGIN:VCALENDAR")).toBe(1);
    expect(count(file.content, "BEGIN:VTODO")).toBe(2);
    expect(file.content).toContain("STATUS:COMPLETED\r\n");

    await options.click();
    await page.getByRole("menuitem", { name: "Import into Archive" }).click();
    await importInto(page, file, 2);

    const copied = await listItemContents(account, "Archive");
    expect(copied).toHaveLength(2);
    expect(copied.some((c) => c.includes("SUMMARY:File taxes") && c.includes("STATUS:COMPLETED"))).toBe(true);
  });

  test("imports contacts from the address book menu", async ({ page, account }) => {
    await loginAndWait(page, account);
    await page.getByRole("tab", { name: "Address Book" }).click();
    await page.getByRole("button", { name: "Address book options" }).click();
    await page.getByRole("menuitem", { name: `Import into ${DEFAULT_COLLECTIONS.contacts}` }).click();
    const content = [vcard({ uid: "c-1", fn: "Ada Lovelace" }), vcard({ uid: "c-2", fn: "Alan Turing" })].join("\r\n");
    await importInto(page, { name: "people.vcf", content }, 2);

    await expect(page.getByText("Ada Lovelace")).toBeVisible();
    await expect(page.getByText("Alan Turing")).toBeVisible();
  });

  test("exports an address book from its collection page", async ({ page, account }) => {
    await addItem(account, DEFAULT_COLLECTIONS.contacts, "c-1", vcard({ uid: "c-1", fn: "Ada Lovelace" }));
    await addItem(account, DEFAULT_COLLECTIONS.contacts, "c-2", vcard({ uid: "c-2", fn: "Alan Turing" }));
    await loginAndWait(page, account);
    await openCollection(page, DEFAULT_COLLECTIONS.contacts);

    const file = await download(page, () => clickable(page, "Export").click());
    expect(file.name).toBe(`${DEFAULT_COLLECTIONS.contacts}.vcf`);
    expect(count(file.content, "BEGIN:VCARD")).toBe(2);
    expect(file.content).toContain("FN:Ada Lovelace\r\n");
    expect(file.content).toContain("FN:Alan Turing\r\n");
    expect(file.content.endsWith("END:VCARD\r\n")).toBe(true);
  });

  test("exports and imports each collection from the Import & Export page", async ({ page, account }) => {
    await seedCalendar(account);
    await createCollection(account, COL_TYPES.calendar, "Copy");
    await loginAndWait(page, account);
    await openImportExport(page);

    await expect(page.getByRole("button", { name: "Export Copy" })).toBeDisabled();
    const file = await download(page, () => page.getByRole("button", { name: "Export My Calendar" }).click());
    expect(file.name).toBe("My Calendar.ics");
    expect(count(file.content, "BEGIN:VEVENT")).toBe(2);

    await page.getByRole("button", { name: "Import into Copy" }).click();
    await importInto(page, file, 2);
    expect(await listItemContents(account, "Copy")).toHaveLength(2);
    await expect(page.getByRole("button", { name: "Export Copy" })).toBeEnabled();
  });

  test("exports everything as one zip with a folder per collection type", async ({ page, account }) => {
    await seedCalendar(account);
    await addItem(account, DEFAULT_COLLECTIONS.tasks, "t-1", vtodo({ uid: "t-1", summary: "Buy milk" }));
    await addItem(account, DEFAULT_COLLECTIONS.contacts, "c-1", vcard({ uid: "c-1", fn: "Ada Lovelace" }));
    await createCollection(account, COL_TYPES.tasks, "My Tasks");
    await loginAndWait(page, account);
    await openImportExport(page);

    const file = await downloadBytes(page, () => page.getByRole("button", { name: "Export all" }).click());
    expect(file.name).toMatch(/^EteSync export \d{4}-\d{2}-\d{2}\.zip$/);
    const files = unzipSync(new Uint8Array(file.bytes));
    expect(Object.keys(files).sort()).toEqual([
      `Address Books/${DEFAULT_COLLECTIONS.contacts}.vcf`,
      `Calendars/${DEFAULT_COLLECTIONS.calendar}.ics`,
      `Tasks/${DEFAULT_COLLECTIONS.tasks} (2).ics`,
      `Tasks/${DEFAULT_COLLECTIONS.tasks}.ics`,
    ]);
    expect(strFromU8(files[`Address Books/${DEFAULT_COLLECTIONS.contacts}.vcf`])).toContain("FN:Ada Lovelace\r\n");
    expect(count(strFromU8(files[`Calendars/${DEFAULT_COLLECTIONS.calendar}.ics`]), "BEGIN:VEVENT")).toBe(2);
    const taskFiles = [`Tasks/${DEFAULT_COLLECTIONS.tasks}.ics`, `Tasks/${DEFAULT_COLLECTIONS.tasks} (2).ics`].map(
      (name) => strFromU8(files[name])
    );
    expect(taskFiles.filter((content) => content.includes("SUMMARY:Buy milk"))).toHaveLength(1);
    expect(taskFiles.every((content) => content.startsWith("BEGIN:VCALENDAR\r\n"))).toBe(true);
  });
});
