import type { Browser, Locator, Page } from "@playwright/test";
import * as Etebase from "etebase";
import { expect, loginAndWait, serializeServerWrites, test } from "./fixtures";
import {
  addItem,
  COL_TYPES,
  createAccount,
  createCollection,
  findCollection,
  listCollections,
  type TestAccount,
  vcard,
} from "./server";

function clickable(scope: Page | Locator, name: string) {
  return scope.getByRole("button", { name, exact: true }).or(scope.getByRole("link", { name, exact: true }));
}

async function openSideMenuEntry(page: Page, name: string) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await clickable(page, name).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
}

async function openCollection(page: Page, name: string) {
  await openSideMenuEntry(page, "Collections");
  await clickable(page, name).click();
  await expect(clickable(page, "Export")).toBeVisible();
}

async function openMembers(page: Page, collectionName: string) {
  await openCollection(page, collectionName);
  await clickable(page, "Members").click();
  await expect(clickable(page, "Invite user")).toBeVisible();
}

function dialogWith(page: Page, text: string | RegExp) {
  return page.getByRole("dialog").filter({ hasText: text });
}

async function newUserPage(browser: Browser) {
  const { baseURL, locale, timezoneId } = test.info().project.use;
  const context = await browser.newContext({ baseURL, locale, timezoneId, serviceWorkers: "block" });
  const page = await context.newPage();
  await serializeServerWrites(page);
  return page;
}

async function inviteViaApi(from: TestAccount, to: TestAccount, collectionName: string, readOnly = false) {
  const col = await findCollection(from, collectionName);
  const inviteMgr = from.etebase.getInvitationManager();
  const profile = await inviteMgr.fetchUserProfile(to.username);
  const level = readOnly ? Etebase.CollectionAccessLevel.ReadOnly : Etebase.CollectionAccessLevel.ReadWrite;
  await inviteMgr.invite(col, to.username, profile.pubkey, level);
}

async function incomingInvitations(account: TestAccount) {
  return (await account.etebase.getInvitationManager().listIncoming()).data;
}

async function acceptAllViaApi(account: TestAccount) {
  const inviteMgr = account.etebase.getInvitationManager();
  for (const invite of await incomingInvitations(account)) {
    await inviteMgr.accept(invite);
  }
}

async function memberNames(account: TestAccount, collectionName: string) {
  const col = await findCollection(account, collectionName);
  const members = await account.etebase.getCollectionManager().getMemberManager(col).list();
  return members.data.map((m) => m.username);
}

async function sharedCollectionAccess(account: TestAccount, collectionName: string) {
  return (await listCollections(account)).find((c) => c.getMeta().name === collectionName)?.accessLevel;
}

async function inviteViaUi(page: Page, username: string, opts: { readOnly?: boolean } = {}) {
  await clickable(page, "Invite user").click();
  const invite = dialogWith(page, "Invite user");
  await invite.getByPlaceholder("Username").fill(username);
  if (opts.readOnly) {
    await invite.getByLabel(/read only/i).check();
  }
  await invite.getByRole("button", { name: "OK" }).click();

  const fingerprint = dialogWith(page, /fingerprint/i);
  await expect(fingerprint).toContainText(username);
  await fingerprint.getByRole("button", { name: "OK" }).click();
  await expect(page.getByText("Invitation sent")).toBeVisible();
}

test("invitee accepts a read-write share and sees its items", async ({ page, browser }) => {
  const owner = await createAccount({ prefix: "owner" });
  const invitee = await createAccount({ prefix: "invitee" });
  await createCollection(owner, COL_TYPES.contacts, "Shared Contacts");
  await addItem(owner, "Shared Contacts", "shared-1", vcard({ uid: "shared-1", fn: "Shared Person" }));

  await loginAndWait(page, owner);
  await openMembers(page, "Shared Contacts");
  await inviteViaUi(page, invitee.username);

  await expect
    .poll(async () => (await incomingInvitations(invitee)).map((i) => [i.fromUsername, i.accessLevel]))
    .toEqual([[owner.username, Etebase.CollectionAccessLevel.ReadWrite]]);

  const inviteePage = await newUserPage(browser);
  await loginAndWait(inviteePage, invitee);
  await openSideMenuEntry(inviteePage, "Invitations");
  await expect(inviteePage.getByText(`Invitation from ${owner.username}`)).toBeVisible();
  await clickable(inviteePage, "Accept").click();
  const confirm = dialogWith(inviteePage, /fingerprint/i);
  await confirm.getByRole("button", { name: "OK" }).click();
  await expect(inviteePage.getByText(`Invitation from ${owner.username}`)).toHaveCount(0);
  await expect(inviteePage.getByText("No invitations")).toBeVisible();

  await expect
    .poll(() => sharedCollectionAccess(invitee, "Shared Contacts"))
    .toBe(Etebase.CollectionAccessLevel.ReadWrite);
  expect(await incomingInvitations(invitee)).toHaveLength(0);
  expect((await memberNames(owner, "Shared Contacts")).sort()).toEqual([invitee.username, owner.username].sort());

  await inviteePage.reload();
  await openSideMenuEntry(inviteePage, "Main");
  await inviteePage.getByRole("tab", { name: "Address Book" }).click({ timeout: 30_000 });
  await expect(inviteePage.getByText("Shared Person")).toBeVisible();
  await openCollection(inviteePage, "Shared Contacts");
  await expect(inviteePage.getByText("Shared Person")).toBeVisible();

  await openMembers(page, "Shared Contacts");
  await expect(clickable(page, invitee.username)).toBeVisible();
  await inviteePage.context().close();
});

