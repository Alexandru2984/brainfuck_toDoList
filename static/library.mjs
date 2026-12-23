import { library } from "./library-data.mjs";
import {
  $,
  node,
  message,
  source,
  runJob,
  download,
  showCases,
} from "./studio-common.mjs";
let current,
  code = "",
  revision = 0,
  controller;
/** Cards arrive as HTML, so the list also works without JavaScript. */
function cards() {
  const query = $("library-search").value.trim().toLocaleLowerCase("ro"),
    category = $("library-category").value;
  let shown = 0;
  for (const card of $("library-cards").children) {
    card.hidden = !(
      (category === "Toate" || card.dataset.category === category) &&
      card.textContent.toLocaleLowerCase("ro").includes(query)
    );
    if (!card.hidden) shown++;
  }
  $("library-count").textContent = shown
    ? `${shown} din ${library.length} de programe`
    : "Niciun program nu se potrivește. Încearcă alt cuvânt sau altă categorie.";
}
async function select(program, scroll = false) {
  controller?.abort();
  current = program;
  code = "";
  const version = ++revision;
  $("library-title").textContent = program.title;
  $("library-domain").textContent = program.domain;
  $("library-explanation").replaceChildren(
    ...program.explanation.map((text) => node("p", text)),
  );
  $("library-memory").replaceChildren(
    ...program.memory.map((text) => node("span", text)),
  );
  $("library-input").value = program.input;
  $("library-results").replaceChildren();
  $("library-output").textContent = "Outputul va apărea aici.";
  message("library-status", "Încarc sursa…");
  $("library-lab").href = "/lab?program=" + program.id;
  $("library-terminal-panel").hidden = program.category !== "Terminal";
  $("library-terminal").href = "/terminal?program=" + program.id;
  const url = new URL(location.href);
  url.searchParams.set("program", program.id);
  history.replaceState(null, "", url.pathname + url.search);
  try {
    const value = await source(program.file);
    if (version !== revision) return;
    code = value;
    $("library-source").textContent = code;
    message(
      "library-status",
      `${(code.match(/[><+\-.,\[\]]/g) || []).length} instrucțiuni BF. Pregătit.`,
    );
    if (scroll)
      $("library-detail").scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
  } catch (error) {
    if (version === revision) message("library-status", error.message, true);
  }
}
async function execute(testing) {
  if (!code) return;
  const version = revision;
  controller?.abort();
  controller = new AbortController();
  $("library-run").disabled = true;
  $("library-test").disabled = true;
  $("library-stop").disabled = false;
  message("library-status", testing ? "Verific exemplele…" : "Rulează…");
  try {
    const result = await runJob(
      testing
        ? { type: "evaluate", code, cases: current.cases, turbo: true }
        : {
            type: "run",
            code,
            input: $("library-input").value,
            turbo: true,
          },
      { signal: controller.signal },
    );
    if (version !== revision) return;
    if (testing) {
      showCases($("library-results"), result.results);
      message(
        "library-status",
        result.pass ? "Toate exemplele au trecut." : "Un exemplu nu a trecut.",
        !result.pass,
      );
    } else {
      $("library-output").textContent = result.output.length
        ? new TextDecoder().decode(Uint8Array.from(result.output))
        : "∅ — output gol";
      message(
        "library-status",
        `${result.steps.toLocaleString("ro-RO")} pași · ${result.output.length} octeți.`,
      );
    }
  } catch (error) {
    if (version === revision) message("library-status", error.message, true);
  } finally {
    $("library-run").disabled = false;
    $("library-test").disabled = false;
    $("library-stop").disabled = true;
  }
}
$("library-cards").addEventListener("click", (event) => {
  const id = event.target.closest("[data-program]")?.dataset.program;
  if (id)
    select(
      library.find((program) => program.id === id),
      true,
    );
});
$("library-search").addEventListener("input", cards);
$("library-category").addEventListener("change", cards);
$("library-run").addEventListener("click", () => execute(false));
$("library-test").addEventListener("click", () => execute(true));
$("library-stop").addEventListener("click", () => controller?.abort());
$("library-download").addEventListener("click", () => {
  if (code) download(current.file, code);
});
window.addEventListener("pagehide", () => controller?.abort());
const wanted = new URLSearchParams(location.search).get("category");
if ([...$("library-category").options].some((o) => o.value === wanted))
  $("library-category").value = wanted;
cards();
select(
  library.find(
    (p) => p.id === new URLSearchParams(location.search).get("program"),
  ) || library[0],
);
