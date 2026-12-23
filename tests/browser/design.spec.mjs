import { test, expect } from "@playwright/test";
test("homepage machine runs a program and follows the keys", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText(
    "Un calculator întreg din opt semne",
  );
  await expect(page.locator("#machine-output")).toHaveText("Hi");
  const press = async (keys) => {
    for (const op of keys)
      await page.locator(`.machine-keys [data-op="${op}"]`).click();
  };
  await press("+++[");
  await expect(page.locator("#machine-note")).toContainText("Buclă deschisă");
  await press(">+++++++++++<-]>");
  await expect(page.locator("#machine-tape .is-current")).toHaveText("133");
  await press(".");
  await expect(page.locator("#machine-output")).toHaveText("!");
  await press("]");
  await expect(page.locator("#machine-note")).toContainText("Paranteza ]");
  await page.click("#machine-lab");
  await expect(page.locator("#code")).toHaveValue("+++[>+++++++++++<-]>.");
  expect(errors).toEqual([]);
});
test("a loop that never ends is reported instead of freezing the page", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const op of "+[]")
    await page.locator(`.machine-keys [data-op="${op}"]`).click();
  await expect(page.locator("#machine-note")).toContainText("nu se oprește");
});
test("navigation reaches every page by mouse, touch and keyboard", async ({
  page,
}, info) => {
  await page.goto("/lab");
  const mobile = info.project.name === "mobile";
  if (mobile) {
    await expect(page.locator("#site-nav")).toBeHidden();
    await page.click("#menu-toggle");
    await expect(page.locator("#menu-toggle")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(page.locator("#site-nav")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#site-nav")).toBeHidden();
    await page.click("#menu-toggle");
  } else {
    await expect(page.locator("#menu-toggle")).toBeHidden();
    await page.click(".nav-group summary");
  }
  await expect(page.locator('#site-nav [aria-current="page"]')).toHaveText(
    "Laborator",
  );
  await page.click('#site-nav a[href="/optimize"]');
  await expect(page).toHaveURL(/\/optimize$/);
});
test("editor colours code, matches brackets and accepts keypad input", async ({
  page,
}, info) => {
  await page.goto("/lab");
  await page.fill("#code", "+[>.,<-] <b>note</b>");
  await expect(page.locator(".editor-paint .op-loop").first()).toHaveText("[");
  await expect(page.locator(".editor-paint b")).toHaveCount(0);
  await page.locator("#code").press("Home");
  await page.locator("#code").press("ArrowRight");
  await expect(page.locator(".editor-paint .op-pair")).toHaveCount(2);
  if (info.project.name === "mobile") {
    await page.fill("#code", "+");
    await page.locator('.keypad button[aria-label^="."]').click();
    await expect(page.locator("#code")).toHaveValue("+.");
    await page.locator(".key-erase").click();
    await expect(page.locator("#code")).toHaveValue("+");
  }
  await page.fill("#code", "+++.");
  await page.click("#step");
  await expect(page.locator(".editor-paint .op-now")).toHaveText("+");
});
test("painted code wraps exactly like the textarea", async ({ page }) => {
  await page.goto("/lab");
  const source = "+[>.,<-] text ".repeat(60);
  await page.fill("#code", source);
  // The overlay repaints on the next animation frame.
  await expect(page.locator(".editor-paint")).toHaveText(source.trim());
  const heights = await page.evaluate(() => [
    document.querySelector(".editor-paint").scrollHeight,
    document.querySelector("#code").scrollHeight,
  ]);
  expect(Math.abs(heights[0] - heights[1])).toBeLessThanOrEqual(30);
});
