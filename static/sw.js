/* Served as /sw.js with SETTINGS (asset version, files, public pages) prepended.
   Private routes are never listed, so they always go straight to the network. */
const CACHE = "bf-lab-" + SETTINGS.version;
const ASSETS = `/assets/${SETTINGS.version}/`;
const isPage = (path) =>
  SETTINGS.pages.includes(path) ||
  /^(?:\/en)?\/(?:programs|arcade)\/[a-z0-9-]+$/.test(path);

/** Pages are stored without cookies: a session never ends up in the cache. */
async function remember(path) {
  const cache = await caches.open(CACHE);
  if (await cache.match(path)) return;
  const response = await fetch(path, { credentials: "omit" });
  if (response.ok && !response.redirected) await cache.put(path, response);
  // The English modules and programs are only stored for people who use them.
  if (
    path.startsWith("/en/") &&
    !(await cache.match(ASSETS + SETTINGS.english[0]))
  )
    await cache.addAll(SETTINGS.english.map((file) => ASSETS + file));
}
async function asset(path) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(path);
  if (saved) return saved;
  const response = await fetch(path);
  if (response.ok) await cache.put(path, response.clone());
  return response;
}
async function page(event, path) {
  try {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(remember(path).catch(() => {}));
    return response;
  } catch {
    const cache = await caches.open(CACHE);
    const fallback = path.startsWith("/en/") ? "/en/offline" : "/offline";
    // The arcade page can start every game, also one that was never opened.
    const hub = path.match(/^(?:\/en)?\/arcade(?=\/)/)?.[0];
    return (
      (await cache.match(path)) ??
      (hub && (await cache.match(hub))) ??
      (await cache.match(fallback))
    );
  }
}
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          // Workers and programs load on first use, which may happen offline.
          [
            "/offline",
            "/en/offline",
            ...SETTINGS.files.map((file) => ASSETS + file),
          ].map((path) => new Request(path, { credentials: "omit" })),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("bf-lab-") && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith(ASSETS)) event.respondWith(asset(url.pathname));
  else if (event.request.mode === "navigate" && isPage(url.pathname))
    event.respondWith(page(event, url.pathname));
});
