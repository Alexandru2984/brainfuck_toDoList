import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "allow" });
// The offline switch of the other engines does not reach the service worker.
test.skip(({ browserName }) => browserName !== "chromium");
const ready = (page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve, {
          once: true,
        }),
      );
  });
const cached = (page) =>
  page.evaluate(async () => {
    const paths = [];
    for (const name of await caches.keys())
      for (const request of await (await caches.open(name)).keys())
        paths.push(new URL(request.url).pathname);
    return paths;
  });
test("visited pages and games work offline, unvisited pages explain themselves", async ({
  page,
  context,
}) => {
  await page.goto("/arcade?game=xo");
  await ready(page);
  await page.reload();
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-screen [data-key]")).toHaveCount(9);
  await expect.poll(() => cached(page)).toContain("/arcade");
  await context.setOffline(true);
  await page.goto("/arcade?game=xo");
  await page.click("#arcade-start");
  await page.click('#arcade-screen [data-key="5"]');
  await expect(page.locator("#arcade-screen .is-o")).toHaveCount(1);
  await page.goto("/music");
  await expect(page.locator("h1")).toHaveText("Ești offline");
});
test("private pages and session markup never enter the offline cache", async ({
  page,
}) => {
  await page.goto("/login");
  await ready(page);
  await page.fill("#password", "browser-test-password");
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/tasks$/);
  await page.goto("/reference");
  await expect(page.locator('form[action="/logout"]')).toHaveCount(1);
  await expect.poll(() => cached(page)).toContain("/reference");
  const paths = await cached(page);
  expect(paths.filter((path) => /tasks|login|export/.test(path))).toEqual([]);
  const html = await page.evaluate(async () =>
    (await caches.match("/reference")).text(),
  );
  expect(html).not.toContain("csrf_token");
  expect(html).not.toContain("/logout");
});
test("a page that was only opened still runs programs offline", async ({
  page,
  context,
}) => {
  await page.goto("/lab");
  await ready(page);
  for (const path of ["/lab", "/arcade"]) {
    await page.goto(path);
    await expect.poll(() => cached(page)).toContain(path);
  }
  await context.setOffline(true);
  await page.goto("/lab");
  await page.click("#run");
  await expect(page.locator("#output")).toContainText("Hello World!");
  // This page was never opened: the stored arcade page starts it anyway.
  await page.goto("/arcade/hangman");
  await page.click("#arcade-start");
  await expect(page.locator("#arcade-status")).toHaveText("Rândul tău.");
});
