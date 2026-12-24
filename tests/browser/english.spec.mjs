import { test, expect } from "@playwright/test";
const romanian =
  /[ăâîșțĂÂÎȘȚ„]|\b(pași|celule|instrucțiuni|Rulează|octeți|programul|așteaptă|niciun|Scor|Vieti)\b/;
const visible = (page) =>
  page.evaluate(() => document.querySelector("main").innerText);
test("the language switch keeps the page and every link stays in English", async ({
  page,
}) => {
  await page.goto("/arcade");
  await page.click(".language-link");
  await expect(page).toHaveURL(/\/en\/arcade$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("h1")).toHaveText("Games written in Brainfuck");
  await page.click(".brand");
  await expect(page).toHaveURL(/\/en\/$/);
  await page.getByRole("link", { name: "Open the lab" }).click();
  await expect(page).toHaveURL(/\/en\/lab$/);
  await page.click(".language-link");
  await expect(page).toHaveURL(/:\d+\/lab$/);
});
test("the English lab runs, steps, explains and shares", async ({ page }) => {
  await page.goto("/en/lab");
  await page.click("#run");
  await expect(page.locator("#output")).toContainText("Hello World!");
  await expect(page.locator(".run-status")).toHaveText("Execution finished.");
  await page.click("#reset");
  await page.click("#step");
  await expect(page.locator("main")).toContainText("Cell 0: 0 → 1.");
  await page.fill("#code", "+[");
  await page.click("#run");
  await expect(page.locator(".run-status")).toHaveText(
    "Unmatched [ at character 2.",
  );
  expect(await visible(page)).not.toMatch(romanian);
});
test("English games speak English down to the Brainfuck output", async ({
  page,
}) => {
  await page.goto("/en/arcade?game=snake");
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toHaveText(/^Score: \d+$/);
  await expect(page.locator("#arcade-raw")).toContainText("Score:");
  await expect(page.locator("#arcade-status")).toContainText("Game over", {
    timeout: 15000,
  });
  await page.click('[data-game="hangman"]');
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toHaveText("Your turn.");
  await page.click('#arcade-controls [data-key="Q"]');
  await expect(page.locator("#arcade-screen")).toContainText(
    "You have 5 lives left.",
  );
  // The seven letters of the longest words stay on one row.
  const tops = await page
    .locator("#arcade-screen .word span")
    .evaluateAll((all) => all.map((e) => Math.round(e.offsetTop)));
  expect(new Set(tops).size).toBe(1);
  expect(await visible(page)).not.toMatch(romanian);
});
test("the English terminal prompts, validates and answers in Brainfuck", async ({
  page,
}) => {
  await page.goto("/en/terminal?program=terminal-calculator");
  await page.getByRole("button", { name: "▶ Start" }).click();
  for (const answer of ["12", "*", "3"]) {
    await expect(page.locator("main")).toContainText("Waiting for input");
    await page.fill("#terminal-input", answer);
    await page.getByRole("button", { name: "Send →" }).click();
  }
  await expect(page.locator("#terminal-output")).toContainText(
    "Result mod 256: 36",
  );
  expect(await visible(page)).not.toMatch(romanian);
});
test("English examples, lessons and converter verify their results", async ({
  page,
}) => {
  await page.goto("/en/library?program=guess");
  await page.click("#library-test");
  await expect(page.locator("#library-results .pass").first()).toBeVisible();
  await expect(page.locator("main")).toContainText("Every example passed.");
  await page.goto("/en/programs/palindrome");
  await page.click("main .primary-button");
  await expect(page.locator("main")).toContainText("YES");
  expect(await visible(page)).not.toMatch(romanian);
  await page.goto("/en/convert");
  await expect(page.locator("main")).toContainText("symbols, verified");
  expect(await visible(page)).not.toMatch(romanian);
});
