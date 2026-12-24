/** Render the share card and app icons from the site's own fonts and colours. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
const root = new URL("../static/", import.meta.url);
const face = (name, file, range = "") =>
  `@font-face{font-family:${name};font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(new URL("fonts/" + file, root)).toString("base64")});${range}}`;
const font = (name, file) =>
  face(name, file + "-latin.woff2") +
  face(
    name,
    file + "-ro.woff2",
    "unicode-range:U+0102-0103,U+0218-021B,U+015E-0163",
  );
const base = `<style>
${font("Unbounded", "unbounded")}
${font("Mono", "jetbrains-mono")}
${font("Onest", "onest")}
*{box-sizing:border-box;margin:0}body{background:#ffb3c1;color:#2a0a15}`;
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
