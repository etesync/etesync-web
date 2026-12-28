import type { Locator, Page } from "@playwright/test";
import * as Etebase from "etebase";
import { expect, loginAndWait, test } from "./fixtures";
import { addItem, DEFAULT_COLLECTIONS, listCollections, PASSWORD, randomUsername, serverUrl, vcard } from "./server";

function clickable(scope: Page | Locator, name: string) {
  return scope.getByRole("button", { name, exact: true }).or(scope.getByRole("link", { name, exact: true }));
}

async function openSideMenu(page: Page) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(clickable(page, "Main")).toBeVisible();
}

async function openSideMenuEntry(page: Page, name: string) {
  await openSideMenu(page);
  await clickable(page, name).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
}

async function expectRejected(field: Locator) {
  await expect
    .poll(
      async () =>
        (await field.getAttribute("aria-invalid")) === "true" ||
        !(await field.evaluate((el: HTMLInputElement) => el.validity.valid))
    )
    .toBe(true);
}

function selectControl(page: Page, label: string) {
  const name = new RegExp(`^${label}`);
  return page.getByRole("combobox", { name }).or(page.getByRole("button", { name }));
}

async function fillSignup(page: Page, opts: { username: string; email: string; password: string }) {
  await page.getByLabel("Username").fill(opts.username);
  await page.getByLabel("Email").fill(opts.email);
  await page.getByLabel("Password", { exact: true }).fill(opts.password);
  await page.getByRole("button", { name: "Sign Up" }).click();
}

async function expectOnLoginPage(page: Page) {
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Log In" })).toBeVisible();
}

test("signs up and creates the default collections in the welcome wizard", async ({ page }) => {
  const username = randomUsername("signup");
  await page.goto("/signup");
  await fillSignup(page, { username, email: `${username}@localhost`, password: PASSWORD });

  await expect(page.getByText("Welcome to EteSync!")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Setup Collections")).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();

  await expect(page.getByRole("tab", { name: "Calendar" })).toBeVisible({ timeout: 30_000 });

  await Etebase.ready;
  const etebase = await Etebase.Account.login(username, PASSWORD, serverUrl);
  const collections = await listCollections({ username, password: PASSWORD, etebase });
  expect(collections.map((c) => [c.getCollectionType(), c.getMeta().name]).sort()).toEqual(
    [
      ["etebase.vcard", DEFAULT_COLLECTIONS.contacts],
      ["etebase.vevent", DEFAULT_COLLECTIONS.calendar],
      ["etebase.vtodo", DEFAULT_COLLECTIONS.tasks],
    ].sort()
  );

  await openSideMenuEntry(page, "Collections");
  for (const name of Object.values(DEFAULT_COLLECTIONS)) {
    await expect(clickable(page, name)).toBeVisible();
  }
});

test("signup validates the form fields", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "Sign Up" }).click();
  await expectRejected(page.getByLabel("Username"));

  const username = randomUsername("signup");
  await fillSignup(page, { username, email: `${username}@localhost`, password: "short" });
  await expectRejected(page.getByLabel("Password", { exact: true }));
  await expect(page.getByText("Passwords should be at least 8 characters long.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign Up" })).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);
});

test("signup rejects a username that is already taken", async ({ page, account }) => {
  await page.goto("/signup");
  await fillSignup(page, { username: account.username, email: `${randomUsername()}@localhost`, password: PASSWORD });
  await expect(page.getByText(/already exists|taken/i)).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);
});

test("logs out via the side menu", async ({ page, loggedIn }) => {
  await openSideMenu(page);
  await expect(page.getByText(loggedIn.username)).toBeVisible();
  await clickable(page, "Log Out").click();
  await expectOnLoginPage(page);

  await page.reload();
  await expectOnLoginPage(page);
  await page.goto("/settings");
  await expectOnLoginPage(page);
});

test("returns to the requested page after logging in", async ({ page, account }) => {
  await page.goto("/settings");
  await expectOnLoginPage(page);
  await page.getByLabel("Username").fill(account.username);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Log In" }).click();
  await expect(page.getByText("Look & Feel")).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/settings$/);
});

