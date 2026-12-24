/** Render the share card and app icons from the site's own fonts and colours. */
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { base, root } from "./card.mjs";
const colours = {
  move: "#cfdcff",
  math: "#fff",
  io: "#ffdf9e",
  loop: "#b9ecdc",
};
const keys = [
  [">", "move"],
  ["<", "move"],
  ["+", "math"],
  ["-", "math"],
  [".", "io"],
  [",", "io"],
  ["[", "loop"],
  ["]", "loop"],
];
const card = (title, line) => `${base}
body{width:1200px;height:630px;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between}
h1{font:750 84px/1.04 Unbounded;letter-spacing:-.045em;max-width:1050px}
.keys{display:flex;gap:14px}.keys span{width:106px;height:106px;border-radius:24px;display:grid;place-items:center;font:700 52px Mono}
footer{display:flex;justify-content:space-between;align-items:end;font:600 29px Onest}footer b{font:700 29px Unbounded;letter-spacing:-.03em}
</style><h1>${title}</h1>
<div class="keys">${keys.map(([key, family]) => `<span style="background:${colours[family]}">${key.replaceAll("<", "&lt;")}</span>`).join("")}</div>
<footer><b>brainfuck lab</b><span>${line}</span></footer>`;
const icon = (size, scale) => `${base}
body{width:${size}px;height:${size}px;display:grid;place-items:center;font:800 ${size * scale}px/1 Mono;letter-spacing:-.12em;padding-right:${size * scale * 0.12}px}
</style><div>[+]</div>`;
const browser = await chromium.launch();
for (const [file, width, height, html] of [
  [
    "og-card.png",
    1200,
    630,
    card(
      "Un calculator întreg din opt semne",
      "Lecții, jocuri și muzică în Brainfuck",
    ),
  ],
  [
    "og-card-en.png",
    1200,
    630,
    card(
      "An entire computer from eight symbols",
      "Lessons, games and music in Brainfuck",
    ),
  ],
  ["icon-192.png", 192, 192, icon(192, 0.44)],
  ["icon-512.png", 512, 512, icon(512, 0.44)],
  // Maskable icons keep their content inside the central 80 percent.
  ["icon-maskable-512.png", 512, 512, icon(512, 0.32)],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: fileURLToPath(new URL(file, root)) });
  await page.close();
}
await browser.close();
