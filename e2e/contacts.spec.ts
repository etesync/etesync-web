import type { Page } from "@playwright/test";
import type * as Etebase from "etebase";
import { test, expect, login, loginAndWait } from "./fixtures";
import {
  addItem,
  createCollection,
  findCollection,
  listItemContents,
  vcard,
  COL_TYPES,
  DEFAULT_COLLECTIONS,
  type TestAccount,
} from "./server";

const CONTACTS = DEFAULT_COLLECTIONS.contacts;

function field(page: Page, name: string) {
  return page.getByRole("textbox", { name, exact: true });
}

async function addField(page: Page, label: string) {
  await page.getByRole("button", { name: "Add field" }).click();
  await page.getByRole("menuitem", { name: label, exact: true }).click();
}

function savingTo(page: Page) {
  return page.getByLabel("Saving to").first();
}

function contactList(page: Page) {
  return page.getByRole("list", { name: "Contacts" });
}

function groupList(page: Page) {
  return page.getByRole("list", { name: "Groups" });
}

async function openAddressBook(page: Page, account: TestAccount) {
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Address Book" }).click();
  await expect(page.getByRole("button", { name: "New contact" })).toBeVisible();
}

function panel(page: Page) {
  return page.getByRole("region", { name: /^(Contact|Group) details$|^Edit (contact|group)$|^New (contact|group)$/ });
}

async function discardChanges(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toBeHidden();
}

async function navigationUid(account: TestAccount, uid: string, collection: string = CONTACTS) {
  const col = await findCollection(account, collection);
  const itemMgr = account.etebase.getCollectionManager().getItemManager(col);
  const items = await itemMgr.list();
  const item = items.data.find((x) => x.getMeta().name === uid)!;
  return `${col.uid}|${item.uid}`;
}

async function openContact(page: Page, name: string) {
  await contactList(page).getByText(name, { exact: true }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}

function serverCards(account: TestAccount, collection: string = CONTACTS) {
  return listItemContents(account, collection);
}

async function serverCard(account: TestAccount, predicate: (card: string) => boolean, collection: string = CONTACTS) {
  let found: string | undefined;
  await expect
    .poll(async () => {
      found = (await serverCards(account, collection)).find(predicate);
      return found !== undefined;
    })
    .toBe(true);
  return found!;
}

function groupCard(opts: { uid: string; fn: string; members?: string[] }) {
  const lines = ["BEGIN:VCARD", "VERSION:4.0", `UID:${opts.uid}`, `FN:${opts.fn}`, "KIND:group"];
  for (const m of opts.members ?? []) {
    lines.push(`MEMBER:urn:uuid:${m}`);
  }
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

async function seedContacts(account: TestAccount) {
  await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith", email: "alice@example.com" }));
  await addItem(account, CONTACTS, "bob", vcard({ uid: "bob", fn: "Bob Jones", tel: "+15550001" }));
  await addItem(account, CONTACTS, "carol", vcard({ uid: "carol", fn: "Carol White", org: "Initech" }));
}

test.describe("address book list", () => {
  test("shows seeded contacts sorted by name", async ({ page, account }) => {
    await addItem(account, CONTACTS, "carol", vcard({ uid: "carol", fn: "carol White" }));
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith" }));
    await addItem(account, CONTACTS, "bob", vcard({ uid: "bob", fn: "Bob Jones" }));
    await openAddressBook(page, account);

    const list = contactList(page);
    await expect(list.getByText(/^(Alice Smith|Bob Jones|carol White)$/)).toHaveText([
      "Alice Smith",
      "Bob Jones",
      "carol White",
    ]);
  });

  test("filters contacts by search term, case-insensitively", async ({ page, account }) => {
    await seedContacts(account);
    await openAddressBook(page, account);
    const list = contactList(page);
    const search = page.getByRole("textbox", { name: "Search" });

    await search.fill("JON");
    await expect(list.getByText("Bob Jones")).toBeVisible();
    await expect(list.getByText("Alice Smith")).toBeHidden();
    await expect(list.getByText("Carol White")).toBeHidden();

    await search.fill("nobody-matches-this");
    await expect(list.getByText(/Alice Smith|Bob Jones|Carol White/)).toHaveCount(0);

    await search.fill("");
    for (const name of ["Alice Smith", "Bob Jones", "Carol White"]) {
      await expect(list.getByText(name)).toBeVisible();
    }
  });

  test("search treats special characters literally", async ({ page, account }) => {
    await addItem(account, CONTACTS, "cpp", vcard({ uid: "cpp", fn: "C++ Meetup" }));
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith" }));
    await openAddressBook(page, account);

    await page.getByRole("textbox", { name: "Search" }).fill("C++");
    await expect(contactList(page).getByText("C++ Meetup")).toBeVisible();
    await expect(contactList(page).getByText("Alice Smith")).toBeHidden();
  });

  test("shows a not-found page for an unknown contact", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.goto("/pim/contacts/doesnotexist%7Cdoesnotexist");
    await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible();
  });
});

test.describe("contact details", () => {
  test("shows all of a contact's details", async ({ page, account }) => {
    const card = [
      "BEGIN:VCARD",
      "VERSION:4.0",
      "UID:jane",
      "FN:Jane Q. Doe",
      "N:Doe;Jane;Q.;;",
      "EMAIL;TYPE=work:jane@work.example",
      "EMAIL;TYPE=home:jane@home.example",
      "TEL;TYPE=cell:+15551234567",
      "TEL;TYPE=work:+15557654321",
      "ADR;TYPE=home:;;1 Main St;Springfield;;12345;USA",
      "BDAY:19900115",
      "ORG:Acme Corp",
      "TITLE:Chief Tester",
      "NOTE:Met at the conference\\nLikes tea",
      "END:VCARD",
    ].join("\r\n");
    await addItem(account, CONTACTS, "jane", card);
    await openAddressBook(page, account);
    await openContact(page, "Jane Q. Doe");

    for (const text of [
      "jane@work.example",
      "jane@home.example",
      "+15551234567",
      "+15557654321",
      "Acme Corp",
      "Chief Tester",
      "Springfield",
      /January 15, 1990/,
      /Met at the conference/,
      /Likes tea/,
    ]) {
      await expect(page.getByText(text).first()).toBeVisible();
    }
  });
});

test.describe("creating contacts", () => {
  test("creates a contact with multiple fields", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New contact" }).click();
    await expect(page.getByRole("heading", { name: "New Contact" })).toBeVisible();

    await expect(field(page, "Prefix")).toHaveCount(0);
    await expect(field(page, "Address")).toHaveCount(0);
    await addField(page, "Prefix");
    await expect(field(page, "Prefix")).toBeFocused();
    await page.keyboard.type("Dr.");
    await field(page, "First name").fill("Grace");
    await addField(page, "Middle name");
    await field(page, "Middle name").fill("Brewster");
    await field(page, "Last name").fill("Hopper");
    await field(page, "Phone").fill("+15550100");
    await page.getByRole("button", { name: "Add phone number" }).click();
    await expect(field(page, "Phone").nth(1)).toBeFocused();
    await field(page, "Phone").nth(1).fill("+15550200");
    await field(page, "Email").fill("grace@navy.example");
    await addField(page, "Address");
    await field(page, "Address").fill("1 Navy Way");
    await addField(page, "Organization");
    await field(page, "Organization").fill("US Navy");
    await addField(page, "Title");
    await field(page, "Title").fill("Rear Admiral");
    await addField(page, "Note");
    await field(page, "Note").fill("Invented the compiler");
    await page.getByRole("button", { name: "Save" }).click();

    const fullName = "Dr. Grace Brewster Hopper";
    await openContact(page, fullName);
    for (const text of ["+15550100", "+15550200", "grace@navy.example", "1 Navy Way", "US Navy", "Rear Admiral"]) {
      await expect(page.getByText(text).first()).toBeVisible();
    }
    await expect(page.getByText("Invented the compiler")).toBeVisible();

    const saved = await serverCard(account, (c) => c.includes(`FN:${fullName}`));
    expect(saved).toContain("N:Hopper;Grace;Brewster;Dr.;");
    expect(saved).toMatch(/TEL[^:\r\n]*:\+15550100/);
    expect(saved).toMatch(/TEL[^:\r\n]*:\+15550200/);
    expect(saved).toMatch(/EMAIL[^:\r\n]*:grace@navy\.example/);
    expect(saved).toMatch(/ADR[^:\r\n]*:1 Navy Way/);
    expect(saved).toContain("ORG:US Navy");
    expect(saved).toContain("TITLE:Rear Admiral");
    expect(saved).toContain("NOTE:Invented the compiler");
  });

  test("builds the full name without extra spaces", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New contact" }).click();
    await field(page, "First name").fill("Ada");
    await field(page, "Last name").fill("Lovelace");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(contactList(page).getByText("Ada Lovelace")).toBeVisible();
    await serverCard(account, (c) => /^FN:Ada Lovelace\r?$/m.test(c));
  });

  test("cancelling a new contact discards it", async ({ page, account }) => {
    await seedContacts(account);
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New contact" }).click();
    await field(page, "First name").fill("Discarded");
    await page.getByRole("button", { name: "Cancel" }).click();
    await discardChanges(page);

    await expect(page.getByRole("button", { name: "New contact" })).toBeVisible();
    await expect(contactList(page).getByText("Alice Smith")).toBeVisible();
    await expect(contactList(page).getByText("Discarded")).toHaveCount(0);
    expect((await serverCards(account)).some((c) => c.includes("Discarded"))).toBe(false);
  });

  test("chooses which address book to save to", async ({ page, account }) => {
    await createCollection(account, COL_TYPES.contacts, "Work Contacts");
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith" }));
    await addItem(account, "Work Contacts", "wendy", vcard({ uid: "wendy", fn: "Wendy Work" }));
    await openAddressBook(page, account);

    await expect(contactList(page).getByText("Alice Smith")).toBeVisible();
    await expect(contactList(page).getByText("Wendy Work")).toBeVisible();

    await page.getByRole("button", { name: "New contact" }).click();
    await savingTo(page).click();
    await page.getByRole("option", { name: "Work Contacts" }).click();
    await expect(savingTo(page)).toContainText("Work Contacts");
    await field(page, "First name").fill("Walter");
    await field(page, "Last name").fill("Office");
    await page.getByRole("button", { name: "Save" }).click();

    await openContact(page, "Walter Office");
    await serverCard(account, (c) => /^FN:Walter\s+Office\r?$/m.test(c), "Work Contacts");
    expect((await serverCards(account, CONTACTS)).some((c) => c.includes("Walter"))).toBe(false);

    await page.getByRole("button", { name: "Edit" }).click();
    await expect(savingTo(page)).toBeDisabled();
    await expect(savingTo(page)).toContainText("Work Contacts");
  });
});

