import { test, expect } from "@playwright/test";
test("tic-tac-toe can be played and lost against the Brainfuck opponent", async ({
  page,
}) => {
  await page.goto("/arcade?game=xo");
  await expect(page.locator("#arcade-title")).toHaveText("X și 0");
  await page.click("#arcade-start");
  for (const cell of ["1", "9", "2"])
    await page.click(`#arcade-screen [data-key="${cell}"]`);
  await expect(page.locator("#arcade-status")).toHaveText("Brainfuck câștigă");
  await expect(page.locator("#arcade-raw")).toContainText("Brainfuck castiga");
  await expect(page.locator("#arcade-record")).toHaveText(
    "Câștigate: 0 din 1.",
  );
  await page.reload();
  await expect(page.locator("#arcade-record")).toHaveText(
    "Câștigate: 0 din 1.",
  );
});
test("snake ticks, pauses and ends at the wall with a stored record", async ({
  page,
}) => {
  await page.goto("/arcade");
  await page.click("#arcade-start");
  await expect(page.locator(".board .head")).toHaveCount(1);
  await expect(page.locator(".board .body")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.click("#arcade-pause");
  await expect(page.locator("#arcade-status")).toContainText("Pauză");
  const total = await page.textContent("#arcade-total");
  await page.waitForTimeout(400);
  expect(await page.textContent("#arcade-total")).toBe(total);
  await page.click("#arcade-pause");
  await expect(page.locator("#arcade-status")).toContainText("Sfârșit de joc");
  await expect(page.locator("#arcade-record")).toContainText("Jocuri: 1");
  await expect(page.locator("#arcade-start")).toHaveText("Joacă din nou");
});
test("every game starts, reacts and fits the viewport", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/arcade?game=maze");
  await page.click("#arcade-start");
  await expect(page.locator(".board .token")).toHaveCount(1);
  await page.keyboard.press("d");
  await expect(page.locator("#arcade-status")).toHaveText("Pași: 1.");
  await page.click('[data-game="lights"]');
  await expect(page).toHaveURL(/\/arcade\/lights$/);
  await page.click("#arcade-start");
  await page.click('#arcade-screen [data-key="5"]');
  await expect(page.locator("#arcade-status")).toHaveText("Nivelul 2 din 5.");
  await page.click('[data-game="sticks"]');
  await page.click("#arcade-start");
  await expect(page.locator(".sticks i")).toHaveCount(21);
  await page.click('#arcade-controls [data-key="1"]');
  await expect(page.locator(".sticks i")).toHaveCount(19);
  await page.click('[data-game="hangman"]');
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toHaveText("Rândul tău.");
  await expect(page.locator("#arcade-controls button")).toHaveCount(26);
  await page.keyboard.press("e");
  await expect(page.locator("#arcade-controls button")).toHaveCount(25);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("a letter pressed repeatedly costs a single life", async ({ page }) => {
  await page.goto("/arcade?game=hangman");
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-controls")).toBeVisible();
  // Dispatched in one task, before the worker can answer the first press.
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++)
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "q", bubbles: true }),
      );
  });
  await expect(page.locator("#arcade-screen")).toContainText("Mai ai 5 vieți.");
  await page.click('#arcade-controls [data-key="X"]');
  await expect(page.locator("#arcade-screen")).toContainText("Mai ai 4 vieți.");
  await expect(page.locator("#arcade-controls button")).toHaveCount(24);
});
