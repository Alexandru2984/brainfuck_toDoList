import { colorize } from "./highlight.mjs";
import { $, message, runJob, source } from "./studio-common.mjs";
const button = $("program-run"),
  listing = $("program-source");
listing.replaceChildren(colorize(listing.textContent, -1));
let controller;
button.addEventListener("click", async () => {
  controller?.abort();
  controller = new AbortController();
  button.disabled = true;
  message("program-status", "Rulează…");
  try {
    const result = await runJob(
      {
        type: "run",
        code: await source(button.dataset.file),
        input: $("program-input").value,
        turbo: true,
      },
      { signal: controller.signal },
    );
    $("program-output").textContent = new TextDecoder().decode(
      Uint8Array.from(result.output),
    );
    message(
      "program-status",
      `${result.steps.toLocaleString("ro-RO")} pași, ${result.output.length.toLocaleString("ro-RO")} octeți de output.`,
    );
  } catch (error) {
    message("program-status", error.message, true);
  } finally {
    button.disabled = false;
  }
});
window.addEventListener("pagehide", () => controller?.abort());
