import {
  detectDialect,
  dialects,
  fromDialect,
  minify,
  strip,
  targets,
  toDialect,
  transpile,
} from "./convert.mjs";
import { colorize } from "./highlight.mjs";
import { $, codeUrl, download, message, runJob } from "./studio-common.mjs";
let generated = "",
  translated = "",
  timer = 0,
  controller;
// Longer results stay complete for copy and download, but not in the preview.
const PREVIEW = 20000;

async function generate() {
  controller?.abort();
  const job = (controller = new AbortController()),
    text = $("text-input").value;
  if (!text) {
    generated = "";
    $("text-output").textContent = "";
    message("text-status", "Scrie ceva mai întâi.");
    return;
  }
  try {
    const { code } = await runJob(
      { type: "generate", text },
      { signal: job.signal },
    );
    if (job !== controller) return;
    generated = code;
    $("text-output").replaceChildren(colorize(code, -1));
    message(
      "text-status",
      `${code.length.toLocaleString("ro-RO")} de semne, verificat`,
    );
  } catch (error) {
    if (job !== controller) return;
    generated = "";
    $("text-output").textContent = "";
    message("text-status", error.message, true);
  }
}
function translate() {
  const text = $("code-input").value,
    target = $("code-target").value,
    output = $("code-output");
  translated = "";
  try {
    const dialect = detectDialect(text),
      code = dialect ? fromDialect(text, dialect) : strip(text);
    $("code-detected").textContent = dialect
      ? `Am recunoscut ${dialects[dialect].name}. Alege „Brainfuck fără comentarii” ca să îl vezi în original.`
      : "";
    if (!code) throw new Error("Nu am găsit nicio instrucțiune.");
    translated =
      target === "bf"
        ? minify(code)
        : targets[target]
          ? transpile(code, target)
          : toDialect(code, target);
    const preview = translated.slice(0, PREVIEW);
    if (target === "bf") output.replaceChildren(colorize(preview, -1));
    else output.textContent = preview;
    output.classList.toggle("is-source", Object.hasOwn(targets, target));
    message(
      "code-status",
      translated.length > PREVIEW
        ? "Previzualizare parțială. Copierea și descărcarea includ tot programul."
        : "",
    );
  } catch (error) {
    output.textContent = "";
    message("code-status", error.message, true);
  }
}
async function copy(text, id) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    message(id, "Copiat.");
  } catch {
    message(id, "Browserul a refuzat copierea. Folosește descărcarea.", true);
  }
}
$("text-input").addEventListener("input", () => {
  // The previous program no longer matches the text, so it cannot be copied.
  controller?.abort();
  controller = null;
  generated = "";
  message("text-status", "Caut varianta scurtă…");
  clearTimeout(timer);
  timer = setTimeout(generate, 220);
});
$("text-copy").addEventListener("click", () => copy(generated, "text-status"));
$("text-download").addEventListener("click", () => {
  if (generated) download("text.bf", generated);
});
$("text-lab").addEventListener("click", (event) => {
  try {
    if (!generated) throw new Error("Scrie ceva mai întâi.");
    event.currentTarget.href = codeUrl(generated);
  } catch (error) {
    event.preventDefault();
    message("text-status", error.message, true);
  }
});
$("code-input").addEventListener("input", translate);
$("code-target").addEventListener("change", translate);
$("code-copy").addEventListener("click", () => copy(translated, "code-status"));
$("code-download").addEventListener("click", () => {
  const target = $("code-target").value;
  if (translated)
    download(
      "program." +
        (targets[target]?.extension ?? (target === "bf" ? "bf" : "txt")),
      translated,
    );
});
window.addEventListener("pagehide", () => controller?.abort());
generate();
translate();
