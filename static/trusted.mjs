/** The only place that may turn a string into executable script URLs. */
const allowed =
  /^\/(?:sw\.js|(?:static|assets\/[0-9a-f]+)\/(?:en\/)?[a-z-]+-worker\.mjs)$/;
const check = (value) => {
  const url = new URL(value, location.origin);
  if (url.origin !== location.origin || !allowed.test(url.pathname))
    throw new TypeError("Script neautorizat: " + url.pathname);
  return url.href;
};
const policy = globalThis.trustedTypes?.createPolicy("bf-worker", {
  createScriptURL: check,
});
export const scriptUrl = (value) =>
  policy ? policy.createScriptURL(value) : check(value);
/** Workers live beside this module, so they share its versioned folder. */
export const openWorker = (file) =>
  new Worker(scriptUrl(new URL(file, import.meta.url).href), {
    type: "module",
  });