test.describe("editing contacts", () => {
  test("edits an existing contact", async ({ page, account }) => {
    await addItem(
      account,
      CONTACTS,
      "alice",
      vcard({ uid: "alice", fn: "Alice Smith", email: "alice@example.com", tel: "+15550001", org: "Acme" })
    );
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "Edit" }).click();

    await expect(page.getByRole("heading", { name: "Edit Contact" })).toBeVisible();
    await expect(field(page, "First name")).toHaveValue("Alice");
    await expect(field(page, "Last name")).toHaveValue("Smith");
    await expect(field(page, "Email")).toHaveValue("alice@example.com");
    await expect(field(page, "Phone")).toHaveValue("+15550001");
    await expect(field(page, "Organization")).toHaveValue("Acme");

    await field(page, "Last name").fill("Johnson");
    await page.getByRole("button", { name: "Add phone number" }).click();
    await field(page, "Phone").nth(1).fill("+15550002");
    await field(page, "Email").fill("");
    await field(page, "Organization").fill("Globex");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("heading", { name: "Alice Johnson", exact: true })).toBeVisible();
    await expect(page.getByText("+15550001")).toBeVisible();
    await expect(page.getByText("+15550002")).toBeVisible();
    await expect(page.getByText("Globex")).toBeVisible();
    await expect(page.getByText("alice@example.com")).toHaveCount(0);

    await expect.poll(async () => (await serverCards(account)).filter((c) => c.includes("UID:alice")).length).toBe(1);
    const saved = await serverCard(account, (c) => /^FN:Alice\s+Johnson\r?$/m.test(c));
    expect(saved).toContain("UID:alice");
    expect(saved).toMatch(/TEL[^:\r\n]*:\+15550001/);
    expect(saved).toMatch(/TEL[^:\r\n]*:\+15550002/);
    expect(saved).toContain("ORG:Globex");
    expect(saved).not.toContain("alice@example.com");
  });

  test("cancelling an edit keeps the contact unchanged", async ({ page, account }) => {
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith", org: "Acme" }));
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "Edit" }).click();
    await field(page, "First name").fill("Changed");
    await field(page, "Organization").fill("Changed Org");
    await page.getByRole("button", { name: "Cancel" }).click();
    await discardChanges(page);

    await expect(page.getByRole("heading", { name: "Alice Smith", exact: true })).toBeVisible();
    await expect(page.getByText("Acme")).toBeVisible();
    await expect(page.getByText("Changed Org")).toHaveCount(0);
    const cards = await serverCards(account);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toContain("FN:Alice Smith");
    expect(cards[0]).not.toContain("Changed");
  });
});

test.describe("deleting contacts", () => {
  test("asks for confirmation and can be cancelled", async ({ page, account }) => {
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith" }));
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "Delete" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Are you sure you would like to delete this contact?");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Edit Contact" })).toBeVisible();
    expect(await serverCards(account)).toHaveLength(1);
  });

  test("deletes a contact after confirmation", async ({ page, account }) => {
    await seedContacts(account);
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();

    await expect(page.getByRole("button", { name: "New contact" })).toBeVisible();
    await expect(contactList(page).getByText("Bob Jones")).toBeVisible();
    await expect(contactList(page).getByText("Alice Smith")).toHaveCount(0);
    await expect.poll(async () => (await serverCards(account)).some((c) => c.includes("Alice Smith"))).toBe(false);
    expect(await serverCards(account)).toHaveLength(2);
  });
});

test.describe("change history", () => {
  test("lists revisions and shows their raw content", async ({ page, account }) => {
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith" }));
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "Edit" }).click();
    await field(page, "Last name").fill("Cooper");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Alice Cooper", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Change History" }).click();
    await expect(page.getByText("Alice Cooper")).toBeVisible();
    await expect(page.getByText("Alice Smith")).toBeVisible();

    await page.getByText("Alice Smith").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("FN:Alice Smith");
    await expect(dialog).toContainText("UID:alice");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  });
});

