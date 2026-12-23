import { openWorker } from "./trusted.mjs";
import { games, parseFrame } from "./arcade-data.mjs";
import { $, node, read, save, source } from "./studio-common.mjs";
const arrows = {
  ArrowUp: "w",
  ArrowLeft: "a",
  ArrowDown: "s",
  ArrowRight: "d",
};
const tiles = {
  "#": "wall",
  "@": "head",
  o: "body",
  "*": "food",
  K: "token",
  D: "door",
  E: "exit",
};
const screen = $("arcade-screen");
let game,
  worker = null,
  timer = 0,
  busy = false,
  live = false,
  paused = false,
  heading = "d",
  queued = [],
  frame = null,
  revision = 0;
const stats = read("bf-arcade-v1", {});

function status(text, error = false) {
  $("arcade-status").textContent = text;
  $("arcade-status").classList.toggle("has-error", error);
}
function record(kind) {
  const entry = (stats[game.id] ??= { played: 0, won: 0, best: 0 });
  entry.played++;
  if (kind === "won") entry.won++;
  if (game.id === "snake") entry.best = Math.max(entry.best, score());
  save("bf-arcade-v1", stats);
  drawRecord();
}
function drawRecord() {
  const entry = stats[game.id];
  $("arcade-record").textContent = !entry
    ? "Niciun joc terminat încă."
    : game.id === "snake"
      ? `Recordul tău: ${entry.best}. Jocuri: ${entry.played}.`
      : `Câștigate: ${entry.won} din ${entry.played}.`;
}
const score = () =>
  Number(frame?.lines.join("\n").match(/Scor: (\d+)/)?.[1] ?? 0);

function board(lines) {
  const rows = lines.filter((line) => line.startsWith("#")),
    width = rows[0]?.length ?? 0;
  if (!width) return;
  let grid = screen.querySelector(".board");
  if (!grid || grid.childElementCount !== rows.length * width) {
    grid = node("div", undefined, "board");
    grid.style.setProperty("--columns", width);
    grid.append(
      ...Array.from({ length: rows.length * width }, () => node("i")),
    );
    screen.replaceChildren(grid);
  }
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      const kind = tiles[row[x]] ?? "";
      const cell = grid.children[y * width + x];
      if (cell.className !== kind) cell.className = kind;
    }
  });
}
function grid(lines) {
  const cells = lines
    .slice(0, 9)
    .filter((line) => /^[\dXO.*]( [\dXO.*]){2}\s*$/.test(line))
    .flatMap((line) => line.trim().split(" "));
  if (cells.length !== 9) return;
  const box = node("div", undefined, "nine");
  cells.forEach((value, i) => {
    const lights = game.view === "lights",
      name = lights
        ? value === "*"
          ? "aprins"
          : "stins"
        : /\d/.test(value)
          ? "liberă"
          : value;
    const button = node(
      "button",
      lights || /\d/.test(value) ? "" : value === "O" ? "0" : value,
      { X: "is-x", O: "is-o", "*": "is-lit" }[value] ?? "",
    );
    button.type = "button";
    button.dataset.key = i + 1;
    button.setAttribute(
      "aria-label",
      `${lights ? "Becul" : "Căsuța"} ${i + 1}, ${name}`,
    );
    button.disabled = !live || (!lights && !/\d/.test(value));
    box.append(button);
  });
  const focused = document.activeElement?.dataset?.key;
  screen.replaceChildren(box);
  if (focused) box.querySelector(`[data-key="${focused}"]`)?.focus();
}
function sticks(lines) {
  const pile = lines.find((line) => /^\|+$/.test(line)) ?? "";
  const row = node("div", undefined, "sticks");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", `${pile.length} bețe rămase`);
  row.append(...Array.from(pile, () => node("i")));
  const reply = lines.find((line) => line.startsWith("Brainfuck ia"));
  screen.replaceChildren(
    row,
    node(
      "p",
      `${pile.length === 1 ? "A rămas un băț" : `Au rămas ${pile.length} bețe`}.${reply ? ` Brainfuck a luat ${reply.at(-1)}.` : ""}`,
    ),
  );
}
function word(lines) {
  const letters = lines.find((line) => /^[A-Z_]( [A-Z_])*\s*$/.test(line));
  if (letters) {
    const lives = Number(lines.join("\n").match(/Vieti: (\d)/)?.[1] ?? 0);
    const box = node("p", undefined, "word");
    box.setAttribute(
      "aria-label",
      "Cuvântul: " + letters.trim().replaceAll("_", "necunoscut"),
    );
    box.append(
      ...letters
        .trim()
        .split(" ")
        .map((letter) => node("span", letter === "_" ? "" : letter)),
    );
    screen.replaceChildren(
      box,
      node("p", lives === 1 ? "Mai ai o viață." : `Mai ai ${lives} vieți.`),
    );
  }
  const lost = lines.join(" ").match(/Era ([A-Z]+)/);
  if (lost)
    screen.replaceChildren(
      node("p", lost[1].split("").join(" "), "word-lost"),
      node("p", "Acesta era cuvântul."),
    );
}
const views = { board, grid, lights: grid, sticks, word };

