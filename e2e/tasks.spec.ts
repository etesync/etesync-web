import type { Page } from "@playwright/test";
import { test, expect, loginAndWait } from "./fixtures";
import { addItem, COL_TYPES, createCollection, listItemContents, type TestAccount, vtodo } from "./server";

const TASKS = "My Tasks";

function icalStamp(d: Date) {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

function rawTodo(uid: string, summary: string, extra: string[]) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//etesync-web e2e//EN",
    "BEGIN:VTODO",
    `UID:${uid}`,
    `DTSTAMP:${icalStamp(new Date())}`,
    `SUMMARY:${summary}`,
    ...extra,
    "END:VTODO",
    "END:VCALENDAR",
  ].join("\r\n");
}

function daysFromNow(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function openTasks(page: Page) {
  await page.getByRole("tab", { name: "Tasks" }).click();
  await expect(page.getByLabel("Add a new task")).toBeVisible();
}

async function seedAndOpen(page: Page, account: TestAccount, items: [string, string][]) {
  for (const [uid, content] of items) {
    await addItem(account, TASKS, uid, content);
  }
  await loginAndWait(page, account);
  await openTasks(page);
}

function serverTasks(account: TestAccount, collection = TASKS) {
  return listItemContents(account, collection);
}

async function serverTask(account: TestAccount, summary: string, collection = TASKS) {
  const items = await serverTasks(account, collection);
  return items.find((x) => x.includes(`SUMMARY:${summary}\r\n`));
}

function unfold(ical: string) {
  return ical.replace(/\r\n[ \t]/g, "");
}

/** The task row in the list, located by its title. */
function taskInList(page: Page, title: string) {
  return page.getByText(title, { exact: true });
}

function openTask(page: Page, title: string) {
  return page.getByRole("button", { name: `Open ${title}`, exact: true }).click();
}

function taskCheckbox(page: Page, title: string) {
  return page.getByRole("checkbox", { name: `Completed: ${title}` });
}

function filters(page: Page) {
  return page.getByRole("list", { name: "Task filters" });
}

async function expectOrder(page: Page, titles: string[]) {
  await expect
    .poll(async () => {
      const ys: number[] = [];
      for (const title of titles) {
        const box = await taskInList(page, title).boundingBox();
        ys.push(box ? box.y : Number.NaN);
      }
      return ys.every((y, i) => i === 0 || y > ys[i - 1]);
    })
    .toBe(true);
}

async function setOption(page: Page, label: string, enabled: boolean) {
  await page.getByRole("button", { name: "Options" }).click();
  const toggle = page.getByLabel(label);
  if ((await toggle.isChecked()) !== enabled) {
    await toggle.click();
  }
  await expect(toggle).toBeChecked({ checked: enabled });
  await page.keyboard.press("Escape");
}

/** Waits until redux-persist has written the settings, so that a reload doesn't lose a change. */
async function settingsPersisted(page: Page, fragment: string) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const req = indexedDB.open("localforage");
            req.onsuccess = () => {
              const get = req.result.transaction("keyvaluepairs").objectStore("keyvaluepairs").get("persist:settings");
              get.onsuccess = () => resolve(String(get.result ?? ""));
              get.onerror = () => resolve("");
            };
            req.onerror = () => resolve("");
          })
      )
    )
    .toContain(fragment);
}

async function sortBy(page: Page, name: string) {
  await page.getByRole("button", { name: "Sort" }).click();
  await page.getByRole("menuitem", { name }).click();
}

async function selectOption(page: Page, label: string, option: string) {
  await page.getByLabel(label).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(page.getByLabel(label).first()).toContainText(option);
}

/** "Today" for tests that pick dates: the popup picker opens on the current month. */
const PICKER_TODAY = new Date("2030-01-10T10:00:00+01:00");

async function loginWithPickerToday(page: Page, account: TestAccount) {
  await page.clock.setFixedTime(PICKER_TODAY);
  await loginAndWait(page, account);
  await openTasks(page);
}

/** Picks a day of the PICKER_TODAY month (and optionally a 24h time) using the date picker popover. */
async function pickDate(page: Page, label: string, day: number, time?: { hour: number; minute: number }) {
  await page.getByRole("button", { name: `change date (${label})` }).click();
  const picker = page.getByRole("dialog", { name: `Pick ${label}` });
  await picker.getByRole("button", { name: new RegExp(`January ${day}(st|nd|rd|th), 2030`) }).click();
  if (time) {
    const value = `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`;
    await picker.getByLabel("Time").fill(value);
  }
  await picker.getByRole("button", { name: "Done" }).click();
  await expect(picker).toBeHidden();
}

/** Types a date into a date picker input. */
async function typeDate(page: Page, label: string, text: string) {
  const input = page.getByRole("textbox", { name: label, exact: true });
  await input.fill(text);
  await expect(input).toHaveValue(text);
}

async function addTag(page: Page, tag: string) {
  const input = page.getByLabel("Tags");
  await input.fill(tag);
  await input.press("Enter");
  await expect(page.getByRole("button", { name: tag, exact: true })).toBeVisible();
}

async function removeTag(page: Page, tag: string) {
  const chip = page.getByRole("button", { name: tag, exact: true });
  await chip.focus();
  await chip.press("Backspace");
  await expect(chip).toHaveCount(0);
}

async function openNewTaskForm(page: Page) {
  await page.getByRole("button", { name: "New task" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeVisible();
}

function panel(page: Page) {
  return page.getByRole("region", { name: "Task details" });
}

function titleField(page: Page) {
  return page.getByRole("textbox", { name: "Title" });
}

async function openEditForm(page: Page, title: string) {
  await openTask(page, title);
  await expect(titleField(page)).toHaveValue(title);
}

async function discardChanges(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toBeHidden();
}

test("shows seeded tasks with their due dates and tags, hiding completed ones", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["t1", vtodo({ uid: "t1", summary: "Buy milk", categories: ["home"] })],
    ["t2", rawTodo("t2", "Pay rent", ["DUE;VALUE=DATE:20300115"])],
    ["t3", vtodo({ uid: "t3", summary: "Old chore", status: "COMPLETED" })],
  ]);

  await expect(taskInList(page, "Buy milk")).toBeVisible();
  await expect(taskInList(page, "Pay rent")).toBeVisible();
  await expect(page.getByText("Due Jan 15, 2030", { exact: true })).toBeVisible();
  await expect(page.getByText("home", { exact: true }).first()).toBeVisible();
  await expect(taskCheckbox(page, "Buy milk")).not.toBeChecked();
  await expect(taskInList(page, "Old chore")).toHaveCount(0);
});

test("quick add creates a task", async ({ page, loggedIn }) => {
  await openTasks(page);
  const input = page.getByLabel("Add a new task");
  await input.fill("Water the plants");
  await input.press("Enter");

  await expect(taskInList(page, "Water the plants")).toBeVisible();
  await expect(input).toHaveValue("");
  await expect.poll(() => serverTask(loggedIn, "Water the plants")).toContain("STATUS:NEEDS-ACTION");
});

