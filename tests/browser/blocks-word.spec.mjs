import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { ArcadeSession } from "../../static/arcade-session.mjs";
const DAY = Date.UTC(2027, 0, 20, 12);
/** Lose on purpose to learn the answer of a day from the program itself. */
function answer(file, time) {
  const day = Math.floor(time / 86400000) % 256;
  const session = new ArcadeSession(
    readFileSync(
      new URL("../../static/programs/" + file, import.meta.url),
      "utf8",
    ),
  );
  session.advance();
  session.send(String.fromCharCode(97 + (day >> 4), 97 + (day & 15)));
  let frame;
  for (let i = 0; i < 6; i++) frame = session.send("11111");
  return frame.text.trim().slice(-5);
}
const row = (page, n) => page.locator(".guesses > div").nth(n);
const fits = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("the word of the day keeps its guesses, is won once and can be shared", async ({
  page,
  baseURL,
}) => {
  const target = answer("arcade-word.bf", DAY),
    wrong = target === "carte" ? "munte" : "carte";
  await page.clock.setFixedTime(DAY);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => (window.copied = text) },
    });
  });
  await page.goto("/arcade/word");
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toHaveText(
    "Încercarea 1 din 6.",
  );
  await expect(page.locator("#arcade-start")).toBeHidden();
  // Diacritics count as plain letters; a short word is not sent.
  await page.keyboard.type(wrong.slice(0, 1));
  await page.keyboard.press("Enter");
  await expect(page.locator("#arcade-status")).toHaveText(
    "Scrie cinci litere.",
  );
  await page.evaluate(() =>
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ă", bubbles: true }),
    ),
  );
  await page.keyboard.press("F1");
  await expect(row(page, 0)).toHaveText(wrong[0].toUpperCase() + "A");
  await page.keyboard.press("Backspace");
  await page.keyboard.type(wrong.slice(1));
  await page.keyboard.press("Enter");
  await expect(page.locator("#arcade-status")).toHaveText(
    "Încercarea 2 din 6.",
  );
  await expect(row(page, 0)).toHaveText(wrong.toUpperCase());
  await expect(row(page, 0).locator("[class^=is-]")).toHaveCount(5);

  await page.reload();
  await expect(row(page, 0)).toHaveText(wrong.toUpperCase());
  await expect(page.locator("#arcade-status")).toHaveText(
    "Încercarea 2 din 6.",
  );
  for (const letter of target)
    await page.click(`#arcade-controls [data-key="${letter}"]`);
  await page.click('#arcade-controls [data-key="enter"]');
  await expect(page.locator("#arcade-status")).toHaveText(
    "Ai ghicit din 2! Mâine vine altul.",
  );
  await expect(row(page, 1).locator(".is-exact")).toHaveCount(5);
  await page.click("#arcade-share");
  const text = await page.evaluate(() => window.copied);
  expect(text).toContain("Cuvântul zilei #27, scris în Brainfuck: 2/6");
  expect(text).toMatch(/\n(?:[🟩🟨⬛]{5})\n🟩🟩🟩🟩🟩\n/u);
  expect(text).toContain(new URL("/arcade/word", baseURL).href);
  expect(text.toLowerCase()).not.toContain(target);

  const record = "Ghicite: 1 din 1. Cea mai lungă serie: 1.";
  await expect(page.locator("#arcade-record")).toHaveText(record);
  await page.reload();
  await expect(page.locator("#arcade-status")).toContainText(
    "Ai ghicit din 2!",
  );
  await expect(page.locator("#arcade-record")).toHaveText(record);
  // A practice word changes neither the record nor the day's result.
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toContainText("Încercarea 1");
  await expect(page.locator(".guesses .is-exact")).toHaveCount(0);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.type("zzzzz");
    await page.keyboard.press("Enter");
    if (i < 5)
      await expect(page.locator("#arcade-status")).toContainText(
        `${i + 2} din`,
      );
  }
  await expect(page.locator("#arcade-status")).toContainText(
    /Ai pierdut\. Cuvântul era [A-Z]{5}\./,
  );
  await expect(page.locator("#arcade-record")).toHaveText(record);
  // The next day continues the streak with another word.
  const tomorrow = DAY + 86400000;
  await page.clock.setFixedTime(tomorrow);
  await page.reload();
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toHaveText(
    "Încercarea 1 din 6.",
  );
  await page.keyboard.type(answer("arcade-word.bf", tomorrow));
  await page.keyboard.press("Enter");
  await expect(page.locator("#arcade-record")).toHaveText(
    "Ghicite: 2 din 2. Cea mai lungă serie: 2.",
  );
});
test("damaged stored guesses cannot break the word of the day", async ({
  page,
}) => {
  await page.clock.setFixedTime(DAY);
  await page.goto("/en/arcade/word");
  await page.evaluate(
    (day) => {
      const guesses = ["stone", 7, "<b>", "ab", null, "light"];
      localStorage.setItem(
        "bf-word-v1",
        JSON.stringify({ "arcade-word-en.bf": { day, guesses } }),
      );
    },
    Math.floor(DAY / 86400000),
  );
  await page.reload();
  await expect(page.locator("#arcade-status")).toHaveText("Try 3 of 6.");
  await expect(row(page, 1)).toHaveText("LIGHT");
});
test("blocks move, turn, pause and pile up to the end", async ({ page }) => {
  await page.goto("/arcade/blocks");
  await page.click("#arcade-start");
  const falling = page.locator('.blocks i:not([data-piece="."])');
  await expect(falling).toHaveCount(4);
  await expect(
    page.locator('.blocks-next i:not([data-piece="."])'),
  ).toHaveCount(4);
  await page.keyboard.press("Space");
  await expect(falling).toHaveCount(8);
  await page.keyboard.press("p");
  await expect(page.locator("#arcade-status")).toHaveText("Pauză. Scor: 0");
  const total = await page.textContent("#arcade-total");
  await page.keyboard.press("Space");
  await page.waitForTimeout(1000);
  expect(await page.textContent("#arcade-total")).toBe(total);
  await page.keyboard.press("P");
  // Time alone moves the piece.
  await expect(page.locator("#arcade-total")).not.toHaveText(total);
  await expect(async () => {
    await page.keyboard.press("Space");
    await expect(page.locator("#arcade-status")).toContainText(
      "Sfârșit de joc",
      { timeout: 100 },
    );
  }).toPass({ timeout: 20000 });
  await expect(page.locator("#arcade-record")).toContainText("Jocuri: 1.");
});
test("a finger slides, turns and drops a block", async ({ page }) => {
  // Smooth scrolling would move the board after its position is measured.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/arcade/blocks");
  await page.click("#arcade-start");
  await expect(page.locator('.blocks i:not([data-piece="."])')).toHaveCount(4);
  const cells = () =>
    page
      .locator(".blocks i")
      .evaluateAll((all) =>
        all.flatMap((cell, i) => (cell.dataset.piece === "." ? [] : [i])),
      );
  const left = async () => Math.min(...(await cells()).map((i) => i % 10));
  const box = await page.locator(".blocks").boundingBox(),
    size = box.width / 10,
    x = box.x + box.width / 2,
    y = box.y + box.height / 3;
  expect(await left()).toBeGreaterThan(1);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - size * 9, y, { steps: 9 });
  await page.mouse.up();
  await expect.poll(left).toBe(0);
  // A quick downward flick drops the piece, and the next one appears.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 90);
  await page.mouse.up();
  await expect.poll(async () => (await cells()).length).toBe(8);
});
test("both games fit a small phone, keyboard included", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/en/arcade/word");
  await page.click("#arcade-start");
  const keys = page.locator("#arcade-controls button");
  await expect(keys).toHaveCount(28);
  await expect(keys.first()).toBeVisible();
  expect((await keys.first().boundingBox()).width).toBeGreaterThan(22);
  expect(await fits(page)).toBe(true);
  await page.goto("/en/arcade/blocks");
  await page.click("#arcade-start");
  await expect(page.locator(".blocks")).toBeVisible();
  const tops = await page
    .locator("#arcade-controls button")
    .evaluateAll((all) => all.map((button) => button.offsetTop));
  expect(new Set(tops).size).toBeLessThanOrEqual(1);
  expect(await fits(page)).toBe(true);
  await expect(page.locator(".blocks-side")).toContainText("Lines: 0");
});
test("a page restored by the Back button can be played again", async ({
  page,
}) => {
  const restore = () =>
    page.evaluate(() => {
      for (const type of ["pagehide", "pageshow"])
        window.dispatchEvent(
          new PageTransitionEvent(type, { persisted: true }),
        );
    });
  await page.goto("/arcade/word");
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toContainText("Încercarea 1");
  await restore();
  await expect(page.locator("#arcade-start")).toBeVisible();
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toContainText("Încercarea 1");
  await page.keyboard.type("zzzzz");
  await page.keyboard.press("Enter");
  await expect(page.locator("#arcade-status")).toContainText("Încercarea 2");
  await restore();
  await expect(row(page, 0)).toHaveText("ZZZZZ");
  await expect(page.locator("#arcade-status")).toContainText("Încercarea 2");
  await page.goto("/arcade/blocks");
  await page.click("#arcade-start");
  await expect(page.locator(".blocks")).toBeVisible();
  await restore();
  await expect(page.locator("#arcade-pause")).toBeHidden();
  await expect(page.locator("#arcade-start")).toHaveText("Joacă");
});
