/** Feeds the page's source to a compiler written in Brainfuck; only text passes here. */
import { $, message, source, runJob, download } from "./studio-common.mjs";
const targets = {
  c: {
    file: "bf-to-c.bf",
    name: "program.c",
    error: "#error",
    note: "/* … */",
  },
  python: {
    file: "bf-to-python.bf",
    name: "program.py",
    error: "raise SystemExit(",
    note: "# …",
  },
  js: {
    file: "bf-to-js.bf",
    name: "program.cjs",
    error: "throw new Error(",
    note: "// …",
  },
};
// Long results stay in the file; a huge <pre> would only slow the page down.
const PREVIEW = 30000;
let result = "",
  target = targets.c,
  controller = null;
function choose(id) {
  target = targets[id] ?? targets.c;
  $("compiler-target").value = targets[id] ? id : "c";
  $("compiler-download").textContent = `Descarcă ${target.name}`;
  for (const command of document.querySelectorAll("[data-run]"))
    command.hidden = targets[command.dataset.run] !== target;
}
async function compile() {
  controller?.abort();
  const job = (controller = new AbortController()),
    { file, error: marker, note } = target,
    code = $("compiler-code").value,
    started = performance.now();
  message("compiler-status", "Se compilează…");
  try {
    const outer = await source(file);
    const { output, steps } = await runJob(
      { type: "compile", outer, code },
      { signal: job.signal, timeout: 30000 },
    );
    if (job !== controller) return;
    result = output;
    $("compiler-output").textContent =
      output.slice(0, PREVIEW) + (output.length > PREVIEW ? `\n${note}` : "");
    const time = Math.round(performance.now() - started),
      failed = output.includes(marker),
      deep = output.includes("# Python accepta");
    message(
      "compiler-status",
      failed
        ? "Parantezele nu se potrivesc."
        : deep
          ? "Python acceptă cel mult 20 de bucle una în alta. Alege C sau JavaScript."
          : `${steps.toLocaleString("ro-RO")} de pași BF în ${time} ms`,
      failed || deep,
    );
    for (const id of ["compiler-copy", "compiler-download"])
      $(id).disabled = false;
  } catch (error) {
    if (job === controller) message("compiler-status", error.message, true);
  }
}
$("compiler-run").addEventListener("click", compile);
$("compiler-target").addEventListener("change", (event) => {
  choose(event.target.value);
  compile();
});
$("compiler-self").addEventListener("click", async () => {
  try {
    $("compiler-code").value = (await source(target.file)).trim();
    await compile();
  } catch (error) {
    message("compiler-status", error.message, true);
  }
});
$("compiler-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(result);
    message("compiler-status", "Codul a fost copiat.");
  } catch {
    message("compiler-status", "Copierea nu a mers. Descarcă fișierul.", true);
  }
});
$("compiler-download").addEventListener("click", () =>
  download(target.name, result),
);
choose(new URLSearchParams(location.search).get("to"));
compile();
