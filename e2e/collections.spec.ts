import type { Locator, Page } from "@playwright/test";
import { expect, loginAndWait, test } from "./fixtures";
import {
  addItem,
  COL_TYPES,
  createCollection,
  listCollections,
  listItemContents,
  type TestAccount,
  vcard,
  vevent,
  vtodo,
} from "./server";

function clickable(scope: Page | Locator, name: string) {
  return scope.getByRole("button", { name, exact: true }).or(scope.getByRole("link", { name, exact: true }));
}

async function openSideMenuEntry(page: Page, name: string) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await clickable(page, name).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
}

async function openCollectionsList(page: Page) {
  await openSideMenuEntry(page, "Collections");
  await expect(page.getByText("Address Books", { exact: true })).toBeVisible();
}

async function openCollection(page: Page, name: string) {
  await openCollectionsList(page);
  await clickable(page, name).click();
  await expect(clickable(page, "Import")).toBeVisible();
}

function dialogWith(page: Page, text: string | RegExp) {
  return page.getByRole("dialog").filter({ hasText: text });
}

async function chooseCollectionType(page: Page, label: string) {
  await page.getByLabel("Collection type").click();
  await page.getByRole("option", { name: label, exact: true }).click();
}

async function serverCollection(account: TestAccount, name: string) {
  return (await listCollections(account)).find((c) => c.getMeta().name === name);
}

async function importFile(page: Page, file: { name: string; mimeType: string; content: string }) {
  const dialog = dialogWith(page, /import/i);
  await expect(dialog).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByText(/drag 'n' drop/i).click();
  await (await chooser).setFiles({ name: file.name, mimeType: file.mimeType, buffer: Buffer.from(file.content) });
  return dialog;
}

test("lists collections grouped by type", async ({ page, account }) => {
  await createCollection(account, COL_TYPES.contacts, "Work Contacts");
  await createCollection(account, COL_TYPES.calendar, "Work Calendar");
  await createCollection(account, COL_TYPES.tasks, "Work Tasks");
  await loginAndWait(page, account);
  await openCollectionsList(page);

  const groups: [string, string[]][] = [
    ["Address Books", ["My Contacts", "Work Contacts"]],
    ["Calendars", ["My Calendar", "Work Calendar"]],
    ["Tasks", ["My Tasks", "Work Tasks"]],
  ];
  for (const [, names] of groups) {
    for (const name of names) {
      await expect(clickable(page, name)).toBeVisible();
    }
  }

  const allLabels = groups.flatMap(([heading, names]) => [heading, ...names]);
  const texts = (await page.getByText(new RegExp(`^(${allLabels.join("|")})$`)).allInnerTexts()).map((t) => t.trim());
  const expected = groups.map(([heading, names]) => [heading, ...[...names].sort()]);
  const actual = groups.map(([heading, names]) => {
    const start = texts.indexOf(heading);
    return [heading, ...texts.slice(start + 1, start + 1 + names.length).sort()];
  });
  expect(actual).toEqual(expected);
});

const newCollectionCases = [
  { typeLabel: "Address Book", type: COL_TYPES.contacts, color: undefined },
  { typeLabel: "Calendar", type: COL_TYPES.calendar, color: "#4CAF50" },
  { typeLabel: "Task List", type: COL_TYPES.tasks, color: "#E91E63" },
];

for (const { typeLabel, type, color } of newCollectionCases) {
  test(`creates a new ${typeLabel} collection`, async ({ page, loggedIn }) => {
    const name = `New ${typeLabel}`;
    const description = `Description of ${typeLabel}`;
    await openCollectionsList(page);
    await clickable(page, "New").click();
    await expect(page.getByText("New Collection")).toBeVisible();

    await chooseCollectionType(page, typeLabel);
    await page.getByLabel("Name of this collection").fill(name);
    await page.getByLabel("Description (optional)").fill(description);
    if (color) {
      await page.getByLabel("Color").fill(color);
    } else {
      await expect(page.getByLabel("Color")).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText("Collection saved")).toBeVisible();
    await expect(clickable(page, name)).toBeVisible();

    await expect.poll(async () => (await serverCollection(loggedIn, name))?.getCollectionType()).toBe(type);
    const meta = (await serverCollection(loggedIn, name))!.getMeta();
    expect(meta.description).toBe(description);
    if (color) {
      expect(meta.color?.toLowerCase()).toBe(color.toLowerCase());
    }
  });
}

