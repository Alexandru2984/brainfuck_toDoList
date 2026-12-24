/** The hero is a real Brainfuck machine: it plays a program or follows the keys. */
import { BrainfuckVM } from "./bf-vm.mjs";
import { dailyPuzzle } from "./daily.mjs";
import { colorize } from "./highlight.mjs";
import { codeUrl } from "./studio-common.mjs";
const $ = (id) => document.getElementById(id);
const demo = "++++++++[>+++++++++>+++++++++++++<<-]>.>+.";
const notes = {
  ">": "Pointerul a trecut la celula din dreapta.",
  "<": "Pointerul a trecut la celula din stânga.",
  "+": "Celula curentă a crescut cu 1.",
  "-": "Celula curentă a scăzut cu 1. Sub 0 urmează 255.",
  ".": "Celula a ajuns în output ca octet. 65 înseamnă A.",
  ",": "Aici nu există input, deci celula a devenit 0.",
};
const limits = { history: 0, profiling: false, steps: 20000, cells: 30000 };
let code = demo,
  vm = null,
  timer = 0;
const still = matchMedia("(prefers-reduced-motion: reduce)");

function draw(pc = -1) {
  $("machine-code").replaceChildren(colorize(code, vm?.positions[pc] ?? -1));
  $("machine-lab").href = codeUrl(code);
  if (!vm) return;
  const start = Math.max(0, Math.min(vm.ptr - 2, vm.tape.length - 7));
  $("machine-tape").replaceChildren(
    ...Array.from({ length: 7 }, (_, i) => {
      const cell = document.createElement("span"),
        index = document.createElement("small");
      index.textContent = start + i;
      cell.append(index, String(vm.tape[start + i]));
      if (start + i === vm.ptr) cell.className = "is-current";
      return cell;
    }),
  );
  $("machine-output").textContent = new TextDecoder().decode(
    Uint8Array.from(vm.output),
  );
}
function stop() {
  clearTimeout(timer);
  timer = 0;
  $("machine-play").textContent = "Rulează";
}
function tick() {
  if (!vm.step()) {
    draw();
    $("machine-note").textContent =
      `Gata: ${vm.steps} pași. Apasă o tastă ca să scrii propriul program.`;
    stop();
    return;
  }
  draw(vm.pc);
  timer = setTimeout(tick, 55);
}
function play() {
  stop();
  try {
    vm = new BrainfuckVM(code, "", limits);
  } catch (error) {
    $("machine-note").textContent = error.message;
    return;
  }
  $("machine-play").textContent = "Oprește";
  $("machine-note").textContent =
    "Semnul marcat este instrucțiunea care urmează.";
  tick();
}
function press(op) {
  stop();
  if (code === demo || code.length >= 160) code = "";
  code += op;
  const depth = [...code].reduce(
    (level, sign) =>
      level < 0 ? level : level + (sign === "[") - (sign === "]"),
    0,
  );
  if (depth < 0) {
    code = code.slice(0, -1);
    $("machine-note").textContent =
      "Paranteza ] are nevoie de o buclă deschisă cu [.";
    return;
  }
  if (depth > 0) {
    $("machine-note").textContent =
      "Buclă deschisă. Adaugă corpul ei și închide cu ].";
    draw();
    return;
  }
  try {
    vm = new BrainfuckVM(code, "", limits);
    vm.run();
    $("machine-note").textContent =
      op === "]" ? `Bucla s-a încheiat după ${vm.steps} pași.` : notes[op];
  } catch {
    $("machine-note").textContent =
      "Bucla nu se oprește. Verifică dacă celula ajunge la 0, apoi golește.";
  }
  draw();
}
for (const key of document.querySelectorAll(".machine-keys .key"))
  key.addEventListener("click", () => press(key.dataset.op));
$("machine-play").addEventListener("click", () => (timer ? stop() : play()));
$("machine-clear").addEventListener("click", () => {
  stop();
  code = "";
  vm = new BrainfuckVM("", "", limits);
  $("machine-note").textContent = "Bandă goală. Încearcă + de câteva ori.";
  draw();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && timer) stop();
});
draw();
if (!still.matches) play();
const daily = $("home-daily");
if (daily) {
  const puzzle = dailyPuzzle(new Date().toISOString().slice(0, 10));
  const title = puzzle.title.replace(/[^?!]$/, "$&.");
  daily.textContent = `Azi: ${title} ${puzzle.prompt}`;
}