test("creates a task with full details in a chosen list", async ({ page, account }) => {
  await createCollection(account, COL_TYPES.tasks, "Work Tasks");
  await loginWithPickerToday(page, account);
  await openNewTaskForm(page);

  await page.getByRole("textbox", { name: "Title" }).fill("Write report");
  await selectOption(page, "Saving to", "Work Tasks");
  await selectOption(page, "Status", "In progress");
  await page.getByRole("radio", { name: "High" }).check();
  await pickDate(page, "Due", 15);
  await page.getByRole("textbox", { name: "Location" }).fill("Office");
  await page.getByRole("textbox", { name: "Description" }).fill("Quarterly numbers");
  await addTag(page, "work");
  await addTag(page, "urgent");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(taskInList(page, "Write report")).toBeVisible();
  await expect(page.getByText("Due Tuesday", { exact: true })).toHaveAttribute("title", /January 15, 2030/);

  await expect.poll(() => serverTask(account, "Write report", "Work Tasks")).toBeTruthy();
  const ical = unfold((await serverTask(account, "Write report", "Work Tasks"))!);
  expect(ical).toContain("STATUS:IN-PROCESS");
  expect(ical).toContain("PRIORITY:1\r\n");
  expect(ical).toContain("DUE;VALUE=DATE:20300115");
  expect(ical).toContain("LOCATION:Office");
  expect(ical).toContain("DESCRIPTION:Quarterly numbers");
  expect(ical).toContain("CATEGORIES:work,urgent");
  expect(await serverTasks(account)).toHaveLength(0);

  await expect(panel(page)).toHaveCount(0);
  await openTask(page, "Write report");
  await expect(titleField(page)).toHaveValue("Write report");
  await expect(page.getByRole("textbox", { name: "Due", exact: true })).toHaveValue("01/15/2030");
  await expect(page.getByRole("textbox", { name: "Location" })).toHaveValue("Office");
  await expect(page.getByRole("textbox", { name: "Description" })).toHaveValue("Quarterly numbers");
  await expect(page.getByRole("radio", { name: "High" })).toBeChecked();
});

test("creates a task with a due time in the local timezone", async ({ page, account }) => {
  await loginWithPickerToday(page, account);
  await openNewTaskForm(page);
  await page.getByRole("textbox", { name: "Title" }).fill("Dentist");
  await page.getByLabel("Include time").click();
  await pickDate(page, "Due", 15, { hour: 14, minute: 30 });
  await page.getByRole("button", { name: "Save" }).click();

  await expect(taskInList(page, "Dentist")).toBeVisible();
  await expect(page.getByText("Due Tuesday 2:30 PM", { exact: true })).toHaveAttribute(
    "title",
    /January 15, 2030 2:30 PM/
  );
  await expect.poll(() => serverTask(account, "Dentist")).toMatch(/DUE;TZID=Europe\/Berlin:20300115T143000\r\n/);
});

test("saves a timed due date with its timezone", async ({ page, account }) => {
  await loginWithPickerToday(page, account);
  await openNewTaskForm(page);
  await page.getByRole("textbox", { name: "Title" }).fill("Dentist");
  await page.getByLabel("Include time").click();
  await pickDate(page, "Due", 15, { hour: 14, minute: 30 });
  await page.getByRole("button", { name: "Save" }).click();

  await expect.poll(() => serverTask(account, "Dentist")).toContain("DUE;TZID=Europe/Berlin:20300115T143000");
});

test("creates a task by typing a due date", async ({ page, loggedIn }) => {
  await openTasks(page);
  await openNewTaskForm(page);
  await page.getByRole("textbox", { name: "Title" }).fill("Dentist");
  await typeDate(page, "Due", "03/04/2030");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(taskInList(page, "Dentist")).toBeVisible();
  await expect(page.getByText("Due Mar 4, 2030", { exact: true })).toBeVisible();
  await expect.poll(() => serverTask(loggedIn, "Dentist")).toContain("DUE;VALUE=DATE:20300304");
});

test("edits an existing task", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    [
      "t1",
      vtodo({ uid: "t1", summary: "Call mom", priority: 9, categories: ["home", "family"], description: "Sunday" }),
    ],
  ]);
  await openEditForm(page, "Call mom");

  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Low" })).toBeChecked();
  await expect(page.getByRole("textbox", { name: "Description" })).toHaveValue("Sunday");
  await expect(page.getByLabel("Saving to")).toHaveAttribute("aria-disabled", "true");

  await page.getByRole("textbox", { name: "Title" }).fill("Call mom and dad");
  await page.getByRole("radio", { name: "Medium" }).check();
  await removeTag(page, "family");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(taskInList(page, "Call mom and dad")).toBeVisible();
  await expect(taskInList(page, "Call mom")).toHaveCount(0);
  await expect.poll(() => serverTask(account, "Call mom and dad")).toBeTruthy();
  const items = await serverTasks(account);
  expect(items).toHaveLength(1);
  const ical = unfold(items[0]);
  expect(ical).toContain("UID:t1");
  expect(ical).toContain("PRIORITY:5\r\n");
  expect(ical).toContain("CATEGORIES:home\r\n");
  expect(ical).toContain("DESCRIPTION:Sunday");
});

test("cancel discards a new task and edits", async ({ page, account }) => {
  await seedAndOpen(page, account, [["t1", vtodo({ uid: "t1", summary: "Keep me" })]]);

  await openNewTaskForm(page);
  await page.getByRole("textbox", { name: "Title" }).fill("Never saved");
  await page.getByRole("button", { name: "Cancel" }).click();
  await discardChanges(page);
  await expect(panel(page)).toHaveCount(0);
  await expect(taskInList(page, "Keep me")).toBeVisible();
  await expect(taskInList(page, "Never saved")).toHaveCount(0);

  await openEditForm(page, "Keep me");
  await page.getByRole("textbox", { name: "Title" }).fill("Changed");
  await page.getByRole("button", { name: "Cancel" }).click();
  await discardChanges(page);
  await expect(panel(page)).toHaveCount(0);
  await expect(taskInList(page, "Keep me")).toBeVisible();

  const items = await serverTasks(account);
  expect(items).toHaveLength(1);
  expect(items[0]).toContain("SUMMARY:Keep me");
});

test("rejects invalid dates and recurring tasks without dates", async ({ page, account }) => {
  await loginWithPickerToday(page, account);
  await openNewTaskForm(page);
  await page.getByRole("textbox", { name: "Title" }).fill("Invalid task");

  await page.getByLabel("Recurring").click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/recurring task must have either Hide Until or Due Date/i)).toBeVisible();
  await page.getByLabel("Recurring").click();

  await pickDate(page, "Hide until", 20);
  await pickDate(page, "Due", 12);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/End time must be later than start time/i)).toBeVisible();

  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Invalid task");
  expect(await serverTasks(account)).toHaveLength(0);
});

test("completes and uncompletes a task from the list", async ({ page, account }) => {
  await seedAndOpen(page, account, [["t1", vtodo({ uid: "t1", summary: "Take out trash" })]]);

  await taskCheckbox(page, "Take out trash").click();
  await expect(taskInList(page, "Take out trash")).toHaveCount(0);
  await expect.poll(() => serverTask(account, "Take out trash")).toContain("STATUS:COMPLETED");

  await setOption(page, "Show completed", true);
  await expect(taskCheckbox(page, "Take out trash")).toBeChecked();

  await taskCheckbox(page, "Take out trash").click();
  await expect(taskCheckbox(page, "Take out trash")).not.toBeChecked();
  await expect.poll(() => serverTask(account, "Take out trash")).toContain("STATUS:NEEDS-ACTION");

  await setOption(page, "Show completed", false);
  await expect(taskInList(page, "Take out trash")).toBeVisible();
});

