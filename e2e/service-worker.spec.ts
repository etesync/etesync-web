import { readFile, writeFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

const workerFile = `build-e2e/${Number(process.env.E2E_PORT ?? 4173)}/service-worker.js`;
let original: string;

test.beforeEach(async () => {
  original = await readFile(workerFile, "utf8");
});

test.afterEach(async () => {
  await writeFile(workerFile, original);
});

async function deploy() {
  await writeFile(workerFile, `${original}\n// next deploy\n`);
}

async function waitForController(page: Page) {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

function countLoads(page: Page) {
  const counter = { loads: 0 };
  page.on("load", () => counter.loads++);
  return counter;
}

test("a normal reload after a deploy shows the new version", async ({ page }) => {
  await page.goto("/");
  await waitForController(page);

  await deploy();
  const counter = countLoads(page);
  await page.reload();
  await expect.poll(() => counter.loads, { timeout: 20_000 }).toBe(2);
  await waitForController(page);
});

test("an update found after the user started using the page asks before reloading", async ({ page }) => {
  await page.goto("/");
  await waitForController(page);
  await page.getByLabel("Username").click();

  await deploy();
  const counter = countLoads(page);
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());

  await expect(page.getByText("A new version of EteSync is available.")).toBeVisible({ timeout: 20_000 });
  expect(counter.loads).toBe(0);
  await page.getByRole("button", { name: "Reload" }).click();
  await expect.poll(() => counter.loads).toBe(1);
});