test("stays logged in with data after a page reload", async ({ page, account }) => {
  await addItem(account, "My Contacts", "persist-uid", vcard({ uid: "persist-uid", fn: "Persistent Person" }));
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Address Book" }).click();
  await expect(page.getByText("Persistent Person")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Persistent Person")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("tab", { name: "Address Book" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log In" })).toHaveCount(0);
});

test("settings changes persist across reloads", async ({ page, loggedIn: _ }) => {
  await openSideMenuEntry(page, "Settings");
  const locale = selectControl(page, "Locale");
  const darkMode = selectControl(page, "Dark mode");
  await expect(locale).toContainText("English (United States)");
  await expect(darkMode).toContainText("Auto");

  await locale.click();
  await page.getByRole("option", { name: "English (United Kingdom)" }).click();
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(locale).toContainText("English (United Kingdom)");
  await darkMode.click();
  await page.getByRole("option", { name: "Dark", exact: true }).click();
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(darkMode).toContainText("Dark");

  await page.reload();
  await expect(locale).toContainText("English (United Kingdom)", { timeout: 30_000 });
  await expect(darkMode).toContainText("Dark");

  await darkMode.click();
  await page.getByRole("option", { name: "Light", exact: true }).click();
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(darkMode).toContainText("Light");
  await page.reload();
  await expect(darkMode).toContainText("Light", { timeout: 30_000 });
  await expect(locale).toContainText("English (United Kingdom)");
});

test("the English (United Kingdom) locale formats dates the British way", async ({ page, loggedIn: _ }) => {
  await page.getByRole("tab", { name: "Calendar" }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Start date", { exact: true })).toHaveAttribute("placeholder", "MM/DD/YYYY");
  await page.keyboard.press("Escape");

  await openSideMenuEntry(page, "Settings");
  await selectControl(page, "Locale").click();
  await page.getByRole("option", { name: "English (United Kingdom)" }).click();
  await openSideMenuEntry(page, "Main");
  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("columnheader").first()).toHaveText("Mon");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Start date", { exact: true })).toHaveAttribute("placeholder", "DD/MM/YYYY");
  await expect(page.getByRole("combobox", { name: "Start time" })).toHaveValue(/^\d\d:00$/);
});

test("side menu navigates between the app's sections", async ({ page, loggedIn }) => {
  await openSideMenu(page);
  await expect(page.getByText(loggedIn.username)).toBeVisible();
  for (const name of ["Main", "Collections", "Invitations", "Import & Export", "Settings", "Log Out"]) {
    await expect(clickable(page, name)).toBeVisible();
  }
  for (const name of ["Website", "FAQ", "Source Code", "Report Issue"]) {
    await expect(clickable(page, name)).toHaveAttribute("href", /^https?:\/\//);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();

  await openSideMenuEntry(page, "Collections");
  await expect(clickable(page, "Log Out")).toBeHidden();
  await expect(page.getByText("Address Books", { exact: true })).toBeVisible();
  await expect(clickable(page, DEFAULT_COLLECTIONS.contacts)).toBeVisible();

  await openSideMenuEntry(page, "Invitations");
  await expect(page.getByText("No invitations")).toBeVisible();

  await openSideMenuEntry(page, "Import & Export");
  await clickable(page, `Import into ${DEFAULT_COLLECTIONS.contacts}`).click();
  const importDialog = page.getByRole("dialog").filter({ hasText: /import/i });
  await expect(importDialog).toBeVisible();
  await importDialog.getByRole("button", { name: "Close" }).click();
  await expect(importDialog).toBeHidden();

  await openSideMenuEntry(page, "Settings");
  await expect(page.getByText("Look & Feel")).toBeVisible();

  await openSideMenuEntry(page, "Main");
  await expect(page.getByRole("tab", { name: "Calendar" })).toBeVisible();
});

test("shows a not-found page for unknown routes", async ({ page, loggedIn: _ }) => {
  for (const path of ["/no-such-page", "/pim/no-such-page", "/collections/no-such-collection"]) {
    await page.goto(path);
    await expect(page.getByText(/404|not found/i)).toBeVisible({ timeout: 30_000 });
  }
});
