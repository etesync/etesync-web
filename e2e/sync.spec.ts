import { expect, loginAndWait, test } from "./fixtures";
import { addItem, createAccount, DEFAULT_COLLECTIONS, vcard } from "./server";

test("the first sync reports which collection it is fetching, with its type and item count", async ({ page }) => {
  const account = await createAccount();
  for (let i = 0; i < 45; i++) {
    await addItem(account, DEFAULT_COLLECTIONS.contacts, `c${i}`, vcard({ uid: `c${i}`, fn: `Person ${i}` }));
  }

  await page.addInitScript(() => {
    const seen: string[] = [];
    const w = window as unknown as { syncProgress: string[]; firstSyncNote: boolean };
    w.syncProgress = seen;
    w.firstSyncNote = false;
    new MutationObserver(() => {
      if (document.body?.textContent?.includes("The first sync downloads")) {
        w.firstSyncNote = true;
      }
      for (const el of document.querySelectorAll('[role="status"]')) {
        const text = el.textContent ?? "";
        if (text && seen[seen.length - 1] !== text) {
          seen.push(text);
        }
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await loginAndWait(page, account);
  expect(await page.evaluate(() => (window as unknown as { firstSyncNote: boolean }).firstSyncNote)).toBe(true);
  await expect(page.getByText(/The first sync downloads/)).toBeHidden();

  const seen = await page.evaluate(() => (window as unknown as { syncProgress: string[] }).syncProgress);
  expect(seen).toContain("Fetching collections");
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.contacts} (Address Book)`);
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.contacts} (Address Book): 40 items`);
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.calendar} (Calendar)`);
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.tasks} (Task List)`);

  await page.reload();
  await expect(page.getByRole("tab", { name: "Calendar" })).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => (window as unknown as { syncProgress: string[] }).syncProgress)).toContain(
    "Fetching collections"
  );
  expect(await page.evaluate(() => (window as unknown as { firstSyncNote: boolean }).firstSyncNote)).toBe(false);
});

test("the header shows background activity without blocking the app", async ({ page }) => {
  const account = await createAccount();
  for (let i = 0; i < 60; i++) {
    await addItem(account, DEFAULT_COLLECTIONS.contacts, `c${i}`, vcard({ uid: `c${i}`, fn: `Person ${i}` }));
  }

  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { activity: string[] }).activity = seen;
    new MutationObserver(() => {
      const text = document.querySelector('[role="status"][aria-label="Activity"]')?.textContent ?? "";
      if (text && seen[seen.length - 1] !== text) {
        seen.push(text);
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await loginAndWait(page, account);
  await page.getByRole("tab", { name: "Address Book" }).click();
  await expect(page.getByText("Person 0", { exact: true })).toBeVisible();

  const activity = page.getByRole("status", { name: "Activity" });
  await expect(activity).toBeHidden();
  let seen = await page.evaluate(() => (window as unknown as { activity: string[] }).activity);
  expect(seen).toContain("Decrypting contacts 25/60");
  expect(seen).toContain("Decrypting contacts 50/60");

  await addItem(account, DEFAULT_COLLECTIONS.contacts, "late", vcard({ uid: "late", fn: "Arrived Later" }));
  await page.evaluate(() => {
    (window as unknown as { activity: string[] }).activity.length = 0;
  });
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Arrived Later")).toBeVisible();
  await expect(activity).toBeHidden();
  seen = await page.evaluate(() => (window as unknown as { activity: string[] }).activity);
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.contacts} (Address Book)`);
  expect(seen).toContain("Decrypting contacts 50/61");
});