test.describe("groups", () => {
  test("creates a group", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New group" }).click();
    await expect(page.getByRole("heading", { name: "New Group" })).toBeVisible();

    const save = page.getByRole("button", { name: "Save" });
    await expect(save).toBeDisabled();
    await field(page, "Name").fill("Friends");
    await expect(save).toBeEnabled();
    await save.click();

    await expect(groupList(page).getByText("Friends", { exact: true })).toBeVisible();
    const saved = await serverCard(account, (c) => c.includes("FN:Friends"));
    expect(saved).toMatch(/KIND:group/i);
  });

  test("rejects a duplicate group name", async ({ page, account }) => {
    await addItem(account, CONTACTS, "friends", groupCard({ uid: "friends", fn: "Friends" }));
    await openAddressBook(page, account);
    await expect(groupList(page).getByText("Friends", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "New group" }).click();
    await field(page, "Name").fill("Friends");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText("Group names must be unique")).toBeVisible();
    await expect(page.getByRole("heading", { name: "New Group" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await discardChanges(page);
    await expect(page.getByRole("heading", { name: "New Group" })).toBeHidden();
    expect((await serverCards(account)).filter((c) => c.includes("FN:Friends"))).toHaveLength(1);
  });

  test("filters the address book by group", async ({ page, account }) => {
    await seedContacts(account);
    await addItem(account, CONTACTS, "work", groupCard({ uid: "work", fn: "Colleagues", members: ["alice", "carol"] }));
    await openAddressBook(page, account);
    const list = contactList(page);

    await groupList(page).getByText("Colleagues", { exact: true }).click();
    await expect(list.getByText("Alice Smith")).toBeVisible();
    await expect(list.getByText("Carol White")).toBeVisible();
    await expect(list.getByText("Bob Jones")).toBeHidden();

    await page.getByRole("textbox", { name: "Search" }).fill("carol");
    await expect(list.getByText("Carol White")).toBeVisible();
    await expect(list.getByText("Alice Smith")).toBeHidden();
    await page.getByRole("textbox", { name: "Search" }).fill("");

    await groupList(page).getByText("All", { exact: true }).click();
    for (const name of ["Alice Smith", "Bob Jones", "Carol White"]) {
      await expect(list.getByText(name)).toBeVisible();
    }
  });

  test("adds a contact to an existing group", async ({ page, account }) => {
    await seedContacts(account);
    await addItem(account, CONTACTS, "friends", groupCard({ uid: "friends", fn: "Friends", members: ["alice"] }));
    await openAddressBook(page, account);
    await openContact(page, "Bob Jones");
    await page.getByRole("button", { name: "Edit" }).click();

    await addField(page, "Groups");
    await page.getByRole("combobox", { name: "Groups" }).click();
    await page.getByRole("option", { name: "Friends" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Bob Jones", exact: true })).toBeVisible();

    const group = await serverCard(account, (c) => c.includes("FN:Friends") && c.includes("urn:uuid:bob"));
    expect(group).toContain("MEMBER:urn:uuid:alice");

    await page.getByRole("tab", { name: "Address Book" }).click();
    await groupList(page).getByText("Friends", { exact: true }).click();
    await expect(contactList(page).getByText("Bob Jones")).toBeVisible();
    await expect(contactList(page).getByText("Alice Smith")).toBeVisible();
    await expect(contactList(page).getByText("Carol White")).toBeHidden();
  });

  test("creates a new group from the contact form", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New contact" }).click();
    await field(page, "First name").fill("Gina");
    await field(page, "Last name").fill("Grouped");
    await addField(page, "Groups");
    const groups = page.getByRole("combobox", { name: "Groups" });
    await groups.click();
    await page.keyboard.type("Climbing");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(groupList(page).getByText("Climbing", { exact: true })).toBeVisible();
    const contact = await serverCard(account, (c) => /^FN:Gina\s+Grouped\r?$/m.test(c));
    const uid = contact.match(/UID:(.+)/)![1].trim();
    const group = await serverCard(account, (c) => c.includes("FN:Climbing"));
    expect(group).toMatch(/KIND:group/i);
    expect(group).toContain(`MEMBER:urn:uuid:${uid}`);

    await groupList(page).getByText("Climbing", { exact: true }).click();
    await expect(contactList(page).getByText("Gina Grouped")).toBeVisible();
  });

  test("removes a contact from a group", async ({ page, account }) => {
    await seedContacts(account);
    await addItem(
      account,
      CONTACTS,
      "friends",
      groupCard({ uid: "friends", fn: "Friends", members: ["alice", "bob"] })
    );
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "Edit" }).click();

    await page.getByRole("combobox", { name: "Groups" }).click();
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Alice Smith", exact: true })).toBeVisible();

    const group = await serverCard(account, (c) => c.includes("FN:Friends") && !c.includes("urn:uuid:alice"));
    expect(group).toContain("MEMBER:urn:uuid:bob");
  });

  test("reports a failed group update after saving the contact", async ({ page, account }) => {
    await seedContacts(account);
    await addItem(account, CONTACTS, "friends", groupCard({ uid: "friends", fn: "Friends", members: ["alice"] }));
    await openAddressBook(page, account);
    await openContact(page, "Bob Jones");
    await page.getByRole("button", { name: "Edit" }).click();
    await field(page, "Last name").fill("Jonas");
    await addField(page, "Groups");
    await page.getByRole("combobox", { name: "Groups" }).click();
    await page.getByRole("option", { name: "Friends" }).click();
    await page.keyboard.press("Escape");

    let batches = 0;
    await page.route(/\/item\/batch\//, async (route) => {
      batches++;
      if (batches === 1) {
        await route.continue();
      } else {
        await route.fulfill({ status: 500, body: "Simulated failure" });
      }
    });
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("heading", { name: "Bob Jonas", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Errors" }).click();
    await expect(page.getByRole("dialog")).toContainText('Could not update group "Friends"');
    await serverCard(account, (c) => /^FN:Bob Jonas\r?$/m.test(c));
    const group = (await serverCards(account)).find((c) => c.includes("FN:Friends"))!;
    expect(group).not.toContain("urn:uuid:bob");
  });

  test("keeps the form open when saving a contact fails", async ({ page, account }) => {
    await seedContacts(account);
    await openAddressBook(page, account);
    await openContact(page, "Bob Jones");
    await page.getByRole("button", { name: "Edit" }).click();
    await field(page, "Last name").fill("Jonas");

    await page.route(/\/item\/batch\//, (route) => route.fulfill({ status: 500, body: "Simulated failure" }));
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("alert")).toContainText("Could not save the contact");
    await expect(page.getByRole("heading", { name: "Edit Contact" })).toBeVisible();
    await expect(field(page, "Last name")).toHaveValue("Jonas");

    await page.unroute(/\/item\/batch\//);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Bob Jonas", exact: true })).toBeVisible();
    await serverCard(account, (c) => /^FN:Bob Jonas\r?$/m.test(c));
  });

  test("renames and deletes a group", async ({ page, account }) => {
    await seedContacts(account);
    await addItem(account, CONTACTS, "friends", groupCard({ uid: "friends", fn: "Friends", members: ["alice"] }));
    await openAddressBook(page, account);

    await groupList(page).getByText("Friends", { exact: true }).click();
    await page.getByRole("button", { name: "Edit group" }).click();
    await expect(page.getByRole("heading", { name: "Friends", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Edit Group" })).toBeVisible();
    await expect(field(page, "Name")).toHaveValue("Friends");
    await field(page, "Name").fill("Best Friends");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Best Friends", exact: true })).toBeVisible();
    const renamed = await serverCard(account, (c) => c.includes("FN:Best Friends"));
    expect(renamed).toContain("MEMBER:urn:uuid:alice");

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByRole("button", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Are you sure you would like to delete this group?");
    await dialog.getByRole("button", { name: "Delete" }).click();

    await expect(page.getByRole("button", { name: "New contact" })).toBeVisible();
    await expect(groupList(page).getByText("Best Friends")).toHaveCount(0);
    await expect(contactList(page).getByText("Alice Smith")).toBeVisible();
    await expect.poll(async () => (await serverCards(account)).some((c) => c.includes("Friends"))).toBe(false);
    expect(await serverCards(account)).toHaveLength(3);
  });
});

function rawCard(uid: string, fn: string, version: string, ...lines: string[]) {
  return ["BEGIN:VCARD", `VERSION:${version}`, `UID:${uid}`, `FN:${fn}`, ...lines, "END:VCARD"].join("\r\n");
}

function datesSection(page: Page) {
  return page.locator("section", { has: page.getByRole("heading", { name: "Dates", exact: true }) });
}

function dateRow(page: Page, label: string) {
  return datesSection(page).getByRole("listitem").filter({ hasText: label });
}

async function fillDate(page: Page, label: string, date: { month: string; day: string; year: string }) {
  if ((await page.getByRole("combobox", { name: `${label} month` }).count()) === 0) {
    await addField(page, label);
  }
  await page.getByRole("combobox", { name: `${label} month` }).click();
  await page.getByRole("option", { name: date.month, exact: true }).click();
  await field(page, `${label} day`).fill(date.day);
  await field(page, `${label} year`).fill(date.year);
}

function cardLines(card: string) {
  return card.split(/\r?\n/);
}

test.describe("contact dates", () => {
  test("adds a birthday and a year-less anniversary to a new contact", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New contact" }).click();
    await field(page, "First name").fill("Dana");
    await fillDate(page, "Birthday", { month: "January", day: "15", year: "1990" });
    await fillDate(page, "Anniversary", { month: "April", day: "12", year: "" });
    await page.getByRole("button", { name: "Save" }).click();

    await openContact(page, "Dana");
    await expect(dateRow(page, "Birthday")).toContainText("January 15, 1990");
    await expect(dateRow(page, "Anniversary")).toContainText("April 12");
    await expect(dateRow(page, "Anniversary")).not.toContainText(/\d{4}/);

    const saved = cardLines(await serverCard(account, (c) => /^FN:Dana\r?$/m.test(c)));
    expect(saved[1]).toBe("VERSION:4.0");
    expect(saved).toContain("BDAY:19900115");
    expect(saved).toContain("ANNIVERSARY:--0412");
  });

  test("changes and removes dates of an existing contact", async ({ page, account }) => {
    await addItem(
      account,
      CONTACTS,
      "erin",
      rawCard("erin", "Erin", "4.0", "BDAY:19900115", "ANNIVERSARY:20100601", "X-ANNIVERSARY:2010-06-01")
    );
    await openAddressBook(page, account);
    await openContact(page, "Erin");
    await page.getByRole("button", { name: "Edit" }).click();

    await expect(page.getByRole("combobox", { name: "Birthday month" })).toHaveText("January");
    await expect(field(page, "Birthday day")).toHaveValue("15");
    await expect(field(page, "Birthday year")).toHaveValue("1990");
    await field(page, "Birthday day").fill("16");
    await field(page, "Birthday year").fill("1991");
    await page.getByRole("button", { name: "Remove anniversary" }).click();
    await expect(field(page, "Anniversary day")).toHaveValue("");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("heading", { name: "Erin", exact: true })).toBeVisible();
    await expect(dateRow(page, "Birthday")).toContainText("January 16, 1991");
    await expect(dateRow(page, "Anniversary")).toHaveCount(0);
    const saved = await serverCard(account, (c) => c.includes("BDAY:19910116"));
    expect(saved).not.toMatch(/ANNIVERSARY/);
  });

  test("rejects an invalid date", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New contact" }).click();
    await field(page, "First name").fill("Fay");
    await fillDate(page, "Birthday", { month: "February", day: "30", year: "" });
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("alert")).toContainText("Birthday is not a valid date");
    await expect(page.getByRole("heading", { name: "New Contact" })).toBeVisible();

    await field(page, "Birthday day").fill("29");
    await page.getByRole("button", { name: "Save" }).click();
    await openContact(page, "Fay");
    await expect(dateRow(page, "Birthday")).toContainText("February 29");
    await serverCard(account, (c) => cardLines(c).includes("BDAY:--0229"));
  });

  test("keeps year-less dates unchanged when editing something else", async ({ page, account }) => {
    const v3 = ["BDAY;X-APPLE-OMIT-YEAR=1604:1604-03-15", "X-ANNIVERSARY:--0506"];
    const v4 = ["BDAY:--0315", "ANNIVERSARY:--0506"];
    await addItem(account, CONTACTS, "ios", rawCard("ios", "Ivy Phone", "3.0", ...v3));
    await addItem(account, CONTACTS, "v4", rawCard("v4", "Vera Four", "4.0", ...v4));
    await openAddressBook(page, account);

    // ical.js writes vCard 3 dates in the basic format, which is equally valid.
    const v3Saved = ["BDAY;X-APPLE-OMIT-YEAR=1604;VALUE=DATE:16040315", "X-ANNIVERSARY:--0506"];
    for (const [name, lines] of [
      ["Ivy Phone", v3Saved],
      ["Vera Four", v4],
    ] as const) {
      await openContact(page, name);
      await expect(dateRow(page, "Birthday")).toHaveText(/^March 15\s*Birthday$/);
      await expect(dateRow(page, "Anniversary")).toHaveText(/^May 6\s*Anniversary$/);
      await page.getByRole("button", { name: "Edit" }).click();
      await expect(page.getByRole("combobox", { name: "Birthday month" })).toHaveText("March");
      await expect(field(page, "Birthday day")).toHaveValue("15");
      await expect(field(page, "Birthday year")).toHaveValue("");
      await addField(page, "Organization");
      await field(page, "Organization").fill(`${name} Inc`);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText(`${name} Inc`)).toBeVisible();

      const saved = cardLines(await serverCard(account, (c) => c.includes(`ORG:${name} Inc`)));
      for (const line of lines) {
        expect(saved).toContain(line);
      }
      await page.getByRole("tab", { name: "Address Book" }).click();
    }
  });

  test("edits a year-less birthday of a vCard 3 contact in the iOS format", async ({ page, account }) => {
    await addItem(
      account,
      CONTACTS,
      "ios",
      rawCard("ios", "Ivy Phone", "3.0", "BDAY;X-APPLE-OMIT-YEAR=1604:1604-03-15")
    );
    await openAddressBook(page, account);
    await openContact(page, "Ivy Phone");
    await page.getByRole("button", { name: "Edit" }).click();
    await field(page, "Birthday day").fill("16");
    await fillDate(page, "Anniversary", { month: "June", day: "1", year: "2010" });
    await page.getByRole("button", { name: "Save" }).click();

    await expect(dateRow(page, "Birthday")).toHaveText(/^March 16\s*Birthday$/);
    const saved = cardLines(await serverCard(account, (c) => c.includes("16040316")));
    expect(saved[1]).toBe("VERSION:3.0");
    expect(saved).toContain("BDAY;X-APPLE-OMIT-YEAR=1604;VALUE=DATE:16040316");
    expect(saved).toContain("X-ANNIVERSARY:2010-06-01");
  });

  test("shows Apple custom dates with their labels and keeps them on save", async ({ page, account }) => {
    await addItem(
      account,
      CONTACTS,
      "ios",
      rawCard(
        "ios",
        "Ivy Phone",
        "3.0",
        "item1.X-ABDATE;type=pref:2010-06-01",
        "item1.X-ABLabel:_$!<Anniversary>!$_",
        "item2.X-ABDATE;X-APPLE-OMIT-YEAR=1604:1604-03-04",
        "item2.X-ABLabel:Wedding",
        "item3.URL;type=pref:https://ivy.example",
        "item3.X-ABLabel:_$!<HomePage>!$_"
      )
    );
    await openAddressBook(page, account);
    await openContact(page, "Ivy Phone");

    await expect(dateRow(page, "Anniversary")).toHaveText(/^June 1, 2010\s*Anniversary$/);
    await expect(dateRow(page, "Wedding")).toHaveText(/^March 4\s*Wedding$/);
    await expect(page.getByText("x-abdate")).toHaveCount(0);
    await expect(page.getByText("Wedding")).toHaveCount(1);
    await expect(page.getByText("https://ivy.example")).toBeVisible();

    await page.getByRole("button", { name: "Edit" }).click();
    await field(page, "Last name").fill("Phoneson");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Ivy Phoneson", exact: true })).toBeVisible();
    await expect(dateRow(page, "Wedding")).toHaveText(/^March 4\s*Wedding$/);

    const saved = cardLines(await serverCard(account, (c) => /^FN:Ivy Phoneson\r?$/m.test(c))).map((x) =>
      x.toLowerCase()
    );
    for (const line of [
      "item1.x-abdate;type=pref:2010-06-01",
      "item1.x-ablabel:_$!<anniversary>!$_",
      "item2.x-abdate;x-apple-omit-year=1604:1604-03-04",
      "item2.x-ablabel:wedding",
      "item3.url;type=pref:https://ivy.example",
      "item3.x-ablabel:_$!<homepage>!$_",
    ]) {
      expect(saved).toContain(line);
    }
  });

  // https://github.com/etesync/etesync-web/issues/231
  test("shows anniversaries synced from iOS and Android", async ({ page, account }) => {
    const cards: [string, string, string, RegExp][] = [
      ["4.0", "ANNIVERSARY:16090125", "Issue Card", /^January 25, 1609\s*Anniversary$/],
      ["4.0", "ANNIVERSARY:--0125", "Year Less", /^January 25\s*Anniversary$/],
      ["4.0", "ANNIVERSARY;VALUE=text:Summer of 2010", "Text Value", /^Summer of 2010\s*Anniversary$/],
      ["3.0", "ANNIVERSARY:2010-05-06", "Three Date", /^May 6, 2010\s*Anniversary$/],
      ["3.0", "ANNIVERSARY:--0506", "Three Yearless", /^May 6\s*Anniversary$/],
      ["3.0", "X-ANNIVERSARY:2010-05-06", "Three X", /^May 6, 2010\s*Anniversary$/],
      ["3.0", "X-ANNIVERSARY;VALUE=text:circa 2010", "Three Text", /^circa 2010\s*Anniversary$/],
      ["4.0", "X-ANNIVERSARY:20100506", "Four X", /^May 6, 2010\s*Anniversary$/],
    ];
    for (const [idx, [version, line, name]] of cards.entries()) {
      await addItem(
        account,
        CONTACTS,
        `c${idx}`,
        rawCard(`c${idx}`, name, version, "PRODID;VALUE=TEXT:-//iCal.js EteSync iOS", line, "BDAY:20211109")
      );
    }
    await openAddressBook(page, account);

    for (const [, , name, expected] of cards) {
      await openContact(page, name);
      await expect(dateRow(page, "Anniversary")).toHaveText(expected);
      await expect(dateRow(page, "Birthday")).toContainText("November 9, 2021");
      await page.getByRole("button", { name: "Edit" }).click();
      await expect(page.getByRole("heading", { name: "Edit Contact" })).toBeVisible();
      await page.getByRole("button", { name: "Cancel" }).click();
      await page.getByRole("tab", { name: "Address Book" }).click();
    }
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
  });

  test("keeps a text anniversary unless it's edited", async ({ page, account }) => {
    await addItem(account, CONTACTS, "t", rawCard("t", "Tess", "4.0", "ANNIVERSARY;VALUE=text:Summer of 2010"));
    await openAddressBook(page, account);
    await openContact(page, "Tess");
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByText("Currently stored as “Summer of 2010”.")).toBeVisible();
    await addField(page, "Organization");
    await field(page, "Organization").fill("Keep Co");
    await page.getByRole("button", { name: "Save" }).click();
    const saved = cardLines(await serverCard(account, (c) => c.includes("ORG:Keep Co")));
    expect(saved).toContain("ANNIVERSARY;VALUE=TEXT:Summer of 2010");
  });
});