function finish() {
  live = false;
  clearTimeout(timer);
  $("arcade-start").textContent = "Joacă din nou";
  $("arcade-pause").disabled = true;
  controls();
}
function receive(data) {
  busy = false;
  if (data.error) {
    finish();
    status(data.error, true);
    return;
  }
  frame = parseFrame(data.text);
  if (data.done) live = false;
  $("arcade-raw").textContent = data.text.replaceAll("\f", "");
  $("arcade-steps").textContent = data.steps.toLocaleString("ro-RO");
  $("arcade-total").textContent = data.total.toLocaleString("ro-RO");
  $("arcade-ms").textContent = data.ms.toLocaleString("ro-RO", {
    maximumFractionDigits: 1,
  });
  // A finished hangman keeps its last word: the final frame has no board.
  views[game.view](frame.lines);
  if (data.done) {
    record(frame.outcome?.kind);
    finish();
    status(
      (frame.outcome?.label ?? "Programul s-a încheiat.") +
        (game.id === "snake" ? ` Scor: ${score()}.` : ""),
    );
    return;
  }
  if (game.id === "snake") status(`Scor: ${score()}`);
  else if (game.id === "maze")
    status(
      `Pași: ${frame.lines.join(" ").match(/Pasi: (\d+)/)?.[1] ?? 0}.` +
        (frame.lines.join(" ").includes("Ai cheia") ? " Ai cheia." : ""),
    );
  else if (game.id === "lights")
    status(`Nivelul ${frame.lines[0].match(/\d/)?.[0] ?? 1} din 5.`);
  else status("Rândul tău.");
  if (queued.length && !game.tick) send(queued.shift());
}
function send(key) {
  busy = true;
  worker.postMessage({ key });
}
function press(key) {
  if (!live || paused) return;
  if (game.tick) {
    // Two turns may be queued, so quick corners are not lost between ticks.
    if (queued.length < 2) queued.push(key);
    return;
  }
  if (busy && queued.length >= 3) return;
  if (game.view === "word") {
    // An accepted letter leaves the keyboard, so it cannot cost two lives.
    const letter = $("arcade-controls").querySelector(`[data-key="${key}"]`);
    if (!letter) return;
    letter.remove();
  }
  if (busy) queued.push(key);
  else send(key);
}
function tick() {
  clearTimeout(timer);
  if (!live || paused) return;
  if (!busy) {
    heading = queued.shift() ?? heading;
    send(heading);
  }
  timer = setTimeout(tick, Math.max(95, game.tick - score() * 4));
}
function controls() {
  const letters = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (l) => [l, l, l]);
  const list = game.view === "word" ? letters : game.controls;
  $("arcade-controls").className = `arcade-controls is-${game.view}`;
  $("arcade-controls").hidden = !live;
  $("arcade-controls").replaceChildren(
    ...list.map(([key, label, text]) => {
      const button = node("button", text, "ghost-button");
      button.type = "button";
      button.dataset.key = key;
      button.setAttribute("aria-label", label);
      return button;
    }),
  );
}
function stop() {
  revision++;
  clearTimeout(timer);
  worker?.terminate();
  worker = null;
  live = busy = paused = false;
  queued = [];
}
async function start() {
  stop();
  const version = revision;
  $("arcade-start").disabled = true;
  status("Se încarcă programul Brainfuck…");
  try {
    const code = await source(game.file);
    if (version !== revision) return;
    worker = openWorker("arcade-worker.mjs");
    worker.onmessage = ({ data }) => receive(data);
    worker.onerror = () =>
      receive({ error: "Workerul nu a putut porni. Reîncarcă pagina." });
    live = busy = true;
    heading = "d";
    screen.replaceChildren();
    controls();
    $("arcade-start").textContent = "Ia-o de la capăt";
    $("arcade-pause").hidden = !game.tick;
    $("arcade-pause").disabled = false;
    $("arcade-pause").textContent = "Pauză";
    worker.postMessage({ code });
    if (game.view === "word")
      worker.postMessage({ key: String(1 + Math.floor(Math.random() * 5)) });
    screen.focus({ preventScroll: true });
    // On phones the board and its buttons must share the first screen.
    const stage = screen.parentElement.getBoundingClientRect();
    if (stage.bottom > innerHeight || stage.top < 0)
      screen.parentElement.scrollIntoView({ block: "start" });
    if (game.tick) timer = setTimeout(tick, 700);
  } catch (error) {
    if (version === revision) status(error.message, true);
  } finally {
    if (version === revision) $("arcade-start").disabled = false;
  }
}
function pause(value = !paused) {
  if (!live || !game.tick || paused === value) return;
  paused = value;
  $("arcade-pause").textContent = paused ? "Continuă" : "Pauză";
  if (paused) status(`Pauză. Scor: ${score()}`);
  else tick();
}
function select(id) {
  stop();
  game = games.find((g) => g.id === id) ?? games[0];
  frame = null;
  for (const link of document.querySelectorAll("[data-game]"))
    if (link.dataset.game === game.id)
      link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  $("arcade-title").textContent = game.name;
  $("arcade-description").textContent = game.description;
  $("arcade-help").textContent = game.help;
  $("arcade-source").href = "/static/programs/" + game.file;
  $("arcade-source").download = game.file;
  $("arcade-start").textContent = "Joacă";
  $("arcade-start").disabled = false;
  $("arcade-pause").hidden = true;
  $("arcade-raw").textContent = "";
  for (const id of ["arcade-steps", "arcade-total", "arcade-ms"])
    $(id).textContent = "0";
  screen.replaceChildren(node("p", game.name, "arcade-idle"));
  screen.dataset.view = game.view;
  status("");
  controls();
  drawRecord();
}
$("arcade-start").addEventListener("click", start);
$("arcade-pause").addEventListener("click", () => pause());
$("arcade-games").addEventListener("click", (event) => {
  const link = event.target.closest("[data-game]");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  history.replaceState(null, "", link.href);
  select(link.dataset.game);
});
for (const id of ["arcade-screen", "arcade-controls"])
  $(id).addEventListener("click", (event) => {
    const key = event.target.closest("[data-key]")?.dataset.key;
    if (key) press(key);
  });
document.addEventListener("keydown", (event) => {
  if (!live || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest("a, input, textarea, select, summary")) return;
  if (event.key === " " && game.tick) {
    event.preventDefault();
    pause();
    return;
  }
  const key = arrows[event.key] ?? event.key.toLowerCase();
  const allowed =
    game.view === "board"
      ? /^[wasd]$/
      : game.view === "word"
        ? /^[a-z]$/
        : game.view === "sticks"
          ? /^[1-3]$/
          : /^[1-9]$/;
  if (!allowed.test(key)) return;
  event.preventDefault();
  // Only walking through the maze benefits from holding a key down.
  if (event.repeat && game.id !== "maze") return;
  press(game.view === "word" ? key.toUpperCase() : key);
});
let touch = null;
screen.addEventListener("pointerdown", (event) => {
  touch = { x: event.clientX, y: event.clientY };
});
screen.addEventListener("pointerup", (event) => {
  if (!touch || game.view !== "board") return;
  const dx = event.clientX - touch.x,
    dy = event.clientY - touch.y;
  touch = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  press(
    Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "d" : "a") : dy > 0 ? "s" : "w",
  );
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause(true);
});
window.addEventListener("pagehide", stop);
select(new URLSearchParams(location.search).get("game"));
