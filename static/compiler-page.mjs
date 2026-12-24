/** Feeds the page's source to bf-to-c.bf; the translation itself is Brainfuck. */
import { $, message, source, runJob, download } from "./studio-common.mjs";
const FILE = "bf-to-c.bf";
// Long results stay in the file; a huge <pre> would only slow the page down.
const PREVIEW = 30000;
let result = "",
  controller = null;
async function compile() {
  controller?.abort();
  const job = (controller = new AbortController()),
    code = $("compiler-code").value,
    started = performance.now();
  message("compiler-status", "Se compilează…");
  try {
    const outer = await source(FILE);
    const { output, steps } = await runJob(
      { type: "compile", outer, code },
      { signal: job.signal, timeout: 30000 },
    );
    if (job !== controller) return;
    result = output;
    const shown = output.slice(0, PREVIEW);
    $("compiler-output").textContent =
      shown + (output.length > PREVIEW ? "\n/* … */" : "");
    const failed = output.includes("#error"),
      time = Math.round(performance.now() - started);
    message(
      "compiler-status",
      failed
        ? "Parantezele nu se potrivesc."
        : `${steps.toLocaleString("ro-RO")} de pași BF în ${time} ms`,
      failed,
    );
    for (const id of ["compiler-copy", "compiler-download"])
      $(id).disabled = false;
  } catch (error) {
    if (job === controller) message("compiler-status", error.message, true);
  }
}
$("compiler-run").addEventListener("click", compile);
$("compiler-self").addEventListener("click", async () => {
  try {
    $("compiler-code").value = (await source(FILE)).trim();
    await compile();
  } catch (error) {
    message("compiler-status", error.message, true);
  }
});
$("compiler-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(result);
    message("compiler-status", "Codul C a fost copiat.");
  } catch {
    message("compiler-status", "Copierea nu a mers. Descarcă fișierul.", true);
  }
});
$("compiler-download").addEventListener("click", () =>
  download("program.c", result),
);
compile();