test("validates the new collection form", async ({ page, loggedIn }) => {
  await openCollectionsList(page);
  await clickable(page, "New").click();
  await chooseCollectionType(page, "Calendar");
  const nameField = page.getByLabel("Name of this collection");
  await page.getByRole("button", { name: "Save" }).click();
  // Either native constraint validation or an inline error may block the submit.
  await expect
    .poll(
      async () =>
        (await page.getByText(/required/i).count()) > 0 ||
        !(await nameField.evaluate((el: HTMLInputElement) => el.validity.valid))
    )
    .toBe(true);
  await expect(page.getByText("New Collection")).toBeVisible();

  await nameField.fill("Invalid Color");
  await page.getByLabel("Color").fill("not-a-color");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/must be of the form #RRGGBB/i)).toBeVisible();

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Address Books", { exact: true })).toBeVisible();
  expect((await listCollections(loggedIn)).map((c) => c.getMeta().name).sort()).toEqual([
    "My Calendar",
    "My Contacts",
    "My Tasks",
  ]);
});

test("edits a collection", async ({ page, loggedIn }) => {
  await openCollection(page, "My Calendar");
  await clickable(page, "Edit").click();

  await expect(page.getByLabel("Name of this collection")).toHaveValue("My Calendar");
  await page.getByLabel("Name of this collection").fill("Renamed Calendar");
  await page.getByLabel("Description (optional)").fill("Updated description");
  await page.getByLabel("Color").fill("#3F51B5");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("Collection saved")).toBeVisible();
  await expect(clickable(page, "Renamed Calendar")).toBeVisible();
  await expect(clickable(page, "My Calendar")).toHaveCount(0);

  await expect
    .poll(async () => (await serverCollection(loggedIn, "Renamed Calendar"))?.getMeta())
    .toMatchObject({
      description: "Updated description",
      color: "#3F51B5",
    });
  expect(await serverCollection(loggedIn, "My Calendar")).toBeUndefined();
});

test("deletes a collection after confirmation", async ({ page, loggedIn }) => {
  await openCollection(page, "My Tasks");
  await clickable(page, "Edit").click();

  await page.getByRole("button", { name: "Delete" }).click();
  const confirm = dialogWith(page, /are you sure/i);
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  expect(await serverCollection(loggedIn, "My Tasks")).toBeDefined();

  await page.getByRole("button", { name: "Delete" }).click();
  await confirm.getByRole("button", { name: "Delete" }).click();

  await expect(page.getByText("Collection deleted")).toBeVisible();
  await expect(page.getByText("Address Books", { exact: true })).toBeVisible();
  await expect(clickable(page, "My Tasks")).toHaveCount(0);
  await expect(clickable(page, "My Calendar")).toBeVisible();
  await expect.poll(async () => await serverCollection(loggedIn, "My Tasks")).toBeUndefined();
});

test("shows a collection's change entries and item revisions", async ({ page, account }) => {
  await addItem(account, "My Contacts", "alice-uid", vcard({ uid: "alice-uid", fn: "Alice Example" }));
  await addItem(account, "My Contacts", "bob-uid", vcard({ uid: "bob-uid", fn: "Bob Example" }));
  await loginAndWait(page, account);

  await openCollection(page, "My Calendar");
  await expect(page.getByText("No entries found")).toBeVisible();

  await openCollection(page, "My Contacts");
  await expect(page.getByText("Alice Example")).toBeVisible();
  await expect(page.getByText("Bob Example")).toBeVisible();

  await page.getByText("Alice Example").click();
  await expect(page.getByText("Bob Example")).toHaveCount(0);
  await page.getByText("Alice Example").click();
  const raw = dialogWith(page, "FN:Alice Example");
  await expect(raw).toBeVisible();
  await expect(raw).toContainText("UID:alice-uid");
});

