import { scriptUrl } from "./trusted.mjs";
/** Header behaviour shared by every page. The footer links work without it. */
const header = document.getElementById("site-header");
const toggle = document.getElementById("menu-toggle");
const group = header.querySelector(".nav-group");
function setMenu(open) {
  header.dataset.menu = open ? "open" : "closed";
  toggle.setAttribute("aria-expanded", String(open));
  toggle.textContent = open ? "Închide" : "Meniu";
  // Every destination is visible in the mobile sheet.
  group.open = open;
}
setMenu(false);
toggle.addEventListener("click", (event) => {
  event.preventDefault();
  setMenu(header.dataset.menu !== "open");
});
toggle.addEventListener("keydown", (event) => {
  if (event.key !== " ") return;
  event.preventDefault();
  toggle.click();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (header.dataset.menu === "open") {
    setMenu(false);
    toggle.focus();
  } else if (group.open) {
    group.open = false;
    group.querySelector("summary").focus();
  }
});
document.addEventListener("click", (event) => {
  if (!header.contains(event.target)) {
    if (header.dataset.menu === "open") setMenu(false);
    group.open = false;
  }
});
// Visited pages keep working offline. Private routes are never cached.
if ("serviceWorker" in navigator)
  addEventListener("load", () =>
    navigator.serviceWorker.register(scriptUrl("/sw.js")).catch(() => {}),
  );
