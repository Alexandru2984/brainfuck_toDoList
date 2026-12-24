import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("text becomes verified Brainfuck that opens in the lab", async ({
  page,
}) => {
  await page.goto("/convert");
  await page.fill("#text-input", "Bună! 🧠");
  await expect(page.locator("#text-status")).toContainText("verificat");
  const code = await page.textContent("#text-output");
  expect(code).toMatch(/^[><+\-.,[\]]+$/);
  await page.click("#text-lab");
  await expect(page).toHaveURL(/\/lab#code=/);
  await expect(page.locator("#code")).toHaveValue(code);
  await page.click("#run");
  await expect(page.locator("#output")).toHaveText("Bună! 🧠");
});
test("programs translate to languages and dialects and back", async ({
  page,
}) => {
  await page.goto("/convert");
  await page.fill("#code-input", "+++[>++<-]>.");
  await expect(page.locator("#code-output")).toContainText(
    "#include <stdio.h>",
  );
  await page.selectOption("#code-target", "python");
  const saved = page.waitForEvent("download");
  await page.click("#code-download");
  const file = await saved;
  expect(file.suggestedFilename()).toBe("program.py");
  expect(await readFile(await file.path(), "utf8")).toContain("while tape[p]:");
  await page.selectOption("#code-target", "ook");
  const ook = await page.textContent("#code-output");
  await page.selectOption("#code-target", "bf");
  await page.fill("#code-input", ook);
  await expect(page.locator("#code-detected")).toContainText("Ook!");
  await expect(page.locator("#code-output")).toHaveText("+++[>++<-]>.");
  await page.fill("#code-input", "[[");
  await page.selectOption("#code-target", "go");
  await expect(page.locator("#code-status")).toContainText("fără pereche");
});
test("music is computed by Brainfuck, plays, stops and exports", async ({
  page,
  browserName,
}) => {
  await page.goto("/music");
  await expect(page.locator(".roll-track i")).toHaveCount(30);
  // Without a sound card, only Chromium advances the audio clock.
  if (browserName === "chromium") {
    await page.click("#music-play");
    await expect(page.locator(".roll-track .is-playing")).toHaveCount(1);
    await expect(page.locator("#music-now")).not.toBeEmpty();
    await page.click("#music-play");
    await expect(page.locator(".roll-track .is-playing")).toHaveCount(0);
  }
  await page.selectOption("#music-tune", "scale");
  await expect(page.locator(".roll-track i")).toHaveCount(13);
  for (const [button, name, magic] of [
    ["#music-wav", "brainfuck.wav", "RIFF"],
    ["#music-midi", "brainfuck.mid", "MThd"],
  ]) {
    const saved = page.waitForEvent("download");
    await page.click(button);
    const file = await saved;
    expect(file.suggestedFilename()).toBe(name);
    expect((await readFile(await file.path())).subarray(0, 4).toString()).toBe(
      magic,
    );
  }
  await page.fill("#music-code", "+++.");
  await page.click("#music-play");
  await expect(page.locator("#music-status")).toContainText("durata");
});
