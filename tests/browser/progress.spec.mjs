import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("progress is computed locally, exported, reset and imported", async ({
  page,
}) => {
  await page.goto("/academy?lesson=input");
  await page.fill("#lesson-code", ",.");
  await page.click("#lesson-check");
  await expect(page.locator("#lesson-status")).toContainText("rezolvat");
  await page.goto("/progress");
  await expect(page.locator("#progress-lessons")).toHaveText("1 / 12");
  await expect(page.locator("#progress-achievements .is-done")).toHaveCount(1);
  const saved = page.waitForEvent("download");
  await page.click("#progress-export");
  const path = await (await saved).path();
  expect(JSON.parse(await readFile(path, "utf8")).lessons).toEqual(["input"]);
  await page.click("#progress-reset");
  await page.click('#progress-dialog [value="cancel"]');
  await expect(page.locator("#progress-lessons")).toHaveText("1 / 12");
  await page.click("#progress-reset");
  await page.click('#progress-dialog [value="reset"]');
  await expect(page.locator("#progress-lessons")).toHaveText("0 / 12");
  await page.setInputFiles("#progress-import", path);
  await expect(page.locator("#progress-lessons")).toHaveText("1 / 12");
  await page.setInputFiles("#progress-import", {
    name: "x.json",
    mimeType: "application/json",
    buffer: Buffer.from("[]"),
  });
  await expect(page.locator("#progress-status")).toContainText(
    "nu este un export",
  );
});
test("program pages run their source and reference recipes open in the lab", async ({
  page,
}) => {
  await page.goto("/programs/morse");
  await page.fill("#program-input", "BF");
  await page.click("#program-run");
  await expect(page.locator("#program-output")).toHaveText("-... ..-. ");
  await page.click('.crumbs a[href*="category"]');
  await expect(page.locator("#library-category")).toHaveValue("Text");
  await expect(
    page.locator("#library-cards article:visible").first(),
  ).toBeVisible();
  await page.goto("/reference");
  await page.click(".recipes article:nth-child(5) a");
  await expect(page.locator("#code")).toHaveValue("+++++[->+++++++<]>.");
});
test("the program list and sources work without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
  });
  const page = await context.newPage();
  await page.goto("/library");
  await page.click('a[href="/programs/quine"]');
  await expect(page.locator("#program-source")).toContainText("[<]>");
  await context.close();
});
