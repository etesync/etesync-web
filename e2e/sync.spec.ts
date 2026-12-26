import { expect, loginAndWait, test } from "./fixtures";
import { addItem, createAccount, DEFAULT_COLLECTIONS, vcard } from "./server";

test("the first sync reports which collection it is fetching, with its type and item count", async ({ page }) => {
  const account = await createAccount();
  for (let i = 0; i < 45; i++) {
    await addItem(account, DEFAULT_COLLECTIONS.contacts, `c${i}`, vcard({ uid: `c${i}`, fn: `Person ${i}` }));
  }

  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { syncProgress: string[] }).syncProgress = seen;
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('[role="status"]')) {
        const text = el.textContent ?? "";
        if (text && seen[seen.length - 1] !== text) {
          seen.push(text);
        }
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await loginAndWait(page, account);

  const seen = await page.evaluate(() => (window as unknown as { syncProgress: string[] }).syncProgress);
  expect(seen).toContain("Fetching collections");
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.contacts} (Address Book)`);
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.contacts} (Address Book): 40 items`);
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.calendar} (Calendar)`);
  expect(seen).toContain(`Fetching ${DEFAULT_COLLECTIONS.tasks} (Task List)`);
});