test.describe("two-pane layout", () => {
  test("shows the selected contact next to the list and edits it in place", async ({ page, account }) => {
    await seedContacts(account);
    await openAddressBook(page, account);
    await expect(page.getByText("No contact selected")).toBeVisible();

    await openContact(page, "Alice Smith");
    const list = contactList(page);
    await expect(list).toBeVisible();
    await expect(list.getByRole("button", { name: "Alice Smith" })).toHaveAttribute("aria-current", "true");
    await expect(panel(page)).toContainText("alice@example.com");

    await list.getByText("Bob Jones").click();
    await expect(page.getByRole("heading", { name: "Bob Jones", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/pim\/contacts\/[^/]+$/);

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Edit Contact" })).toBeVisible();
    await expect(list).toBeVisible();
    await field(page, "Last name").fill("Jonas");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Bob Jonas", exact: true })).toBeVisible();
    await expect(list.getByText("Bob Jonas")).toBeVisible();
    await serverCard(account, (c) => /^FN:Bob Jonas\r?$/m.test(c));

    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByText("No contact selected")).toBeVisible();
    await expect(page).toHaveURL(/\/pim\/contacts$/);
  });

  test("opens contact routes directly", async ({ page, account }) => {
    await seedContacts(account);
    await addItem(account, CONTACTS, "friends", groupCard({ uid: "friends", fn: "Friends", members: ["alice"] }));
    await openAddressBook(page, account);
    const alice = encodeURIComponent(await navigationUid(account, "alice"));
    const friends = encodeURIComponent(await navigationUid(account, "friends"));

    await page.goto(`/pim/contacts/${alice}`);
    await expect(page.getByRole("heading", { name: "Alice Smith", exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(contactList(page).getByText("Bob Jones")).toBeVisible();

    await page.goto(`/pim/contacts/${alice}/edit/contact`);
    await expect(page.getByRole("heading", { name: "Edit Contact" })).toBeVisible({ timeout: 30_000 });
    await expect(field(page, "First name")).toHaveValue("Alice");

    await page.goto(`/pim/contacts/${friends}`);
    await expect(page.getByRole("heading", { name: "Friends", exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(panel(page)).toContainText("Alice Smith");

    await page.goto(`/pim/contacts/${friends}/edit/group`);
    await expect(page.getByRole("heading", { name: "Edit Group" })).toBeVisible({ timeout: 30_000 });

    await page.goto("/pim/contacts/new/contact");
    await expect(page.getByRole("heading", { name: "New Contact" })).toBeVisible({ timeout: 30_000 });

    await page.goto("/pim/contacts/new/group");
    await expect(page.getByRole("heading", { name: "New Group" })).toBeVisible({ timeout: 30_000 });
    await expect(contactList(page)).toBeVisible();
  });

  test("asks before discarding unsaved changes", async ({ page, account }) => {
    await seedContacts(account);
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await field(page, "Last name").fill("Changed");
    await expect(page.getByText("Unsaved changes")).toBeVisible();

    await contactList(page).getByText("Bob Jones").click();
    const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(field(page, "Last name")).toHaveValue("Changed");

    await page.getByRole("button", { name: "Close" }).click();
    await discardChanges(page);
    await expect(page.getByRole("heading", { name: "Alice Smith", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await contactList(page).getByText("Bob Jones").click();
    await expect(page.getByRole("heading", { name: "Bob Jones", exact: true })).toBeVisible();
    await expect(dialog).toBeHidden();
    expect((await serverCards(account)).some((c) => c.includes("Changed"))).toBe(false);
  });

  test("uses a single column on phones", async ({ page, account }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedContacts(account);
    await openAddressBook(page, account);
    await expect(page.getByText("No contact selected")).toBeHidden();

    await openContact(page, "Carol White");
    await expect(contactList(page)).toBeHidden();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(contactList(page).getByText("Carol White")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Carol White" })).toBeHidden();

    await page.getByRole("button", { name: "New contact" }).click();
    await expect(page.getByRole("heading", { name: "New Contact" })).toBeVisible();
    await expect(contactList(page)).toBeHidden();
  });
});

async function makeImage(page: Page, type: "image/png" | "image/jpeg", color = "#2563eb", width = 400, height = 300) {
  return page.evaluate(
    ({ type, color, width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(width / 4, height / 4, width / 2, height / 2);
      return canvas.toDataURL(type).split(",")[1];
    },
    { type, color, width, height }
  );
}

function unfold(card: string) {
  return card.replace(/\r?\n[ \t]/g, "");
}

function photoLine(card: string) {
  return cardLines(unfold(card)).find((line) => /^PHOTO[;:]/i.test(line));
}

function jpegSize(base64: string) {
  const buf = Buffer.from(base64, "base64");
  expect(buf.subarray(0, 2).toString("hex")).toBe("ffd8");
  for (let i = 2; i < buf.length; ) {
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xc2) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error("No JPEG frame header");
}

async function choosePhoto(page: Page, button: string, base64: string, name = "photo.png") {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button }).click();
  await (await chooser).setFiles({ name, mimeType: "image/png", buffer: Buffer.from(base64, "base64") });
  const dialog = page.getByRole("dialog", { name: "Crop photo" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("contact photos", () => {
  test("shows vCard 3, vCard 4 and URL photos, falling back to initials", async ({ page, account }) => {
    await page.goto("about:blank");
    const jpeg = await makeImage(page, "image/jpeg");
    const png = await makeImage(page, "image/png");
    await page.route("https://photos.example/pat.png", (route) =>
      route.fulfill({ contentType: "image/png", body: Buffer.from(png, "base64") })
    );
    await addItem(account, CONTACTS, "v3", rawCard("v3", "Tara Three", "3.0", `PHOTO;ENCODING=b;TYPE=JPEG:${jpeg}`));
    await addItem(account, CONTACTS, "v4", rawCard("v4", "Fiona Four", "4.0", `PHOTO:data:image/jpeg;base64,${jpeg}`));
    await addItem(account, CONTACTS, "url", rawCard("url", "Pat Url", "4.0", "PHOTO:https://photos.example/pat.png"));
    await addItem(account, CONTACTS, "none", rawCard("none", "Nora None", "4.0"));
    await openAddressBook(page, account);

    const row = (name: string) => contactList(page).getByRole("listitem").filter({ hasText: name });
    await expect(row("Tara Three").locator("img")).toHaveAttribute("src", `data:image/jpeg;base64,${jpeg}`);
    await expect(row("Fiona Four").locator("img")).toHaveAttribute("src", `data:image/jpeg;base64,${jpeg}`);
    await expect(row("Pat Url").locator("img")).toHaveAttribute("src", "https://photos.example/pat.png");
    await expect(row("Nora None").locator("img")).toHaveCount(0);
    await expect(row("Nora None")).toContainText("NN");
    await expect
      .poll(() =>
        row("Fiona Four")
          .locator("img")
          .evaluate((img: HTMLImageElement) => img.naturalWidth)
      )
      .toBeGreaterThan(0);

    await openContact(page, "Tara Three");
    await expect(panel(page).locator("img").first()).toHaveAttribute("src", `data:image/jpeg;base64,${jpeg}`);
  });

  test("adds a cropped photo to a new contact", async ({ page, account }) => {
    await openAddressBook(page, account);
    const png = await makeImage(page, "image/png", "#2563eb", 800, 500);
    await page.getByRole("button", { name: "New contact" }).click();
    await field(page, "First name").fill("Phoebe");

    const dialog = await choosePhoto(page, "Add photo", png);
    await dialog.getByRole("slider", { name: "Zoom" }).fill("2");
    const area = dialog.getByRole("button", { name: /Photo crop area/ });
    await area.focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Shift+ArrowUp");
    await dialog.getByRole("button", { name: "Use photo" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("heading", { name: "Phoebe", exact: true })).toBeVisible();
    await expect(panel(page).locator("img").first()).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
    await expect(contactList(page).getByRole("listitem").filter({ hasText: "Phoebe" }).locator("img")).toBeVisible();

    const saved = await serverCard(account, (c) => /^FN:Phoebe\r?$/m.test(c));
    const line = photoLine(saved)!;
    expect(line).toMatch(/^PHOTO:data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);
    expect(jpegSize(line.split(",")[1])).toEqual({ width: 256, height: 256 });
  });

  test("adds, replaces and removes the photo of a vCard 3 contact", async ({ page, account }) => {
    await addItem(account, CONTACTS, "ios", rawCard("ios", "Ivy Phone", "3.0", "TEL;TYPE=CELL:+15550001"));
    await openAddressBook(page, account);
    const blue = await makeImage(page, "image/png", "#2563eb");
    const red = await makeImage(page, "image/png", "#dc2626");

    await openContact(page, "Ivy Phone");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    let dialog = await choosePhoto(page, "Add photo", blue);
    await dialog.getByRole("button", { name: "Use photo" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Ivy Phone", exact: true })).toBeVisible();
    const first = await serverCard(account, (c) => /^PHOTO/m.test(c));
    expect(cardLines(first)[1]).toBe("VERSION:3.0");
    const firstLine = photoLine(first)!;
    expect(firstLine).toMatch(/^PHOTO;ENCODING=b;TYPE=JPEG:[A-Za-z0-9+/=]+$/);
    expect(jpegSize(firstLine.split(":")[1])).toEqual({ width: 256, height: 256 });

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    dialog = await choosePhoto(page, "Change photo", red);
    await dialog.getByRole("button", { name: "Use photo" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    const second = await serverCard(account, (c) => /^PHOTO/m.test(c) && photoLine(c) !== firstLine);
    expect(photoLine(second)).toMatch(/^PHOTO;ENCODING=b;TYPE=JPEG:/);

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByRole("button", { name: "Remove photo" }).click();
    await expect(page.getByRole("button", { name: "Add photo" })).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    const removed = await serverCard(account, (c) => !/^PHOTO/m.test(c));
    expect(removed).toContain("+15550001");
    await expect(panel(page).locator("img")).toHaveCount(0);
  });

  test("cancelling the crop keeps the current photo", async ({ page, account }) => {
    await openAddressBook(page, account);
    const png = await makeImage(page, "image/png");
    await page.getByRole("button", { name: "New contact" }).click();
    const dialog = await choosePhoto(page, "Add photo", png);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Add photo" })).toBeVisible();
    await expect(page.getByText("Unsaved changes")).toBeHidden();
  });

  // https://github.com/etesync/etesync-web/issues/232
  test("keeps photos intact when editing something else", async ({ page, account }) => {
    await page.goto("about:blank");
    const jpeg = await makeImage(page, "image/jpeg");
    const cards = [
      ["three", "Tara Three", "3.0", `PHOTO;ENCODING=b;TYPE=JPEG:${jpeg}`, `PHOTO;ENCODING=b;TYPE=JPEG:${jpeg}`],
      ["four", "Fiona Four", "4.0", `PHOTO:data:image/jpeg;base64,${jpeg}`, `PHOTO:data:image/jpeg;base64,${jpeg}`],
      // Written by earlier versions of this app, which escaped the comma.
      ["old", "Olga Old", "4.0", `PHOTO:data:image/jpeg;base64\\,${jpeg}`, `PHOTO:data:image/jpeg;base64,${jpeg}`],
    ];
    for (const [uid, fn, version, line] of cards) {
      await addItem(account, CONTACTS, uid, rawCard(uid, fn, version, line));
    }
    await openAddressBook(page, account);

    for (const [, fn, version, , expected] of cards) {
      await openContact(page, fn);
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await addField(page, "Organization");
      await field(page, "Organization").fill(`${fn} Inc`);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText(`${fn} Inc`)).toBeVisible();
      const saved = await serverCard(account, (c) => c.includes(`ORG:${fn} Inc`));
      expect(cardLines(saved)[1]).toBe(`VERSION:${version}`);
      expect(photoLine(saved)).toBe(expected);
    }
  });
});

async function addItems(account: TestAccount, collectionName: string, cards: [string, string][]) {
  const col = await findCollection(account, collectionName);
  const itemMgr = account.etebase.getCollectionManager().getItemManager(col);
  for (let i = 0; i < cards.length; i += 250) {
    const items: Etebase.Item[] = [];
    for (const [uid, content] of cards.slice(i, i + 250)) {
      items.push(await itemMgr.create({ name: uid, mtime: Date.now() }, content));
    }
    for (let attempt = 1; ; attempt++) {
      try {
        await itemMgr.batch(items);
        break;
      } catch (e) {
        if (attempt >= 5) {
          throw e;
        }
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    }
  }
}

test.describe("A-Z list", () => {
  test("files contacts under letter headers", async ({ page, account }) => {
    for (const [uid, fn] of [
      ["zed", "Zed Zulu"],
      ["emile", "Émile Zola"],
      ["pizza", "123 Pizza"],
      ["bob", "bob Jones"],
      ["alice", "Alice Smith"],
      ["eve", "Eve Adams"],
    ]) {
      await addItem(account, CONTACTS, uid, vcard({ uid, fn }));
    }
    await openAddressBook(page, account);
    const list = contactList(page);
    await expect(list.getByRole("heading")).toHaveText(["A", "B", "E", "Z", "#"]);
    await expect(list.getByRole("button")).toHaveText([
      /Alice Smith/,
      /bob Jones/,
      /Émile Zola/,
      /Eve Adams/,
      /Zed Zulu/,
      /123 Pizza/,
    ]);
    await expect(page.getByRole("button", { name: "Jump to C" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Jump to E" })).toBeEnabled();
  });

  test("jumps to a letter and keeps its header in view, even with thousands of contacts", async ({ page, account }) => {
    test.setTimeout(240_000);
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const cards: [string, string][] = [];
    for (let i = 0; i < 2000; i++) {
      const uid = `bulk${i}`;
      const fn = `${letters[i % 26]}${String(i).padStart(4, "0")} Person`;
      cards.push([uid, vcard({ uid, fn, tel: `+1555${String(i).padStart(7, "0")}` })]);
    }
    await addItems(account, CONTACTS, cards);
    await login(page, account);
    await page.getByRole("tab", { name: "Address Book" }).click({ timeout: 120_000 });
    const list = contactList(page);
    await expect(list.getByText("A0000 Person", { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(groupList(page).getByRole("button", { name: /^All/ })).toContainText("2000");
    expect(await list.getByRole("listitem").count()).toBeLessThan(60);

    await page.getByRole("button", { name: "Jump to M" }).click();
    const mHeader = list.getByRole("heading", { name: "M", exact: true });
    await expect(mHeader).toBeVisible();
    await expect(list.getByText("M0012 Person", { exact: true })).toBeVisible();
    await expect(list.getByText("A0000 Person", { exact: true })).toHaveCount(0);

    const scroller = list.locator("..");
    await scroller.evaluate((el) => el.scrollBy(0, 400));
    await expect(list.getByText("M0012 Person", { exact: true })).not.toBeInViewport();
    const listTop = (await scroller.boundingBox())!.y;
    await expect.poll(async () => Math.abs((await mHeader.boundingBox())!.y - listTop)).toBeLessThan(2);
    expect(await list.getByRole("listitem").count()).toBeLessThan(60);

    await page.getByRole("button", { name: "Jump to Z" }).focus();
    await page.keyboard.press("Enter");
    await expect(list.getByText("Z0025 Person", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Jump to other" })).toBeDisabled();

    await list.getByText("Z0025 Person", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "Z0025 Person", exact: true })).toBeVisible();
  });
});

test.describe("quick actions", () => {
  test("links phone numbers, emails, addresses and websites", async ({ page, account }) => {
    await addItem(
      account,
      CONTACTS,
      "jane",
      rawCard(
        "jane",
        "Jane Doe",
        "4.0",
        "TEL;TYPE=cell:+1 (555) 123-4567",
        "EMAIL;TYPE=work:jane@work.example",
        "ADR;TYPE=home:;;1 Main St;Springfield;;12345;USA",
        "URL:https://jane.example/blog"
      )
    );
    await openAddressBook(page, account);
    await openContact(page, "Jane Doe");
    const details = panel(page);

    await expect(details.getByRole("link", { name: "+1 (555) 123-4567", exact: true })).toHaveAttribute(
      "href",
      "tel:+15551234567"
    );
    await expect(details.getByRole("link", { name: "Call +1 (555) 123-4567" })).toHaveAttribute(
      "href",
      "tel:+15551234567"
    );
    await expect(details.getByRole("link", { name: "Email jane@work.example" })).toHaveAttribute(
      "href",
      "mailto:jane@work.example"
    );
    const map = details.getByRole("link", { name: "Show 1 Main St, Springfield, 12345, USA on a map" });
    await expect(map).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/search?query=1%20Main%20St%2C%20Springfield%2C%2012345%2C%20USA"
    );
    await expect(map).toHaveAttribute("target", "_blank");
    const site = details.getByRole("link", { name: "https://jane.example/blog", exact: true });
    await expect(site).toHaveAttribute("href", "https://jane.example/blog");
    await expect(site).toHaveAttribute("target", "_blank");
    await expect(details.getByText("url", { exact: true })).toHaveCount(0);
  });

  test("copies values to the clipboard with a confirmation", async ({ page, account }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await addItem(
      account,
      CONTACTS,
      "jane",
      rawCard("jane", "Jane Doe", "4.0", "TEL;TYPE=cell:+15551234567", "EMAIL;TYPE=work:jane@work.example")
    );
    await openAddressBook(page, account);
    await openContact(page, "Jane Doe");
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

    await panel(page).getByRole("button", { name: "Copy phone number" }).click();
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Copied to clipboard" });
    await expect(toast).toBeVisible();
    await expect(toast).toContainText("+15551234567");
    expect(await clipboard()).toBe("+15551234567");

    await panel(page).getByRole("button", { name: "Copy email address" }).focus();
    await page.keyboard.press("Enter");
    await expect.poll(clipboard).toBe("jane@work.example");
  });
});

test.describe("search", () => {
  test("matches names, phone numbers, emails, organizations and notes, highlighting the match", async ({
    page,
    account,
  }) => {
    await addItem(
      account,
      CONTACTS,
      "alice",
      vcard({ uid: "alice", fn: "Alice Smith", email: "alice@wonder.example" })
    );
    await addItem(account, CONTACTS, "bob", vcard({ uid: "bob", fn: "Bob Jones", tel: "+1 (555) 000-1234" }));
    await addItem(account, CONTACTS, "carol", vcard({ uid: "carol", fn: "Carol White", org: "Initech" }));
    await addItem(account, CONTACTS, "dave", vcard({ uid: "dave", fn: "Dave Brown", note: "Climbing buddy" }));
    await openAddressBook(page, account);
    const list = contactList(page);
    const search = page.getByRole("textbox", { name: "Search" });
    const rows = list.getByRole("button");

    async function expectOnly(query: string, name: string, secondary: string | undefined, mark: string) {
      await search.fill(query);
      await expect(rows).toHaveCount(1);
      const row = rows.first();
      await expect(row).toContainText(name);
      if (secondary) {
        await expect(row).toContainText(secondary);
      }
      await expect(row.locator("mark")).toHaveText(mark);
    }

    await expectOnly("smi", "Alice Smith", undefined, "Smi");
    await expectOnly("5550001234", "Bob Jones", "Phone: +1 (555) 000-1234", "555) 000-1234");
    await expectOnly("000 12", "Bob Jones", "Phone:", "000-12");
    await expectOnly("WONDER", "Alice Smith", "Email: alice@wonder.example", "wonder");
    await expectOnly("initech", "Carol White", "Organization: Initech", "Initech");
    await expectOnly("climbing", "Dave Brown", "Note: Climbing buddy", "Climbing");

    await search.fill("ro");
    await expect(rows).toHaveText([/Carol White/, /Dave Brown/]);
    await search.press("Escape");
    await expect(rows).toHaveCount(4);
    await expect(list.locator("mark")).toHaveCount(0);
  });
});

function checkbox(page: Page, name: string) {
  return contactList(page).getByRole("checkbox", { name: `Select ${name}` });
}

async function seedFive(account: TestAccount) {
  for (const [uid, fn] of [
    ["alice", "Alice Smith"],
    ["bob", "Bob Jones"],
    ["carol", "Carol White"],
    ["dave", "Dave Brown"],
    ["erin", "Erin Green"],
  ]) {
    await addItem(account, CONTACTS, uid, vcard({ uid, fn }));
  }
}

test.describe("multi-select", () => {
  test("shows checkboxes on hover, selects ranges with shift-click and deletes after confirmation", async ({
    page,
    account,
  }) => {
    await seedFive(account);
    await openAddressBook(page, account);
    const list = contactList(page);

    await expect(checkbox(page, "Bob Jones")).toBeHidden();
    await list.getByRole("button", { name: "Bob Jones" }).hover();
    await expect(checkbox(page, "Bob Jones")).toBeVisible();
    await checkbox(page, "Bob Jones").click();
    await expect(checkbox(page, "Bob Jones")).toBeChecked();
    await expect(checkbox(page, "Erin Green")).toBeVisible();
    const bar = page.getByRole("toolbar", { name: "Selected contacts" });
    await expect(bar).toContainText("1 selected");

    await checkbox(page, "Dave Brown").click({ modifiers: ["Shift"] });
    for (const name of ["Bob Jones", "Carol White", "Dave Brown"]) {
      await expect(checkbox(page, name)).toBeChecked();
    }
    await expect(checkbox(page, "Alice Smith")).not.toBeChecked();
    await expect(bar).toContainText("3 selected");

    await checkbox(page, "Carol White").focus();
    await page.keyboard.press("Space");
    await expect(checkbox(page, "Carol White")).not.toBeChecked();
    await expect(bar).toContainText("2 selected");

    await bar.getByRole("button", { name: "Delete selected" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete 2 contacts?" });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await serverCards(account)).toHaveLength(5);

    await bar.getByRole("button", { name: "Delete selected" }).click();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Deleted 2 contacts" })).toBeVisible();
    await expect(bar).toBeHidden();
    await expect(list.getByRole("button")).toHaveText([/Alice Smith/, /Carol White/, /Erin Green/]);
    await expect
      .poll(async () => (await serverCards(account)).map((c) => c.match(/^FN:(.*)$/m)![1].trim()).sort())
      .toEqual(["Alice Smith", "Carol White", "Erin Green"]);
  });

  test("selects all visible contacts and clears the selection", async ({ page, account }) => {
    await seedFive(account);
    await openAddressBook(page, account);
    await page.getByRole("textbox", { name: "Search" }).fill("r");
    await contactList(page).getByRole("button", { name: "Carol White" }).hover();
    await checkbox(page, "Carol White").click();
    const bar = page.getByRole("toolbar", { name: "Selected contacts" });
    await bar.getByRole("button", { name: "Select all" }).click();
    await expect(bar).toContainText("3 selected");
    for (const name of ["Carol White", "Dave Brown", "Erin Green"]) {
      await expect(checkbox(page, name)).toBeChecked();
    }
    await bar.getByRole("button", { name: "Clear selection" }).click();
    await expect(bar).toBeHidden();
    await expect(page.getByRole("textbox", { name: "Search" })).toHaveValue("r");
    await expect(checkbox(page, "Carol White")).toBeHidden();
  });

  test("adds the selection to a group, skipping contacts from other address books", async ({ page, account }) => {
    await seedFive(account);
    await addItem(account, CONTACTS, "friends", groupCard({ uid: "friends", fn: "Friends", members: ["alice"] }));
    await createCollection(account, COL_TYPES.contacts, "Work Contacts");
    await addItem(account, "Work Contacts", "wendy", vcard({ uid: "wendy", fn: "Wendy Work" }));
    await openAddressBook(page, account);

    await contactList(page).getByRole("button", { name: "Alice Smith" }).hover();
    await checkbox(page, "Alice Smith").click();
    await checkbox(page, "Carol White").click({ modifiers: ["Shift"] });
    await checkbox(page, "Wendy Work").click();
    const bar = page.getByRole("toolbar", { name: "Selected contacts" });
    await expect(bar).toContainText("4 selected");

    await bar.getByRole("button", { name: "Add to group" }).click();
    await page.getByRole("menuitem", { name: "Friends (My Contacts)" }).click();
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Added 2 contacts to Friends" });
    await expect(toast).toBeVisible();
    await expect(toast).toContainText("1 contact already in it");
    await expect(toast).toContainText("1 contact in other address books can't join it");
    await expect(bar).toBeHidden();

    const group = await serverCard(account, (c) => c.includes("FN:Friends") && c.includes("urn:uuid:carol"));
    for (const uid of ["alice", "bob", "carol"]) {
      expect(group.match(new RegExp(`MEMBER:urn:uuid:${uid}\\r?$`, "gm"))).toHaveLength(1);
    }
    expect(group).not.toContain("wendy");
    await groupList(page).getByText("Friends", { exact: true }).click();
    await expect(contactList(page).getByRole("button")).toHaveText([/Alice Smith/, /Bob Jones/, /Carol White/]);
  });
});

test.describe("multi-select on touch screens", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("starts selecting by tapping an avatar", async ({ page, account }) => {
    await seedFive(account);
    await openAddressBook(page, account);
    const row = contactList(page).getByRole("listitem").filter({ hasText: "Bob Jones" });
    await row.getByText("BJ", { exact: true }).tap();
    await expect(checkbox(page, "Bob Jones")).toBeChecked();
    await expect(page.getByRole("toolbar", { name: "Selected contacts" })).toContainText("1 selected");
    await expect(page.getByRole("heading", { name: "Bob Jones" })).toBeHidden();
    await checkbox(page, "Dave Brown").tap();
    await expect(page.getByRole("toolbar", { name: "Selected contacts" })).toContainText("2 selected");
  });
});

async function download(page: Page, action: () => Promise<void>) {
  const pending = page.waitForEvent("download");
  await action();
  const file = await pending;
  const fs = await import("node:fs/promises");
  return { name: file.suggestedFilename(), content: await fs.readFile((await file.path())!, "utf8") };
}

function uids(vcf: string) {
  return Array.from(unfold(vcf).matchAll(/^UID:(.*)\r$/gm), (m) => m[1]).sort();
}

// https://github.com/etesync/etesync-web/issues/220
test.describe("vCard export", () => {
  test("exports a single contact from its panel", async ({ page, account }) => {
    const photo = "/9j/4AAQSkZJRgABAQ".padEnd(300, "A");
    await addItem(
      account,
      CONTACTS,
      "tara",
      rawCard("tara", "Tara Three", "3.0", "TEL;TYPE=CELL:+15550001", `PHOTO;ENCODING=b;TYPE=JPEG:${photo}`)
    );
    await addItem(account, CONTACTS, "bob", vcard({ uid: "bob", fn: "Bob Jones" }));
    await openAddressBook(page, account);
    await openContact(page, "Tara Three");

    const file = await download(page, async () => {
      await page.getByRole("button", { name: "More actions" }).click();
      await page.getByRole("menuitem", { name: "Export as vCard" }).click();
    });
    expect(file.name).toBe("Tara Three.vcf");
    expect(file.content.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(file.content.endsWith("END:VCARD\r\n")).toBe(true);
    expect(file.content.match(/BEGIN:VCARD/g)).toHaveLength(1);
    expect(file.content).toContain("FN:Tara Three\r\n");
    expect(file.content).toContain("TEL;TYPE=CELL:+15550001\r\n");
    expect(photoLine(file.content)).toBe(`PHOTO;ENCODING=b;TYPE=JPEG:${photo}`);
  });

  test("exports the selected contacts", async ({ page, account }) => {
    await seedFive(account);
    await openAddressBook(page, account);
    await contactList(page).getByRole("button", { name: "Bob Jones" }).hover();
    await checkbox(page, "Bob Jones").click();
    await checkbox(page, "Dave Brown").click();
    const file = await download(page, () =>
      page.getByRole("toolbar", { name: "Selected contacts" }).getByRole("button", { name: "Export selected" }).click()
    );
    expect(file.name).toBe("Contacts.vcf");
    expect(file.content.match(/BEGIN:VCARD\r\n/g)).toHaveLength(2);
    expect(file.content.match(/END:VCARD\r\n/g)).toHaveLength(2);
    expect(uids(file.content)).toEqual(["bob", "dave"]);
  });

  test("exports a whole address book, groups included", async ({ page, account }) => {
    await seedContacts(account);
    await addItem(account, CONTACTS, "friends", groupCard({ uid: "friends", fn: "Friends", members: ["alice"] }));
    await createCollection(account, COL_TYPES.contacts, "Work Contacts");
    await addItem(account, "Work Contacts", "wendy", vcard({ uid: "wendy", fn: "Wendy Work" }));
    await openAddressBook(page, account);

    await page.getByRole("button", { name: "Address book options" }).click();
    await expect(page.getByRole("menuitem", { name: /Export My Contacts/ })).toContainText("3");
    const file = await download(page, () => page.getByRole("menuitem", { name: /Export My Contacts/ }).click());
    expect(file.name).toBe("My Contacts.vcf");
    expect(uids(file.content)).toEqual(["alice", "bob", "carol", "friends"]);
    expect(file.content).toContain("MEMBER:urn:uuid:alice");
    const onServer = (await serverCards(account)).map((c) => c.match(/^UID:(.*?)\r?$/m)![1]).sort();
    expect(uids(file.content)).toEqual(onServer);

    await page.getByRole("button", { name: "Address book options" }).click();
    const work = await download(page, () => page.getByRole("menuitem", { name: /Export Work Contacts/ }).click());
    expect(work.name).toBe("Work Contacts.vcf");
    expect(uids(work.content)).toEqual(["wendy"]);
  });
});

test.describe("edit form fields", () => {
  test("a new contact starts with name, phone and email, and adds the rest from a menu", async ({ page, account }) => {
    await openAddressBook(page, account);
    await page.getByRole("button", { name: "New contact" }).click();
    for (const label of ["First name", "Last name", "Phone", "Email"]) {
      await expect(field(page, label)).toBeVisible();
    }
    for (const label of ["Prefix", "Middle name", "Suffix", "Address", "Website", "IMPP", "Organization", "Note"]) {
      await expect(field(page, label)).toHaveCount(0);
    }
    await expect(page.getByRole("combobox", { name: "Birthday month" })).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Groups" })).toHaveCount(0);

    await page.getByRole("button", { name: "Add field" }).click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Phone",
      "Email",
      "Address",
      "Website",
      "Instant messaging",
      "Birthday",
      "Anniversary",
      "Organization",
      "Title",
      "Note",
      "Groups",
      "Prefix",
      "Middle name",
      "Suffix",
    ]);
    await page.keyboard.press("Escape");

    await field(page, "First name").fill("Wanda");
    await addField(page, "Website");
    await expect(field(page, "Website")).toBeFocused();
    await page.keyboard.type("https://wanda.example");
    await addField(page, "Birthday");
    await expect(page.getByRole("combobox", { name: "Birthday month" })).toBeVisible();
    await page.getByRole("button", { name: "Add field" }).click();
    await expect(menu.getByRole("menuitem", { name: "Birthday" })).toHaveCount(0);
    await expect(menu.getByRole("menuitem", { name: "Website" })).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("heading", { name: "Wanda", exact: true })).toBeVisible();
    await expect(panel(page).getByRole("link", { name: "https://wanda.example" })).toBeVisible();
    const saved = await serverCard(account, (c) => /^FN:Wanda\r?$/m.test(c));
    expect(saved).toMatch(/^URL;TYPE=home:https:\/\/wanda\.example\r?$/m);
    expect(saved).not.toMatch(/^(TEL|EMAIL|BDAY)/m);
  });

  test("editing shows only the fields that have values", async ({ page, account }) => {
    await addItem(account, CONTACTS, "bob", vcard({ uid: "bob", fn: "Bob Jones", tel: "+15550001", note: "Hi" }));
    await openAddressBook(page, account);
    await openContact(page, "Bob Jones");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(field(page, "Phone")).toHaveValue("+15550001");
    await expect(field(page, "Note")).toHaveValue("Hi");
    for (const label of ["Email", "Address", "Website", "Organization", "Title", "Prefix"]) {
      await expect(field(page, label)).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Remove phone number" }).click();
    await expect(page.getByRole("heading", { name: "Phone numbers" })).toHaveCount(0);
    await page.getByRole("button", { name: "Save" }).click();
    const saved = await serverCard(account, (c) => c.includes("UID:bob") && !c.includes("TEL"));
    expect(saved).toContain("NOTE:Hi");
  });

  // https://github.com/etesync/etesync-web/issues/232
  test("keeps fields it didn't edit exactly as they were", async ({ page, account }) => {
    const kept = [
      "N:Phone;Ivy;;;",
      "item1.TEL;type=pref:+15550001",
      "item1.X-ABLabel:_$!<Other>!$_",
      "item2.EMAIL;type=INTERNET:ivy@example.com",
      "item2.X-ABLabel:Google Talk",
      "ORG:Acme;Research",
      "item3.URL:https://ivy.example",
      "item3.X-ABLabel:_$!<HomePage>!$_",
    ];
    await addItem(account, CONTACTS, "ios", rawCard("ios", "Ivy Phone", "3.0", ...kept));
    await openAddressBook(page, account);
    await openContact(page, "Ivy Phone");
    await expect(page.getByText("Acme, Research")).toBeVisible();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(field(page, "Organization")).toHaveValue("Acme; Research");
    await addField(page, "Note");
    await field(page, "Note").fill("Edited");
    await page.getByRole("button", { name: "Save" }).click();

    const saved = cardLines(await serverCard(account, (c) => c.includes("NOTE:Edited"))).map((x) => x.toLowerCase());
    for (const line of [...kept, "FN:Ivy Phone"]) {
      expect(saved).toContain(line.toLowerCase());
    }
  });
});

// https://github.com/etesync/etesync-web/issues/243
test.describe("moving contacts", () => {
  test("moves a contact to another address book, keeping its UID and dropping old groups", async ({
    page,
    account,
  }) => {
    const card = rawCard("alice", "Alice Smith", "4.0", "EMAIL;TYPE=home:alice@example.com", "TEL;TYPE=cell:+15550001");
    await addItem(account, CONTACTS, "alice", card);
    await addItem(account, CONTACTS, "bob", vcard({ uid: "bob", fn: "Bob Jones" }));
    await addItem(
      account,
      CONTACTS,
      "friends",
      groupCard({ uid: "friends", fn: "Friends", members: ["alice", "bob"] })
    );
    await createCollection(account, COL_TYPES.contacts, "Work Contacts");
    await createCollection(account, COL_TYPES.contacts, "Family");
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    const before = page.url();

    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Move to another address book" }).click();
    const dialog = page.getByRole("dialog", { name: "Move to another address book" });
    await expect(dialog.getByRole("radio")).toHaveCount(2);
    await expect(dialog).toContainText("will be removed from “Friends”");
    await dialog.getByText("Work Contacts", { exact: true }).click();
    await expect(dialog.getByRole("radio", { name: "Work Contacts" })).toBeChecked();
    await dialog.getByRole("button", { name: "Move" }).click();

    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Moved Alice Smith to Work Contacts." });
    await expect(toast).toContainText("Removed from 1 group in My Contacts: Friends.");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Alice Smith", exact: true })).toBeVisible();
    await expect(panel(page)).toContainText("Work Contacts");
    expect(page.url()).not.toBe(before);

    const moved = await serverCard(account, (c) => c.includes("UID:alice"), "Work Contacts");
    for (const line of ["FN:Alice Smith", "EMAIL;TYPE=home:alice@example.com", "TEL;TYPE=cell:+15550001"]) {
      expect(cardLines(moved)).toContain(line);
    }
    await expect.poll(async () => (await serverCards(account)).some((c) => c.includes("UID:alice"))).toBe(false);
    const group = await serverCard(account, (c) => c.includes("FN:Friends") && !c.includes("urn:uuid:alice"));
    expect(group).toContain("MEMBER:urn:uuid:bob");
    expect(await serverCards(account, "Family")).toHaveLength(0);

    await panel(page).getByRole("button", { name: "Close", exact: true }).click();
    await expect(contactList(page).getByText("Alice Smith")).toHaveCount(1);
    await groupList(page).getByText("Friends", { exact: true }).click();
    await expect(contactList(page).getByRole("button")).toHaveText([/Bob Jones/]);
  });

  test("can't move when there's no other address book", async ({ page, account }) => {
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith" }));
    await openAddressBook(page, account);
    await openContact(page, "Alice Smith");
    await page.getByRole("button", { name: "More actions" }).click();
    await expect(page.getByRole("menuitem", { name: "Move to another address book" })).toBeDisabled();
  });
});

function berlinDate(offsetDays: number) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date())
    .split("-")
    .map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year: date.getUTCFullYear(),
    monthDay: `${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`,
    label: new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(date),
  };
}

test.describe("upcoming birthdays", () => {
  test("lists birthdays and anniversaries in the next 30 days, soonest first", async ({ page, account }) => {
    const today = berlinDate(0);
    const tomorrow = berlinDate(1);
    const soon = berlinDate(3);
    const later = berlinDate(10);
    await addItem(
      account,
      CONTACTS,
      "tina",
      rawCard("tina", "Tina Today", "4.0", `BDAY:${today.year - 30}${today.monthDay}`)
    );
    await addItem(
      account,
      CONTACTS,
      "ivy",
      rawCard("ivy", "Ivy Phone", "3.0", `BDAY;X-APPLE-OMIT-YEAR=1604:1604${tomorrow.monthDay}`)
    );
    await addItem(account, CONTACTS, "yuri", rawCard("yuri", "Yuri Yearless", "4.0", `BDAY:--${soon.monthDay}`));
    await addItem(
      account,
      CONTACTS,
      "anna",
      rawCard("anna", "Anna Wed", "4.0", `ANNIVERSARY:${later.year - 5}${later.monthDay}`)
    );
    await addItem(account, CONTACTS, "far", rawCard("far", "Fred Far", "4.0", `BDAY:1990${berlinDate(40).monthDay}`));
    await addItem(account, CONTACTS, "past", rawCard("past", "Pam Past", "4.0", `BDAY:1990${berlinDate(-2).monthDay}`));
    await openAddressBook(page, account);

    const entry = groupList(page).getByRole("button", { name: /^Birthdays/ });
    await expect(entry).toContainText("4");
    await entry.click();
    await expect(entry).toHaveAttribute("aria-current", "true");
    const list = page.getByRole("list", { name: "Upcoming birthdays" });
    await expect(list.getByRole("button")).toHaveText([
      new RegExp(`^TTTina Today.*Birthday · Turns 30.*Today${today.label}$`),
      new RegExp(`^IPIvy Phone.*Birthday.*Tomorrow${tomorrow.label}$`),
      new RegExp(`^YYYuri Yearless.*Birthday.*In 3 days${soon.label}$`),
      new RegExp(`^AWAnna Wed.*Anniversary · 5 years.*In 10 days${later.label}$`),
    ]);
    await expect(list).not.toContainText("Fred Far");
    await expect(list).not.toContainText("Pam Past");

    await list.getByRole("button", { name: /Anna Wed/ }).click();
    await expect(page.getByRole("heading", { name: "Anna Wed", exact: true })).toBeVisible();
    await expect(list).toBeVisible();

    await groupList(page).getByRole("button", { name: /^All/ }).click();
    await expect(list).toBeHidden();
    await expect(contactList(page).getByText("Fred Far")).toBeVisible();
  });

  test("shows an empty state when nothing is coming up", async ({ page, account }) => {
    await addItem(account, CONTACTS, "alice", vcard({ uid: "alice", fn: "Alice Smith" }));
    await openAddressBook(page, account);
    await groupList(page)
      .getByRole("button", { name: /^Birthdays/ })
      .click();
    await expect(page.getByText("Nothing coming up")).toBeVisible();
    await page.getByRole("textbox", { name: "Search" }).fill("ali");
    await expect(contactList(page).getByText("Alice Smith")).toBeVisible();
  });
});