const recurringTodo = rawTodo("r1", "Weekly review", [
  "DUE;VALUE=DATE:20200106",
  "RRULE:FREQ=WEEKLY",
  "CATEGORIES:home,admin",
]);

async function expectNextOccurrence(account: TestAccount) {
  await expect
    .poll(async () => {
      const items = (await serverTasks(account)).filter((x) => x.includes("SUMMARY:Weekly review"));
      return items.map((x) => x.match(/STATUS:([A-Z-]+)/)?.[1]).sort();
    })
    .toEqual(["COMPLETED", "NEEDS-ACTION"]);
  const next = (await serverTasks(account)).find((x) => x.includes("STATUS:NEEDS-ACTION"))!;
  const due = next.match(/DUE;VALUE=DATE:(\d{8})/)![1];
  expect(Number(due)).toBeGreaterThan(Number(icalStamp(new Date()).slice(0, 8)) - 1);
  expect(next).toContain("RRULE:FREQ=WEEKLY");
  expect(next).toContain("CATEGORIES:home,admin");
  expect(next).not.toContain("UID:r1\r\n");
}

test("completing a recurring task via edit creates the next occurrence", async ({ page, account }) => {
  await seedAndOpen(page, account, [["r1", recurringTodo]]);
  await expect(page.getByText(/repeats weekly/)).toBeVisible();

  await openEditForm(page, "Weekly review");
  await expect(page.getByText(/This is a recurring task/)).toBeVisible();
  await selectOption(page, "Status", "Completed");
  await page.getByRole("button", { name: "Save" }).click();

  await expectNextOccurrence(account);
  await openTasks(page);
  await expect(taskInList(page, "Weekly review")).toHaveCount(1);
  await expect(taskCheckbox(page, "Weekly review")).not.toBeChecked();
});

test("completing a recurring task from the list creates the next occurrence", async ({ page, account }) => {
  await seedAndOpen(page, account, [["r1", recurringTodo]]);

  await taskCheckbox(page, "Weekly review").click();
  await expect(page.getByText(/Weekly review rescheduled for/)).toBeVisible();

  await expectNextOccurrence(account);
  await expect(taskCheckbox(page, "Weekly review")).not.toBeChecked();
});

test("deletes a task after confirmation", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["t1", vtodo({ uid: "t1", summary: "Delete me" })],
    ["t2", vtodo({ uid: "t2", summary: "Stay" })],
  ]);

  await openEditForm(page, "Delete me");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Are you sure");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Delete me");

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();

  await expect(page.getByLabel("Add a new task")).toBeVisible();
  await expect(taskInList(page, "Stay")).toBeVisible();
  await expect(taskInList(page, "Delete me")).toHaveCount(0);
  await expect.poll(async () => (await serverTasks(account)).length).toBe(1);
  expect((await serverTasks(account))[0]).toContain("SUMMARY:Stay");
});

test("shows subtasks nested under their parent", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["p1", vtodo({ uid: "p1", summary: "Plan trip" })],
    ["c1", vtodo({ uid: "c1", summary: "Book flights", relatedTo: "p1" })],
    ["c2", vtodo({ uid: "c2", summary: "Pick seats", relatedTo: "c1" })],
    ["o1", vtodo({ uid: "o1", summary: "Unrelated" })],
  ]);

  for (const title of ["Plan trip", "Book flights", "Pick seats", "Unrelated"]) {
    await expect(taskInList(page, title)).toBeVisible();
  }
  const childList = page
    .getByRole("list")
    .filter({ has: taskInList(page, "Book flights") })
    .filter({ hasNot: taskInList(page, "Plan trip") });
  await expect(childList).toHaveCount(1);
  await expect(childList).toContainText("Pick seats");
  await expect(childList).not.toContainText("Unrelated");

  const grandchildList = page
    .getByRole("list")
    .filter({ has: taskInList(page, "Pick seats") })
    .filter({ hasNot: taskInList(page, "Book flights") });
  await expect(grandchildList).toHaveCount(1);
  await expectOrder(page, ["Plan trip", "Book flights", "Pick seats"]);

  await openTask(page, "Book flights");
  await expect(titleField(page)).toHaveValue("Book flights");
});

function relatedTo(ical: string | undefined) {
  return ical && unfold(ical).match(/^RELATED-TO[^:]*:(.*)$/m)?.[1];
}

/** The list of subtasks nested directly under the parent's row. */
function nestedUnder(page: Page, parent: string) {
  return page
    .getByRole("listitem")
    .filter({ has: taskInList(page, parent) })
    .last()
    .getByRole("list")
    .first();
}

async function openParentPicker(page: Page) {
  await page.getByRole("combobox", { name: "Parent task" }).click();
  return page.getByRole("dialog").filter({ has: page.getByPlaceholder("Search tasks") });
}

test("creates a subtask from the task view", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["p1", vtodo({ uid: "p1", summary: "Plan trip" })],
    ["o1", vtodo({ uid: "o1", summary: "Unrelated" })],
  ]);

  await openTask(page, "Plan trip");
  await page.getByRole("button", { name: "Add subtask", exact: true }).click();
  await expect(panel(page)).toContainText("New subtask of Plan trip");
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("Plan trip");
  await page.getByRole("textbox", { name: "Title" }).fill("Book flights");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(titleField(page)).toHaveValue("Plan trip");
  const subtasks = page.getByRole("region", { name: "Subtasks" });
  await expect(subtasks.getByRole("button", { name: "Book flights" })).toBeVisible();
  await expect.poll(async () => relatedTo(await serverTask(account, "Book flights"))).toBe("p1");

  await subtasks.getByRole("button", { name: "Book flights" }).click();
  await expect(titleField(page)).toHaveValue("Book flights");
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("Plan trip");

  await openTasks(page);
  await expect(nestedUnder(page, "Plan trip")).toContainText("Book flights");
  await expect(nestedUnder(page, "Plan trip")).not.toContainText("Unrelated");
});

test("adds a subtask from the task list", async ({ page, account }) => {
  await createCollection(account, COL_TYPES.tasks, "Work Tasks");
  await addItem(account, "Work Tasks", "w1", vtodo({ uid: "w1", summary: "Write report" }));
  await seedAndOpen(page, account, [["p1", vtodo({ uid: "p1", summary: "Plan trip" })]]);

  await page.getByRole("button", { name: "Add subtask to Write report" }).click();
  await expect(page.getByLabel("Saving to")).toContainText("Work Tasks");
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("Write report");
  await page.getByRole("textbox", { name: "Title" }).fill("Gather numbers");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(nestedUnder(page, "Write report")).toContainText("Gather numbers");
  await expect.poll(async () => relatedTo(await serverTask(account, "Gather numbers", "Work Tasks"))).toBe("w1");
  expect(await serverTasks(account)).toHaveLength(1);
});

