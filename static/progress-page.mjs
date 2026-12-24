import { challenges } from "./catalog.mjs";
import { lessons } from "./curriculum.mjs";
import {
  clean,
  exportText,
  importText,
  KEYS,
  merge,
  summary,
} from "./progress.mjs";
import { $, download, message, node, read, save } from "./studio-common.mjs";
const today = () => new Date().toISOString().slice(0, 10);
const load = () =>
  clean(
    Object.fromEntries(
      Object.entries(KEYS).map(([name, key]) => [name, read(key, null)]),
    ),
  );
const store = (data) =>
  Object.entries(KEYS).every(([name, key]) => save(key, data[name]));
function render() {
  const data = load(),
    stats = summary(data, today());
  $("progress-lessons").textContent =
    `${data.lessons.length} / ${lessons.length}`;
  $("progress-challenges").textContent =
    `${data.challenges.length} / ${challenges.length}`;
  $("progress-streak").textContent = stats.current;
  $("progress-wins").textContent = stats.wins;
  $("progress-streak-note").textContent =
    `Cea mai lungă serie: ${stats.longest}. Zile rezolvate: ${stats.solvedDays}.`;
  $("progress-achievements").replaceChildren(
    ...stats.achievements.map(({ name, how, value, goal, done }) => {
      const item = node("li", undefined, done ? "is-done" : "");
      const meter = document.createElement("progress");
      meter.max = goal;
      meter.value = value;
      meter.setAttribute("aria-label", name);
      item.append(
        node("h3", name),
        node("p", how),
        done ? node("p", "Obținut", "earned") : meter,
      );
      if (!done) item.append(node("small", `${value} / ${goal}`));
      return item;
    }),
  );
}
$("progress-export").addEventListener("click", () => {
  download(
    `brainfuck-lab-${today()}.json`,
    exportText(load()),
    "application/json",
  );
  message("progress-status", "Export creat.");
});
$("progress-import").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 200000) throw new Error("Fișierul este prea mare.");
    const data = merge(load(), importText(await file.text()));
    if (!store(data)) throw new Error("Browserul nu permite stocarea locală.");
    render();
    message(
      "progress-status",
      "Progres importat. S-a păstrat cel mai bun rezultat din ambele surse.",
    );
  } catch (error) {
    message("progress-status", error.message, true);
  }
});
$("progress-reset").addEventListener("click", () =>
  $("progress-dialog").showModal(),
);
$("progress-dialog").addEventListener("close", () => {
  if ($("progress-dialog").returnValue !== "reset") return;
  try {
    for (const key of [...Object.values(KEYS), "bf-word-v1"])
      localStorage.removeItem(key);
  } catch {
    message("progress-status", "Browserul nu permite stocarea locală.", true);
    return;
  }
  render();
  message("progress-status", "Progresul a fost șters de pe acest dispozitiv.");
});
render();
// Another tab may finish a lesson or a game while this page is open.
window.addEventListener("storage", render);