test("read-only members can't manage the shared collection", async ({ page, browser }) => {
  const owner = await createAccount({ prefix: "owner" });
  const invitee = await createAccount({ prefix: "invitee" });
  await createCollection(owner, COL_TYPES.calendar, "Team Calendar");

  await loginAndWait(page, owner);
  await openMembers(page, "Team Calendar");
  await inviteViaUi(page, invitee.username, { readOnly: true });

  await expect
    .poll(async () => (await incomingInvitations(invitee)).map((i) => i.accessLevel))
    .toEqual([Etebase.CollectionAccessLevel.ReadOnly]);
  await acceptAllViaApi(invitee);
  expect(await sharedCollectionAccess(invitee, "Team Calendar")).toBe(Etebase.CollectionAccessLevel.ReadOnly);

  const inviteePage = await newUserPage(browser);
  await loginAndWait(inviteePage, invitee);
  await openCollection(inviteePage, "Team Calendar");
  await expect(clickable(inviteePage, "Edit")).toHaveCount(0);
  await expect(clickable(inviteePage, "Members")).toHaveCount(0);
  await expect(clickable(inviteePage, "Import")).toHaveCount(0);
  await openSideMenuEntry(inviteePage, "Main");
  await inviteePage.getByRole("tab", { name: "Calendar" }).click();
  await inviteePage.getByRole("button", { name: "Import or export calendars" }).click();
  await expect(inviteePage.getByRole("menuitem", { name: "Import into My Calendar" })).toBeVisible();
  await expect(inviteePage.getByRole("menuitem", { name: "Import into Team Calendar" })).toHaveCount(0);
  await inviteePage.keyboard.press("Escape");
  await openSideMenuEntry(inviteePage, "Import & Export");
  await expect(inviteePage.getByRole("button", { name: "Import into Team Calendar" })).toBeDisabled();
  await expect(inviteePage.getByRole("button", { name: "Import into My Calendar" })).toBeEnabled();

  await openCollection(inviteePage, "My Calendar");
  await expect(clickable(inviteePage, "Edit")).toBeVisible();
  await expect(clickable(inviteePage, "Members")).toBeVisible();
  await inviteePage.context().close();
});

test("invitee rejects an invitation", async ({ page }) => {
  const owner = await createAccount({ prefix: "owner" });
  const invitee = await createAccount({ prefix: "invitee" });
  await createCollection(owner, COL_TYPES.tasks, "Rejected Tasks");
  await inviteViaApi(owner, invitee, "Rejected Tasks");

  await loginAndWait(page, invitee);
  await openSideMenuEntry(page, "Invitations");
  await expect(page.getByText(`Invitation from ${owner.username}`)).toBeVisible();
  await clickable(page, "Reject").click();
  await expect(page.getByText("No invitations")).toBeVisible();

  await expect.poll(async () => (await incomingInvitations(invitee)).length).toBe(0);
  expect(await sharedCollectionAccess(invitee, "Rejected Tasks")).toBeUndefined();
  expect(await memberNames(owner, "Rejected Tasks")).toEqual([owner.username]);

  await page.reload();
  await openSideMenuEntry(page, "Invitations");
  await expect(page.getByText("No invitations")).toBeVisible();
});

test("inviting an unknown user shows an error", async ({ page, loggedIn }) => {
  await openMembers(page, "My Contacts");
  await clickable(page, "Invite user").click();
  const invite = dialogWith(page, "Invite user");
  await invite.getByPlaceholder("Username").fill("no_such_user_e2e");
  await invite.getByRole("button", { name: "OK" }).click();

  const error = dialogWith(page, /not found/i);
  await expect(error).toContainText("no_such_user_e2e");
  await error.getByRole("button", { name: "OK" }).click();
  await expect(error).toBeHidden();
  expect(await memberNames(loggedIn, "My Contacts")).toEqual([loggedIn.username]);
});

test("owner removes a member", async ({ page }) => {
  const owner = await createAccount({ prefix: "owner" });
  const invitee = await createAccount({ prefix: "invitee" });
  await createCollection(owner, COL_TYPES.contacts, "Team Contacts");
  await inviteViaApi(owner, invitee, "Team Contacts");
  await acceptAllViaApi(invitee);

  await loginAndWait(page, owner);
  await openMembers(page, "Team Contacts");
  await clickable(page, invitee.username).click();
  const confirm = dialogWith(page, /revoke/i);
  await expect(confirm).toContainText(invitee.username);
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  await expect(clickable(page, invitee.username)).toBeVisible();

  await clickable(page, invitee.username).click();
  await confirm.getByRole("button", { name: "OK" }).click();
  await expect(page.getByText("Removed member")).toBeVisible();
  await expect(clickable(page, invitee.username)).toHaveCount(0);
  await expect(clickable(page, owner.username)).toBeVisible();

  expect(await memberNames(owner, "Team Contacts")).toEqual([owner.username]);
  expect(await sharedCollectionAccess(invitee, "Team Contacts")).toBeUndefined();
});

test("the owner's admin access can't be revoked", async ({ page, loggedIn }) => {
  await openMembers(page, "My Tasks");
  await clickable(page, loggedIn.username).click();
  const dialog = dialogWith(page, /not allowed/i);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "OK" }).click();
  await expect(dialog).toBeHidden();
  await expect(clickable(page, loggedIn.username)).toBeVisible();
  expect(await memberNames(loggedIn, "My Tasks")).toEqual([loggedIn.username]);
});
