/**
 * Render the preview image of every game: its real board, a few moves in.
 * Usage: node tools/render_games.mjs [id…]
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { games } from "../static/arcade-data.mjs";
import { games as english } from "../static/en/arcade-data.mjs";
import { base, root } from "./card.mjs";
const PORT = 38174,
  ORIGIN = `http://127.0.0.1:${PORT}`,
  DAY = Date.UTC(2026, 11, 24, 12);
const drop = (moves) => [...moves].map((key) => (key === "_" ? " " : key));
/** Moves that show each game at its best; the snake steers itself. */
const moves = {
  xo: ["1", "5", "9"],
  maze: [..."dddsssdd"],
  lights: ["1", "5"],
  sticks: ["2", "1"],
  hangman: [..."EARO"],
  blocks: drop("aaaa_aa__ddd_wdddd_a_waaa_dd_aaaa_wd_"),
  word: ["carte", "stone"],
  2048: [..."asasdsasasdsasas".repeat(9)],
  mines: ["1", "41", "77", "9"],
  four: [..."4433526"],
};
const card = (title, line, board) => `${base}
body{width:1200px;height:630px;background:#b9ecdc;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:48px;align-items:center;padding:56px 64px}
div{align-self:stretch;display:flex;flex-direction:column;justify-content:space-between}
h1{font:750 72px/1.06 Unbounded;letter-spacing:-.045em}p{margin-top:22px;font:600 34px/1.35 Onest}
b{font:700 29px Unbounded;letter-spacing:-.03em}img{max-width:560px;max-height:518px;border-radius:14px}
</style><div><section><h1>${title}</h1><p>${line}</p></section><b>brainfuck lab</b></div><img src="${board}">`;

async function board(browser, prefix, game) {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 1000 },
    deviceScaleFactor: 2,
    colorScheme: "light",
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(8000);
  if (game.daily) await page.clock.setFixedTime(DAY);
  await page.addInitScript(() => (Math.random = () => 0.37));
  await page.goto(`${ORIGIN}${prefix}/arcade/${game.id}`);
  await page.click("#arcade-start");
  await page.waitForSelector("#arcade-screen > :not(.arcade-idle)");
  if (game.id === "snake")
    await page.evaluate(async () => {
      const raw = document.getElementById("arcade-raw");
      const find = (lines, mark) => {
        const y = lines.findIndex((line) => line.includes(mark));
        return [lines[y]?.indexOf(mark), y];
      };
      const opposite = { d: "a", a: "d", w: "s", s: "w" };
      let heading = "d";
      for (let i = 0; i < 400; i++) {
        await new Promise((done) => setTimeout(done, 30));
        const lines = raw.textContent.split("\n"),
          [x, y] = find(lines, "@"),
          [fx, fy] = find(lines, "*");
        if (/: [4-9]$/m.test(raw.textContent) || y < 0 || fy < 0) return;
        const wish = [
          ...(fx > x ? ["d"] : fx < x ? ["a"] : []),
          ...(fy > y ? ["s"] : fy < y ? ["w"] : []),
          fy > 5 ? "w" : "s",
        ];
        heading = wish.find((key) => key !== opposite[heading]);
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: heading, bubbles: true }),
        );
      }
    });
  if (game.id === "life") {
    await page.keyboard.press("5");
    await page.waitForTimeout(1500);
  }
  for (const key of moves[game.id] ?? []) {
    if (game.daily) {
      await page.keyboard.type(key);
      await page.keyboard.press("Enter");
    } else if (game.id === "mines")
      await page
        .locator(".mines button")
        .nth(Number(key))
        .click({ force: true });
    else await page.keyboard.press(key === " " ? "Space" : key);
    await page.waitForTimeout(40);
  }
  if (game.tick) await page.click("#arcade-pause");
  await page.waitForTimeout(400);
  const image = await page.locator("#arcade-screen > *").first().screenshot();
  await page.close();
  return "data:image/png;base64," + image.toString("base64");
}

const server = spawn(
  "python3",
  [fileURLToPath(new URL("../tests/serve_preview.py", import.meta.url))],
  { env: { ...process.env, BF_TEST_PORT: String(PORT) }, stdio: "ignore" },
);
const browser = await chromium.launch();
try {
  for (let wait = 0; wait < 60; wait++) {
    if (await fetch(ORIGIN + "/healthz").catch(() => null)) break;
    await new Promise((done) => setTimeout(done, 100));
  }
  mkdirSync(new URL("og/", root), { recursive: true });
  const wanted = process.argv.slice(2);
  const jobs = games.flatMap((game, i) => [
    ["", game, "", "Un joc scris în Brainfuck"],
    ["/en", english[i], "-en", "A game written in Brainfuck"],
  ]);
  const queue = jobs.filter(
    ([, game]) => !wanted.length || wanted.includes(game.id),
  );
  const render = async () => {
    for (let job; (job = queue.shift());) {
      const [prefix, game, suffix, line] = job,
        image = await board(browser, prefix, game);
      const page = await browser.newPage({
        viewport: { width: 1200, height: 630 },
      });
      await page.setContent(card(game.name, line, image));
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: fileURLToPath(new URL(`og/${game.id}${suffix}.png`, root)),
      });
      await page.close();
    }
  };
  await Promise.all([render(), render(), render(), render()]);
} finally {
  await browser.close();
  server.kill();
}
