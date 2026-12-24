import { test, expect } from "@playwright/test";
const start = async (page, path) => {
  // Smooth scrolling would move the board after its position is measured.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(path);
  await page.click("#arcade-start");
  await expect(
    page.locator("#arcade-screen button, .tiles").first(),
  ).toBeVisible();
};
/** Wait for the frame that answers the last key. */
async function after(page, action) {
  const total = page.locator("#arcade-total"),
    before = await total.textContent();
  await action();
  await expect(total).not.toHaveText(before);
}
test("2048 moves by keyboard, buttons and swipe, and reports a scored result", async ({
  page,
}) => {
  await start(page, "/arcade/2048");
  await expect(page.locator(".tiles .is-tile")).toHaveCount(2);
  for (const key of ["ArrowLeft", "s", "ArrowRight", "a", "ArrowDown", "d"])
    await page.keyboard.press(key);
  await expect
    .poll(() => page.locator(".tiles .is-tile").count())
    .toBeGreaterThan(2);
  // The board is redrawn with every frame; its container stays.
  const box = await page.locator("#arcade-screen").boundingBox();
  await after(page, async () => {
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + box.height - 30);
    await page.mouse.up();
  });
  // Play on until the board is stuck, then share.
  await page.evaluate(() => {
    let turn = 0;
    window.autoplay = setInterval(() => {
      const key = ["w", "a", "s", "d"][turn++ % 4];
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
    }, 4);
  });
  await expect(page.locator("#arcade-share")).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => clearInterval(window.autoplay));
  await expect(page.locator("#arcade-status")).toContainText(/Scor: \d+/);
  await expect(page.locator("#arcade-record")).toContainText("Recordul tău: ");
});
test("sharing copies the result with a link to the game", async ({
  page,
  baseURL,
}) => {
  // Engines disagree about clipboard permissions, so the page writes to a stand-in.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => (window.copied = text) },
    });
  });
  await start(page, "/arcade/xo");
  for (const cell of [1, 2, 4, 3, 7, 8, 9, 5, 6]) {
    const button = page.locator(`#arcade-screen [data-key="${cell}"]`);
    if (await button.isEnabled()) await after(page, () => button.click());
    if (await page.locator("#arcade-share").isVisible()) break;
  }
  await page.click("#arcade-share");
  await expect(page.locator("#arcade-status")).toContainText("copiat");
  const text = await page.evaluate(() => window.copied);
  expect(text).toContain("scris în Brainfuck");
  expect(text).toContain(new URL("/arcade/xo", baseURL).href);
});
test("minesweeper opens an area, flags three ways and walks with arrows", async ({
  page,
}) => {
  await start(page, "/arcade/mines");
  await expect(page.locator(".mines button")).toHaveCount(81);
  await after(page, () => page.click('.mines [data-key="e5"]'));
  expect(await page.locator(".mines .is-open").count()).toBeGreaterThan(8);
  await expect(page.locator(".mines .is-mine")).toHaveCount(0);
  const closed = page.locator('.mines [data-near="#"]');
  await after(page, () => closed.first().click({ button: "right" }));
  await expect(page.locator("#arcade-status")).toHaveText(
    "Mine: 10. Steaguri: 1.",
  );
  await page.click('#arcade-controls [data-key="flag"]');
  await expect(
    page.locator('#arcade-controls [data-key="flag"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await after(page, () => closed.first().click());
  await expect(page.locator("#arcade-status")).toHaveText(
    "Mine: 10. Steaguri: 2.",
  );
  await page.click('#arcade-controls [data-key="flag"]');
  await after(page, async () => {
    await closed.first().focus();
    await page.keyboard.press("f");
  });
  await expect(page.locator("#arcade-status")).toHaveText(
    "Mine: 10. Steaguri: 3.",
  );
  await page.locator('.mines [data-key="c3"]').focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('.mines [data-key="d4"]')).toBeFocused();
  // Exactly one cell is reachable with Tab.
  await expect(page.locator('.mines button[tabindex="0"]')).toHaveCount(1);
});
test("connect four answers every move and shows both sides", async ({
  page,
}) => {
  await start(page, "/arcade/four");
  await after(page, () => page.click('.four [data-key="4"]'));
  await expect(page.locator(".four .is-x")).toHaveCount(1);
  await expect(page.locator(".four .is-o")).toHaveCount(1);
  await expect(page.locator(".four .is-o.is-latest")).toHaveCount(1);
  await after(page, () => page.keyboard.press("1"));
  await expect(page.locator('.four [data-key="1"]')).toHaveAttribute(
    "aria-label",
    /^Coloana 1: roșu/,
  );
  const hole = await page.locator(".four i").first().boundingBox();
  expect(hole.width).toBeGreaterThan(24);
  expect(Math.abs(hole.width - hole.height)).toBeLessThan(2);
});
test("life runs, pauses, takes edits and steps by hand", async ({ page }) => {
  await start(page, "/arcade/life");
  const alive = page.locator('.life [aria-pressed="true"]');
  const caption = page.locator(".life + p");
  await expect(caption).toContainText("celule vii: 5");
  await expect(caption).toContainText(/Generația [3-9]/);
  await page.keyboard.press(" ");
  await expect(page.locator("#arcade-status")).toHaveText("Pauză");
  await after(page, () => page.click('#arcade-controls [data-key="0"]'));
  await expect(alive).toHaveCount(0);
  for (const cell of ["ee", "fe", "ge"])
    await after(page, () => page.click(`.life [data-key="${cell}"]`));
  await expect(alive).toHaveCount(3);
  await after(page, () => page.click('#arcade-controls [data-key=" "]'));
  await expect(caption).toHaveText("Generația 1, celule vii: 3");
  for (const cell of ["fd", "fe", "ff"])
    await expect(page.locator(`.life [data-key="${cell}"]`)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  // Space on a focused cell edits it instead of resuming.
  await after(page, async () => {
    await page.locator('.life [data-key="aa"]').focus();
    await page.keyboard.press(" ");
  });
  await expect(alive).toHaveCount(4);
  await expect(page.locator("#arcade-status")).toHaveText("Pauză");
});
test("every game has its own page, title and working neighbours", async ({
  page,
}) => {
  await page.goto("/en/arcade/life");
  await expect(page).toHaveTitle(/^Game of Life written in Brainfuck/);
  await expect(page.locator("#program-source")).toContainText("[");
  await expect(page.locator('[aria-current="true"]')).toHaveText(
    "Game of Life",
  );
  await page.click('[data-game="four"]');
  await expect(page).toHaveURL(/\/en\/arcade\/four$/);
  await expect(page.locator("h1")).toHaveText(
    "Connect Four against a Brainfuck program",
  );
  await page.click(".language-link");
  await expect(page).toHaveURL(/:\d+\/arcade\/four$/);
  await expect(page.locator("#arcade-title")).toHaveText("Patru în linie");
});
test("the new boards fit small screens without sideways scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const game of ["2048", "mines", "four", "life"]) {
    await start(page, "/en/arcade/" + game);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      game,
    ).toBe(true);
    const board = page.locator("#arcade-screen > *").first();
    const { width, height } = await board.boundingBox();
    expect(width, game).toBeGreaterThan(240);
    expect(height, game).toBeGreaterThan(200);
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/[ăâîșțĂÂÎȘȚ„]|\b(Scor|Mine:.*Steaguri|celule)\b/);
  }
});