test("sets and clears a task's parent in the edit form", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["p1", vtodo({ uid: "p1", summary: "Plan trip" })],
    ["c1", vtodo({ uid: "c1", summary: "Book flights" })],
  ]);

  await openEditForm(page, "Book flights");
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("No parent task");
  const picker = await openParentPicker(page);
  await picker.getByPlaceholder("Search tasks").fill("plan");
  await picker.getByRole("option", { name: "Plan trip" }).click();
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("Plan trip");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  await expect.poll(async () => relatedTo(await serverTask(account, "Book flights"))).toBe("p1");

  await openTasks(page);
  await expect(nestedUnder(page, "Plan trip")).toContainText("Book flights");

  await openEditForm(page, "Book flights");
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("Plan trip");
  await page.getByRole("button", { name: "Remove parent task" }).click();
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("No parent task");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  await expect.poll(async () => (await serverTask(account, "Book flights"))?.includes("RELATED-TO")).toBe(false);
  await openTasks(page);
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: taskInList(page, "Plan trip") })
      .getByRole("list")
  ).toHaveCount(0);
});

test("does not offer a task's descendants or other lists' tasks as its parent", async ({ page, account }) => {
  await createCollection(account, COL_TYPES.tasks, "Work Tasks");
  await addItem(account, "Work Tasks", "w1", vtodo({ uid: "w1", summary: "Write report" }));
  await seedAndOpen(page, account, [
    ["p1", vtodo({ uid: "p1", summary: "Plan trip" })],
    ["c1", vtodo({ uid: "c1", summary: "Book flights", relatedTo: "p1" })],
    ["c2", vtodo({ uid: "c2", summary: "Pick seats", relatedTo: "c1" })],
    ["o1", vtodo({ uid: "o1", summary: "Unrelated" })],
  ]);

  await openEditForm(page, "Plan trip");
  const picker = await openParentPicker(page);
  await expect(picker.getByRole("option", { name: "Unrelated" })).toBeVisible();
  for (const title of ["Plan trip", "Book flights", "Pick seats", "Write report"]) {
    await expect(picker.getByRole("option", { name: title })).toHaveCount(0);
  }
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Cancel" }).click();

  await openTasks(page);
  await openEditForm(page, "Pick seats");
  const childPicker = await openParentPicker(page);
  await expect(childPicker.getByRole("option", { name: "Plan trip" })).toBeVisible();
  await expect(childPicker.getByRole("option", { name: "Book flights" })).toBeVisible();
  await expect(childPicker.getByRole("option", { name: "Pick seats" })).toHaveCount(0);
});

test("clears the parent when switching a new task to another list", async ({ page, account }) => {
  await createCollection(account, COL_TYPES.tasks, "Work Tasks");
  await seedAndOpen(page, account, [["p1", vtodo({ uid: "p1", summary: "Plan trip" })]]);

  await openTask(page, "Plan trip");
  await page.getByRole("button", { name: "Add subtask", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("Plan trip");
  await page.getByRole("textbox", { name: "Title" }).fill("Elsewhere");
  await selectOption(page, "Saving to", "Work Tasks");
  await expect(page.getByRole("combobox", { name: "Parent task" })).toHaveText("No parent task");
  await page.getByRole("button", { name: "Save" }).click();

  await expect.poll(() => serverTask(account, "Elsewhere", "Work Tasks")).toBeTruthy();
  expect(await serverTask(account, "Elsewhere", "Work Tasks")).not.toContain("RELATED-TO");
});

test("filters by tag and due date from the sidebar", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["t1", vtodo({ uid: "t1", summary: "Fix bug", categories: ["work"] })],
    ["t2", vtodo({ uid: "t2", summary: "Code review", categories: ["work", "urgent"], due: daysFromNow(10) })],
    ["t3", vtodo({ uid: "t3", summary: "Groceries", categories: ["home"], due: new Date(Date.now() - 3600_000) })],
  ]);

  const sidebar = filters(page);
  await expect(sidebar.getByRole("button", { name: /^All/ })).toContainText("3");
  await expect(sidebar.getByRole("button", { name: /^work/ })).toContainText("2");
  await expect(sidebar.getByRole("button", { name: /^Today/ })).toContainText("1");

  await sidebar.getByText("work", { exact: true }).click();
  await expect(taskInList(page, "Fix bug")).toBeVisible();
  await expect(taskInList(page, "Code review")).toBeVisible();
  await expect(taskInList(page, "Groceries")).toHaveCount(0);

  await sidebar.getByText("urgent", { exact: true }).click();
  await expect(taskInList(page, "Code review")).toBeVisible();
  await expect(taskInList(page, "Fix bug")).toHaveCount(0);

  await sidebar.getByText("Today", { exact: true }).click();
  await expect(taskInList(page, "Groceries")).toBeVisible();
  await expect(taskInList(page, "Code review")).toHaveCount(0);

  await sidebar.getByText("All", { exact: true }).click();
  for (const title of ["Fix bug", "Code review", "Groceries"]) {
    await expect(taskInList(page, title)).toBeVisible();
  }
});

test("shows tasks before their start date unless hidden tasks are turned off, remembering the choice", async ({
  page,
  account,
}) => {
  await seedAndOpen(page, account, [
    ["t1", rawTodo("t1", "Future task", [`DTSTART:${icalStamp(daysFromNow(30))}`])],
    ["t2", rawTodo("t2", "Started task", [`DTSTART:${icalStamp(daysFromNow(-1))}`])],
  ]);

  await expect(taskInList(page, "Started task")).toBeVisible();
  await expect(taskInList(page, "Future task")).toBeVisible();

  await setOption(page, "Show hidden", false);
  await expect(taskInList(page, "Future task")).toHaveCount(0);
  await settingsPersisted(page, '\\"showHidden\\":false');

  await page.reload();
  await expect(taskInList(page, "Started task")).toBeVisible({ timeout: 30_000 });
  await expect(taskInList(page, "Future task")).toHaveCount(0);

  await setOption(page, "Show hidden", true);
  await expect(taskInList(page, "Future task")).toBeVisible();
});

test("sorts tasks by the chosen order", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["a", vtodo({ uid: "a", summary: "Alpha", priority: 9, due: daysFromNow(2) })],
    ["b", vtodo({ uid: "b", summary: "Bravo", priority: 1, due: daysFromNow(3) })],
    ["c", vtodo({ uid: "c", summary: "Charlie", priority: 5, due: daysFromNow(1) })],
  ]);

  await sortBy(page, "Title");
  await expectOrder(page, ["Alpha", "Bravo", "Charlie"]);

  await sortBy(page, "Priority");
  await expectOrder(page, ["Bravo", "Charlie", "Alpha"]);

  await sortBy(page, "Due Date");
  await expectOrder(page, ["Charlie", "Alpha", "Bravo"]);

  await sortBy(page, "Smart");
  await expectOrder(page, ["Bravo", "Charlie", "Alpha"]);
});

