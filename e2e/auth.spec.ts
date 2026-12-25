import { test, expect, login, loginAndWait } from "./fixtures";

test("logs in and shows the main tabs", async ({ page, account }) => {
  await loginAndWait(page, account);
  for (const name of ["Address Book", "Calendar", "Tasks"]) {
    await expect(page.getByRole("tab", { name })).toBeVisible();
  }
});

test("rejects a wrong password", async ({ page, account }) => {
  await login(page, { username: account.username, password: "wrong-password" });
  await expect(page.getByText(/wrong|invalid|incorrect/i)).toBeVisible();
});