test("imports a vCard file from the collection page", async ({ page, loggedIn }) => {
  await openCollection(page, "My Contacts");
  await clickable(page, "Import").click();
  const content = [
    vcard({ uid: "imp-1", fn: "Imported One", email: "one@example.com" }),
    vcard({ uid: "imp-2", fn: "Imported Two" }),
  ].join("\r\n");
  const dialog = await importFile(page, { name: "contacts.vcf", mimeType: "text/vcard", content });

  await expect(dialog.getByText(/Imported 2 items?\./)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("Imported One")).toBeVisible();
  await expect(page.getByText("Imported Two")).toBeVisible();
  const contents = await listItemContents(loggedIn, "My Contacts");
  expect(contents).toHaveLength(2);
  expect(contents.some((c) => c.includes("FN:Imported One") && c.includes("one@example.com"))).toBe(true);
  expect(contents.some((c) => c.includes("FN:Imported Two"))).toBe(true);

  await openSideMenuEntry(page, "Main");
  await page.getByRole("tab", { name: "Address Book" }).click();
  await expect(page.getByText("Imported One")).toBeVisible();
});

test("imports a file with a single vCard", async ({ page, loggedIn }) => {
  await openCollection(page, "My Contacts");
  await clickable(page, "Import").click();
  const content = vcard({ uid: "solo-1", fn: "Solo Contact" });
  const dialog = await importFile(page, { name: "solo.vcf", mimeType: "text/vcard", content });

  await expect(dialog.getByText(/Imported 1 items?\./)).toBeVisible();
  const contents = await listItemContents(loggedIn, "My Contacts");
  expect(contents).toHaveLength(1);
  expect(contents[0]).toContain("FN:Solo Contact");
});

test("imports an iCalendar file of events from the import page", async ({ page, loggedIn }) => {
  const start = new Date(Date.UTC(2026, 11, 28, 9));
  const end = new Date(Date.UTC(2026, 11, 28, 10));
  const event1 = vevent({ uid: "ev-1", summary: "Imported Meeting", start, end });
  const event2 = vevent({ uid: "ev-2", summary: "Imported Lunch", start, end });
  const content = event1.replace("END:VCALENDAR", event2.slice(event2.indexOf("BEGIN:VEVENT")));

  await openSideMenuEntry(page, "Import & Export");
  await clickable(page, "Import into My Calendar").click();
  const dialog = await importFile(page, { name: "events.ics", mimeType: "text/calendar", content });
  await expect(dialog.getByText(/Imported 2 items?\./)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  const contents = await listItemContents(loggedIn, "My Calendar");
  expect(contents).toHaveLength(2);
  expect(contents.some((c) => c.includes("SUMMARY:Imported Meeting"))).toBe(true);
  expect(contents.some((c) => c.includes("SUMMARY:Imported Lunch"))).toBe(true);

  await openCollection(page, "My Calendar");
  await expect(page.getByText("Imported Meeting")).toBeVisible();
  await expect(page.getByText("Imported Lunch")).toBeVisible();
});

test("imports an iCalendar file of tasks into a task list", async ({ page, loggedIn }) => {
  await openCollection(page, "My Tasks");
  await clickable(page, "Import").click();
  const content = vtodo({ uid: "todo-1", summary: "Imported Task", status: "NEEDS-ACTION" });
  const dialog = await importFile(page, { name: "tasks.ics", mimeType: "text/calendar", content });
  await expect(dialog.getByText(/Imported 1 items?\./)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  await expect(page.getByText("Imported Task")).toBeVisible();
  const contents = await listItemContents(loggedIn, "My Tasks");
  expect(contents).toHaveLength(1);
  expect(contents[0]).toContain("SUMMARY:Imported Task");
});