test("sorts tasks by creation time, falling back to DTSTAMP", async ({ page, account }) => {
  const todo = (uid: string, summary: string, lines: string[]) =>
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//etesync-web e2e//EN",
      "BEGIN:VTODO",
      `UID:${uid}`,
      `SUMMARY:${summary}`,
      ...lines,
      "END:VTODO",
      "END:VCALENDAR",
    ].join("\r\n");
  await seedAndOpen(page, account, [
    ["a", todo("a", "Oldest", ["DTSTAMP:20300105T090000Z", "CREATED:20200101T090000Z"])],
    ["b", todo("b", "Newest", ["DTSTAMP:20200105T090000Z", "CREATED:20250301T090000Z"])],
    ["c", todo("c", "Middle by stamp", ["DTSTAMP:20221010T090000Z"])],
    ["d", todo("d", "No dates", [])],
  ]);

  await sortBy(page, "Title");
  await expectOrder(page, ["Middle by stamp", "Newest", "No dates", "Oldest"]);
  await sortBy(page, "Created");
  await expectOrder(page, ["Newest", "Middle by stamp", "Oldest", "No dates"]);

  await page.getByRole("button", { name: "Sort" }).click();
  await expect(page.getByRole("menuitem", { name: "Created" }).locator("svg").first()).toBeVisible();
  await page.keyboard.press("Escape");

  const input = page.getByLabel("Add a new task");
  await input.fill("Just added");
  await input.press("Enter");
  await expectOrder(page, ["Just added", "Newest", "Middle by stamp"]);
});

test("searches tasks by title and description, including completed ones", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["t1", vtodo({ uid: "t1", summary: "Renew passport", description: "Bring photos" })],
    ["t2", vtodo({ uid: "t2", summary: "Clean kitchen" })],
    ["t3", vtodo({ uid: "t3", summary: "Passport photos", status: "COMPLETED" })],
  ]);

  const search = page.getByPlaceholder("Search");
  await search.fill("passport");
  await expect(taskInList(page, "Renew passport")).toBeVisible();
  await expect(taskInList(page, "Passport photos")).toBeVisible();
  await expect(taskInList(page, "Clean kitchen")).toHaveCount(0);

  await search.fill("Bring photos");
  await expect(taskInList(page, "Renew passport")).toBeVisible();
  await expect(taskInList(page, "Clean kitchen")).toHaveCount(0);

  await search.fill("");
  await expect(taskInList(page, "Clean kitchen")).toBeVisible();
  await expect(taskInList(page, "Passport photos")).toHaveCount(0);
});

