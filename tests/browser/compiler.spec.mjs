import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
test("the compiler page translates, downloads and compiles itself", async ({
  page,
}) => {
  await page.goto("/compiler");
  const output = page.locator("#compiler-output"),
    status = page.locator("#compiler-status");
  await expect(status).toContainText("de pași BF în");
  await expect(output).toContainText("putchar(t[p]);");
  // The coloured copy sits behind the field, so the field must be see-through.
  await expect(page.locator(".editor-stack .editor-paint")).toContainText("+");
  await expect(page.locator("#compiler-code")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await page.fill("#compiler-code", "++ comentariu +[-].");
  await page.click("#compiler-run");
  await expect(output).toContainText("t[p] += 3;");
  await expect(output).toContainText("    t[p] -= 1;");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#compiler-download"),
  ]);
  expect(download.suggestedFilename()).toBe("program.c");
  expect(readFileSync(await download.path(), "utf8")).toBe(
    await output.textContent(),
  );
  await page.fill("#compiler-code", "[[]");
  await page.click("#compiler-run");
  await expect(status).toHaveText("Parantezele nu se potrivesc.");
  await expect(output).toContainText("#error");
  await page.click("#compiler-self");
  await expect(status).toContainText("de pași BF în", { timeout: 20000 });
  await expect(output).toContainText("/* … */");
});
test("the English compiler page is English and fits a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/en/compiler");
  await expect(page.locator("#compiler-status")).toContainText("BF steps in");
  await page.fill("#compiler-code", "]");
  await page.click("#compiler-run");
  await expect(page.locator("#compiler-output")).toContainText(
    "#error Unmatched brackets",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(await page.locator("main").innerText()).not.toMatch(
    /[ăâîșțĂÂÎȘȚ„]|\b(paranteze|octeți|pași)\b/i,
  );
});