test("shows the change history of a task", async ({ page, account }) => {
  await seedAndOpen(page, account, [["t1", vtodo({ uid: "t1", summary: "First title" })]]);

  await openEditForm(page, "First title");
  await page.getByRole("textbox", { name: "Title" }).fill("Second title");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(taskInList(page, "Second title")).toBeVisible();

  await page.getByRole("button", { name: "Change History" }).click();
  await expect(page.getByText("Second title", { exact: true })).toBeVisible();
  await expect(page.getByText("First title", { exact: true })).toBeVisible();
  await expectOrder(page, ["Second title", "First title"]);

  await page.getByText("First title", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("SUMMARY:First title");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
});

test.describe("layout", () => {
  async function box(locator: ReturnType<Page["locator"]>) {
    await expect(locator).toBeVisible();
    return (await locator.boundingBox())!;
  }

  test("shows lists, tasks and the selected task side by side on a wide screen", async ({ page, account }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await seedAndOpen(page, account, [["t1", vtodo({ uid: "t1", summary: "Buy milk" })]]);

    const lists = page.getByRole("complementary", { name: "Lists" });
    await expect(panel(page)).toHaveCount(0);
    await openTask(page, "Buy milk");
    await expect(page).toHaveURL(/\/pim\/tasks\/[^/]+$/);

    const sidebarBox = await box(lists);
    const listBox = await box(page.getByLabel("Add a new task"));
    const panelBox = await box(panel(page));
    expect(sidebarBox.x + sidebarBox.width).toBeLessThanOrEqual(listBox.x);
    expect(listBox.x + listBox.width).toBeLessThanOrEqual(panelBox.x);
    await expect(titleField(page)).toHaveValue("Buy milk");

    await page.getByRole("button", { name: "Hide lists" }).click();
    await expect(lists).toHaveCount(0);
    await page.getByRole("button", { name: "Show lists" }).click();
    await expect(lists).toBeVisible();

    await panel(page).getByRole("button", { name: "Close" }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/pim\/tasks$/);
  });

  test("puts the lists in a drawer on a medium screen", async ({ page, account }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await seedAndOpen(page, account, [
      ["t1", vtodo({ uid: "t1", summary: "Buy milk", categories: ["home"] })],
      ["t2", vtodo({ uid: "t2", summary: "Fix bug", categories: ["work"] })],
    ]);

    await expect(page.getByRole("complementary", { name: "Lists" })).toHaveCount(0);
    await openTask(page, "Buy milk");
    const listBox = await box(page.getByLabel("Add a new task"));
    const panelBox = await box(panel(page));
    expect(listBox.x + listBox.width).toBeLessThanOrEqual(panelBox.x);

    await page.getByRole("button", { name: "Show lists" }).click();
    const drawer = page.getByRole("dialog", { name: "Lists" });
    await drawer.getByText("work", { exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(taskInList(page, "Fix bug")).toBeVisible();
    await expect(taskInList(page, "Buy milk")).toHaveCount(0);
  });

  test("shows the task as a full page on a phone", async ({ page, account }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedAndOpen(page, account, [["t1", vtodo({ uid: "t1", summary: "Buy milk" })]]);

    await openTask(page, "Buy milk");
    const panelBox = await box(panel(page));
    expect(panelBox.x).toBe(0);
    expect(panelBox.width).toBe(390);
    await expect(page.getByLabel("Add a new task")).toBeHidden();

    await titleField(page).fill("Buy oat milk");
    await page.getByRole("button", { name: "Save" }).click();
    await expect.poll(() => serverTask(account, "Buy oat milk")).toBeTruthy();

    await panel(page).getByRole("button", { name: "Close" }).click();
    await expect(taskInList(page, "Buy oat milk")).toBeVisible();

    await page.getByRole("button", { name: "New task" }).click();
    await expect(panel(page)).toContainText("New task");
    await expect(titleField(page)).toBeFocused();
  });

  test("opens the panel for task URLs loaded directly", async ({ page, account }) => {
    await seedAndOpen(page, account, [["t1", vtodo({ uid: "t1", summary: "Buy milk" })]]);
    await openTask(page, "Buy milk");
    await expect(titleField(page)).toHaveValue("Buy milk");
    const url = page.url();

    await page.goto(`${url}/edit`);
    await expect(titleField(page)).toHaveValue("Buy milk", { timeout: 30_000 });
    await expect(titleField(page)).toBeFocused();
    await expect(taskInList(page, "Buy milk")).toBeVisible();

    await page.goto(url);
    await expect(titleField(page)).toHaveValue("Buy milk", { timeout: 30_000 });

    await page.goto("/pim/tasks/new");
    await expect(panel(page)).toContainText("New task", { timeout: 30_000 });
    await expect(titleField(page)).toHaveValue("");
    await titleField(page).fill("Straight from the URL");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(taskInList(page, "Straight from the URL")).toBeVisible();
    await expect.poll(() => serverTask(account, "Straight from the URL")).toBeTruthy();
  });

  test("warns before leaving a task with unsaved changes", async ({ page, account }) => {
    await seedAndOpen(page, account, [
      ["t1", vtodo({ uid: "t1", summary: "Buy milk" })],
      ["t2", vtodo({ uid: "t2", summary: "Fix bug" })],
    ]);

    await openEditForm(page, "Buy milk");
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
    await titleField(page).fill("Buy bread");
    await expect(panel(page)).toContainText("Unsaved changes");

    await openTask(page, "Fix bug");
    const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(titleField(page)).toHaveValue("Buy bread");

    await panel(page).getByRole("button", { name: "Close" }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(titleField(page)).toHaveValue("Buy bread");

    await openTask(page, "Fix bug");
    await discardChanges(page);
    await expect(titleField(page)).toHaveValue("Fix bug");

    await titleField(page).fill("Fix the bug");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(titleField(page)).toHaveValue("Fix the bug");
    await openTask(page, "Buy milk");
    await expect(titleField(page)).toHaveValue("Buy milk");

    await expect.poll(() => serverTask(account, "Fix the bug")).toBeTruthy();
    expect(await serverTask(account, "Buy milk")).toBeTruthy();
    expect(await serverTask(account, "Buy bread")).toBeUndefined();
  });
});

test.describe("smart lists", () => {
  const due = (date: string) => [`DUE;VALUE=DATE:${date}`];

  async function seedSmart(page: Page, account: TestAccount) {
    await createCollection(account, COL_TYPES.tasks, "Work Tasks", "#3F51B5");
    await addItem(account, "Work Tasks", "w1", rawTodo("w1", "Ship release", due("20300113")));
    await addItem(account, "Work Tasks", "w2", rawTodo("w2", "Old done thing", ["STATUS:COMPLETED"]));
    for (const [uid, content] of [
      ["o1", rawTodo("o1", "Renew passport", due("20300108"))],
      ["d1", rawTodo("d1", "Water plants", due("20300110"))],
      ["d2", rawTodo("d2", "Call plumber", due("20300111"))],
      ["d3", rawTodo("d3", "Pay rent", due("20300125"))],
      ["n1", rawTodo("n1", "Someday idea", ["CATEGORIES:ideas"])],
    ]) {
      await addItem(account, TASKS, uid, content);
    }
    await loginWithPickerToday(page, account);
  }

  async function expectShown(page: Page, shown: string[], hidden: string[]) {
    for (const title of shown) {
      await expect(taskInList(page, title)).toBeVisible();
    }
    for (const title of hidden) {
      await expect(taskInList(page, title)).toHaveCount(0);
    }
  }

  test("shows counts and the tasks of each smart list and task list", async ({ page, account }) => {
    await seedSmart(page, account);
    const sidebar = filters(page);
    const counts: [RegExp, string][] = [
      [/^All/, "6"],
      [/^Today/, "2"],
      [/^Upcoming/, "3"],
      [/^Overdue/, "1"],
      [/^My Tasks/, "5"],
      [/^Work Tasks/, "1"],
      [/^ideas/, "1"],
    ];
    for (const [name, count] of counts) {
      await expect(sidebar.getByRole("button", { name })).toHaveText(new RegExp(`${count}$`));
    }

    await sidebar.getByRole("button", { name: /^Today/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Today/);
    await expectShown(page, ["Renew passport", "Water plants"], ["Call plumber", "Ship release", "Someday idea"]);
    await expect(page.getByRole("region", { name: /^Overdue/ })).toContainText("Renew passport");
    await expect(page.getByRole("region", { name: /^Today/ })).toContainText("Water plants");

    await sidebar.getByRole("button", { name: /^Upcoming/ }).click();
    await expectShown(page, ["Water plants", "Call plumber", "Ship release"], ["Renew passport", "Pay rent"]);
    await expect(page.getByRole("region", { name: /^Today/ })).toContainText("Water plants");
    await expect(page.getByRole("region", { name: /^Tomorrow/ })).toContainText("Call plumber");
    await expect(page.getByRole("region", { name: /^Sunday, January 13/ })).toContainText("Ship release");
    await expectOrder(page, ["Water plants", "Call plumber", "Ship release"]);

    await sidebar.getByRole("button", { name: /^Overdue/ }).click();
    await expectShown(page, ["Renew passport"], ["Water plants", "Ship release"]);

    await sidebar.getByRole("button", { name: /^Work Tasks/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Work Tasks/);
    await expectShown(page, ["Ship release"], ["Renew passport", "Water plants", "Someday idea"]);

    await settingsPersisted(page, "col:");
    await page.reload();
    await expect(taskInList(page, "Ship release")).toBeVisible({ timeout: 30_000 });
    await expect(filters(page).getByRole("button", { name: /^Work Tasks/ })).toHaveAttribute("aria-pressed", "true");
    await expect(taskInList(page, "Water plants")).toHaveCount(0);

    await filters(page).getByRole("button", { name: /^All/ }).click();
    await expectShown(page, ["Ship release", "Renew passport", "Someday idea", "Pay rent"], ["Old done thing"]);
  });

  test("quick add puts new tasks in the selected list, tag or day", async ({ page, account }) => {
    await seedSmart(page, account);
    const sidebar = filters(page);
    const quickAdd = page.getByLabel("Add a new task");

    await sidebar.getByRole("button", { name: /^Work Tasks/ }).click();
    await quickAdd.fill("Prepare demo");
    await quickAdd.press("Enter");
    await expect(taskInList(page, "Prepare demo")).toBeVisible();
    await expect.poll(() => serverTask(account, "Prepare demo", "Work Tasks")).toBeTruthy();
    expect(await serverTask(account, "Prepare demo")).toBeUndefined();

    await sidebar.getByRole("button", { name: /^Today/ }).click();
    await quickAdd.fill("Buy stamps");
    await quickAdd.press("Enter");
    await expect(taskInList(page, "Buy stamps")).toBeVisible();
    const anyList = async (summary: string) =>
      (await serverTask(account, summary)) ?? (await serverTask(account, summary, "Work Tasks"));
    await expect.poll(() => anyList("Buy stamps")).toContain("DUE;VALUE=DATE:20300110");

    await sidebar.getByRole("button", { name: /^ideas/ }).click();
    await quickAdd.fill("Write a novel");
    await quickAdd.press("Enter");
    await expect(taskInList(page, "Write a novel")).toBeVisible();
    await expect.poll(() => anyList("Write a novel")).toContain("CATEGORIES:ideas");
    const ical = (await anyList("Write a novel"))!;
    expect(ical).toMatch(/CREATED:\d{8}T\d{6}Z/);
    expect(ical).not.toContain("DUE");
  });
});

test.describe("quick add", () => {
  function recognized(page: Page) {
    return page.getByRole("list", { name: "Recognized" });
  }

  test("recognizes dates, priorities and tags as you type and saves them", async ({ page, account }) => {
    await loginWithPickerToday(page, account);
    const input = page.getByLabel("Add a new task");

    await input.pressSequentially("Call mom tomorrow 5pm");
    await expect(recognized(page).getByRole("listitem")).toHaveText(["Due Tomorrow 5:00 PM"]);
    await input.pressSequentially(" !high #family");
    await expect(recognized(page).getByRole("listitem")).toHaveText([
      "Due Tomorrow 5:00 PM",
      "High priority",
      "#family",
    ]);
    await input.press("Enter");

    await expect(input).toHaveValue("");
    await expect(recognized(page)).toHaveCount(0);
    await expect(taskInList(page, "Call mom")).toBeVisible();
    await expect.poll(() => serverTask(account, "Call mom")).toBeTruthy();
    let ical = unfold((await serverTask(account, "Call mom"))!);
    expect(ical).toMatch(/DUE;TZID=Europe\/Berlin:20300111T170000\r\n/);
    expect(ical).toContain("PRIORITY:1\r\n");
    expect(ical).toContain("CATEGORIES:family\r\n");

    await input.fill("Dentist Jan 15 !3");
    await expect(recognized(page).getByRole("listitem")).toHaveText(["Due Tuesday", "Low priority"]);
    await input.press("Enter");
    await expect.poll(() => serverTask(account, "Dentist")).toBeTruthy();
    ical = unfold((await serverTask(account, "Dentist"))!);
    expect(ical).toContain("DUE;VALUE=DATE:20300115\r\n");
    expect(ical).toContain("PRIORITY:9\r\n");
    expect(ical).not.toContain("CATEGORIES");

    await input.fill("Plan sprint next week");
    await expect(recognized(page).getByRole("listitem")).toHaveText(["Due Monday"]);
    await input.press("Enter");
    await expect.poll(() => serverTask(account, "Plan sprint")).toContain("DUE;VALUE=DATE:20300114\r\n");
  });

  test("leaves titles with numbers and month names alone, and can keep a recognized date as text", async ({
    page,
    account,
  }) => {
    await loginWithPickerToday(page, account);
    const input = page.getByLabel("Add a new task");

    await input.fill("Ask May about the 3 apples for issue #12");
    await expect(recognized(page)).toHaveCount(0);
    await input.press("Enter");
    await expect.poll(() => serverTask(account, "Ask May about the 3 apples for issue #12")).toBeTruthy();
    const ical = unfold((await serverTask(account, "Ask May about the 3 apples for issue #12"))!);
    expect(ical).not.toContain("DUE");
    expect(ical).not.toContain("CATEGORIES");

    await input.fill("Visit the Friday market #weekend");
    await expect(recognized(page).getByRole("listitem")).toHaveText(["Due Tomorrow", "#weekend"]);
    await recognized(page).getByRole("button", { name: 'Keep "Due Tomorrow" in the title' }).click();
    await expect(recognized(page).getByRole("listitem")).toHaveText(["#weekend"]);
    await input.press("Enter");
    await expect.poll(() => serverTask(account, "Visit the Friday market")).toBeTruthy();
    const kept = unfold((await serverTask(account, "Visit the Friday market"))!);
    expect(kept).not.toContain("DUE");
    expect(kept).toContain("CATEGORIES:weekend");
  });

  test("reads dates the way the chosen locale writes them", async ({ page, account }) => {
    await loginWithPickerToday(page, account);
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .getByRole("button", { name: "Settings", exact: true })
      .or(page.getByRole("link", { name: "Settings", exact: true }))
      .click();
    await page.getByRole("combobox", { name: /^Locale/ }).click();
    await page.getByRole("option", { name: "English (United Kingdom)" }).click();
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .getByRole("button", { name: "Main", exact: true })
      .or(page.getByRole("link", { name: "Main", exact: true }))
      .click();
    await openTasks(page);

    const input = page.getByLabel("Add a new task");
    await input.fill("Party 2/3 18:30");
    await expect(recognized(page).getByRole("listitem")).toHaveText(["Due Mar 2 18:30"]);
    await input.press("Enter");
    await expect.poll(() => serverTask(account, "Party")).toMatch(/DUE;TZID=Europe\/Berlin:20300302T183000\r\n/);
  });
});

test.describe("editing in the list", () => {
  function row(page: Page, title: string) {
    return page.getByRole("listitem").filter({ has: page.getByRole("button", { name: `Open ${title}`, exact: true }) });
  }

  async function serverDue(account: TestAccount, summary: string) {
    const ical = await serverTask(account, summary);
    return ical && (unfold(ical).match(/^DUE[^\r\n]*/m)?.[0] ?? "none");
  }

  test("renames a task by clicking its title, or with Enter or F2", async ({ page, account }) => {
    await seedAndOpen(page, account, [
      ["t1", vtodo({ uid: "t1", summary: "Buy milk" })],
      ["t2", vtodo({ uid: "t2", summary: "Fix bug" })],
    ]);

    await taskInList(page, "Buy milk").click();
    const field = page.getByRole("textbox", { name: "Task title" });
    await expect(field).toHaveValue("Buy milk");
    await expect(panel(page)).toHaveCount(0);
    await field.fill("Buy oat milk");
    await field.press("Enter");
    await expect(field).toHaveCount(0);
    await expect(taskInList(page, "Buy oat milk")).toBeVisible();
    await expect.poll(() => serverTask(account, "Buy oat milk")).toContain("UID:t1");

    await page.getByRole("button", { name: "Fix bug", exact: true }).focus();
    await page.keyboard.press("F2");
    await field.fill("Something else");
    await field.press("Escape");
    await expect(field).toHaveCount(0);
    await expect(taskInList(page, "Fix bug")).toBeVisible();

    await page.getByRole("button", { name: "Fix bug", exact: true }).press("Enter");
    await field.fill("Fix the login bug");
    await field.press("Enter");
    await expect(taskInList(page, "Fix the login bug")).toBeVisible();
    await expect.poll(() => serverTask(account, "Fix the login bug")).toContain("UID:t2");

    await page.getByRole("button", { name: "Open Buy oat milk" }).press("F2");
    await field.fill("Buy almond milk");
    await page.getByLabel("Search tasks").click();
    await expect(taskInList(page, "Buy almond milk")).toBeVisible();
    await expect.poll(() => serverTask(account, "Buy almond milk")).toContain("UID:t1");

    const items = await serverTasks(account);
    expect(items).toHaveLength(2);
    expect(items.join()).not.toContain("Something else");
  });

  test("sets the due date from the row", async ({ page, account }) => {
    await addItem(account, TASKS, "t1", vtodo({ uid: "t1", summary: "Buy milk" }));
    await addItem(account, TASKS, "t2", rawTodo("t2", "Dentist", ["DUE:20300112T150000Z"]));
    await loginWithPickerToday(page, account);

    async function choose(title: string, option: string) {
      await row(page, title).hover();
      await page.getByRole("button", { name: `Set due date for ${title}` }).click();
      await page
        .getByRole("dialog", { name: `Due date for ${title}` })
        .getByRole("button", { name: option })
        .click();
    }

    await choose("Buy milk", "Today");
    await expect.poll(() => serverDue(account, "Buy milk")).toBe("DUE;VALUE=DATE:20300110");
    await expect(row(page, "Buy milk")).toContainText("Today");

    await choose("Buy milk", "Tomorrow");
    await expect.poll(() => serverDue(account, "Buy milk")).toBe("DUE;VALUE=DATE:20300111");

    await choose("Buy milk", "Next week");
    await expect.poll(() => serverDue(account, "Buy milk")).toBe("DUE;VALUE=DATE:20300114");
    await expect(row(page, "Buy milk")).toContainText("Monday");

    await choose("Buy milk", "Pick date…");
    await page
      .getByRole("dialog", { name: "Due date for Buy milk" })
      .getByRole("button", { name: /January 20(st|nd|rd|th), 2030/ })
      .click();
    await expect.poll(() => serverDue(account, "Buy milk")).toBe("DUE;VALUE=DATE:20300120");

    await choose("Buy milk", "No date");
    await expect.poll(() => serverDue(account, "Buy milk")).toBe("none");
    await expect(row(page, "Buy milk")).not.toContainText("Due");

    await choose("Dentist", "Tomorrow");
    await expect.poll(() => serverDue(account, "Dentist")).toBe("DUE;TZID=Europe/Berlin:20300111T160000");
    await expect(row(page, "Dentist")).toContainText("Tomorrow 4:00 PM");
  });

  test("sets the priority from the row, with the keyboard too", async ({ page, account }) => {
    await seedAndOpen(page, account, [["t1", vtodo({ uid: "t1", summary: "Buy milk" })]]);

    await row(page, "Buy milk").hover();
    await page.getByRole("button", { name: "Set priority for Buy milk" }).click();
    await page.getByRole("menuitemradio", { name: "High" }).click();
    await expect.poll(() => serverTask(account, "Buy milk")).toContain("PRIORITY:1\r\n");

    const trigger = page.getByRole("button", { name: "Set priority for Buy milk" });
    await trigger.focus();
    await expect(trigger).toHaveCSS("opacity", "1");
    await trigger.press("Enter");
    await expect(page.getByRole("menuitemradio", { name: "High" })).toBeChecked();
    await page.getByRole("menuitemradio", { name: "Low" }).press("Enter");
    await expect.poll(() => serverTask(account, "Buy milk")).toContain("PRIORITY:9\r\n");

    await trigger.click();
    await page.getByRole("menuitemradio", { name: "None" }).click();
    await expect.poll(() => serverTask(account, "Buy milk")).toContain("PRIORITY:0\r\n");
  });
});

test("collapses subtasks, remembering it for the session, and shows their progress", async ({ page, account }) => {
  await seedAndOpen(page, account, [
    ["p1", vtodo({ uid: "p1", summary: "Plan trip" })],
    ["c1", vtodo({ uid: "c1", summary: "Book flights", relatedTo: "p1" })],
    ["c2", vtodo({ uid: "c2", summary: "Find hotel", relatedTo: "p1", status: "COMPLETED" })],
    ["c3", vtodo({ uid: "c3", summary: "Pack bags", relatedTo: "p1" })],
    ["g1", vtodo({ uid: "g1", summary: "Pick seats", relatedTo: "c1" })],
    ["o1", vtodo({ uid: "o1", summary: "Unrelated" })],
  ]);

  const parentRow = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Open Plan trip", exact: true }) })
    .first();
  await expect(parentRow.getByText("Subtasks completed: 1/3")).toBeVisible();
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("button", { name: "Open Book flights", exact: true }) })
      .first()
      .getByText("Subtasks completed: 0/1")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /subtasks of Unrelated/ })).toHaveCount(0);

  const toggle = page.getByRole("button", { name: "Collapse subtasks of Plan trip" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  const expand = page.getByRole("button", { name: "Expand subtasks of Plan trip" });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  for (const title of ["Book flights", "Pack bags", "Pick seats"]) {
    await expect(taskInList(page, title)).toHaveCount(0);
  }
  await expect(taskInList(page, "Unrelated")).toBeVisible();

  await page.reload();
  await expect(taskInList(page, "Plan trip")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Expand subtasks of Plan trip" })).toBeVisible();
  await expect(taskInList(page, "Book flights")).toHaveCount(0);

  await page.getByRole("button", { name: "Expand subtasks of Plan trip" }).click();
  await expect(taskInList(page, "Book flights")).toBeVisible();
  await expect(taskInList(page, "Pick seats")).toBeVisible();

  await page.getByRole("button", { name: "Collapse subtasks of Book flights" }).click();
  await expect(taskInList(page, "Pick seats")).toHaveCount(0);
  await expect(taskInList(page, "Pack bags")).toBeVisible();

  await taskCheckbox(page, "Pack bags").click();
  await expect(parentRow.getByText("Subtasks completed: 2/3")).toBeVisible();
  await expect.poll(() => serverTask(account, "Pack bags")).toContain("STATUS:COMPLETED");
});

test("clears the completed tasks of the current view after confirmation", async ({ page, account }) => {
  await createCollection(account, COL_TYPES.tasks, "Work Tasks");
  await addItem(account, "Work Tasks", "w1", vtodo({ uid: "w1", summary: "Old report", status: "COMPLETED" }));
  await addItem(account, "Work Tasks", "w2", vtodo({ uid: "w2", summary: "Current report" }));
  await seedAndOpen(page, account, [
    ["d1", vtodo({ uid: "d1", summary: "Bought milk", status: "COMPLETED" })],
    ["d2", vtodo({ uid: "d2", summary: "Paid rent", status: "COMPLETED" })],
    ["o1", vtodo({ uid: "o1", summary: "Call mom" })],
  ]);

  async function clearCompleted(count: string) {
    await page.getByRole("button", { name: "Options" }).click();
    const button = page.getByRole("button", { name: /^Clear completed/ });
    await expect(button).toHaveText(new RegExp(`${count}$`));
    await button.click();
    const dialog = page.getByRole("dialog", { name: "Clear completed tasks?" });
    await expect(dialog).toBeVisible();
    return dialog;
  }

  await filters(page)
    .getByRole("button", { name: /^My Tasks/ })
    .click();
  let dialog = await clearCompleted("2");
  await expect(dialog).toContainText("2 completed tasks in My Tasks");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(await serverTasks(account)).toHaveLength(3);

  dialog = await clearCompleted("2");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Deleted 2 completed tasks")).toBeVisible();
  await expect.poll(async () => (await serverTasks(account)).length).toBe(1);
  expect((await serverTasks(account))[0]).toContain("SUMMARY:Call mom");
  expect(await serverTasks(account, "Work Tasks")).toHaveLength(2);

  await page.getByRole("button", { name: "Options" }).click();
  await expect(page.getByRole("button", { name: /^Clear completed/ })).toBeDisabled();
  await page.keyboard.press("Escape");

  await filters(page).getByRole("button", { name: /^All/ }).click();
  dialog = await clearCompleted("1");
  await expect(dialog).toContainText("1 completed task in all lists");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect.poll(async () => (await serverTasks(account, "Work Tasks")).length).toBe(1);
  expect((await serverTasks(account, "Work Tasks"))[0]).toContain("SUMMARY:Current report");
  await expect(taskInList(page, "Current report")).toBeVisible();
  await expect(taskInList(page, "Call mom")).toBeVisible();
});

test("previews the description on one line under the title", async ({ page, account }) => {
  const long = "Bring the old passport, two photos and the form. ".repeat(6).trim();
  await seedAndOpen(page, account, [
    ["t1", rawTodo("t1", "Renew passport", [`DESCRIPTION:First line\\nsecond line`])],
    ["t2", vtodo({ uid: "t2", summary: "Long notes", description: long })],
    ["t3", vtodo({ uid: "t3", summary: "No notes" })],
  ]);

  const renew = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Open Renew passport" }) });
  await expect(renew.getByText("First line second line", { exact: true })).toBeVisible();

  const preview = page.getByText(long, { exact: true });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveCSS("text-overflow", "ellipsis");
  await expect(preview).toHaveCSS("white-space", "nowrap");
  const lineHeight = Number.parseFloat(await preview.evaluate((el) => getComputedStyle(el).lineHeight));
  expect((await preview.boundingBox())!.height).toBeLessThanOrEqual(lineHeight + 1);

  const box = (await preview.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(titleField(page)).toHaveValue("Long notes");
});
