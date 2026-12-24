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
  seeding = false,
  flagging = false,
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
  if (game.scored) entry.best = Math.max(entry.best, score());
  save("bf-arcade-v1", stats);
  drawRecord();
}
function drawRecord() {
  const entry = stats[game.id];
  $("arcade-record").hidden = Boolean(game.beat);
  $("arcade-record").textContent = !entry
    ? "Niciun joc terminat încă."
    : game.scored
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
/** One node per cell, kept between frames so that focus and taps survive. */
function cells(className, columns, rows, paint) {
  let box = screen.querySelector("." + className);
  if (!box) {
    box = node("div", undefined, className);
    box.style.setProperty("--columns", columns);
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", game.name);
    for (let i = 0; i < columns * rows.length; i++) {
      const button = node("button");
      button.type = "button";
      button.tabIndex = i ? -1 : 0;
      box.append(button);
    }
    screen.replaceChildren(box);
  }
  rows.forEach((row, y) =>
    Array.from(row, (value, x) =>
      paint(box.children[y * columns + x], value, x, y),
    ),
  );
  return box;
}
function tilesView(lines) {
  const rows = lines
    .slice(0, 4)
    .filter((line) => /^[\d.]+( [\d.]+){3}\s*$/.test(line))
    .map((line) => line.trim().split(" "));
  if (rows.length !== 4) return;
  const before = Array.from(
    screen.querySelectorAll(".tiles i"),
    (tile) => tile.textContent,
  );
  const box = node("div", undefined, "tiles");
  box.setAttribute("role", "img");
  box.setAttribute(
    "aria-label",
    "Tabla, pe rânduri: " +
      rows
        .map((row) => row.map((v) => (v === "." ? "gol" : v)).join(", "))
        .join("; "),
  );
  box.append(
    ...rows.flat().map((value, i) => {
      const empty = value === ".";
      const tile = node("i", empty ? "" : value, empty ? "" : "is-tile");
      if (empty) return tile;
      tile.dataset.level = Math.min(12, Math.log2(Number(value)));
      tile.dataset.digits = value.length;
      if (before.length && !before[i]) tile.classList.add("is-new");
      return tile;
    }),
  );
  screen.replaceChildren(box);
}
function minesView(lines) {
  const rows = lines.filter((line) => /^[#F*.1-8]{9}$/.test(line));
  if (rows.length !== 9) return;
  const over = !live;
  cells("mines", 9, rows, (cell, value, x, y) => {
    const name =
      { "#": "închisă", F: "steag", "*": "mină", ".": "goală" }[value] ??
      `${value} mine în jur`;
    cell.textContent = { "#": "", F: "⚑", "*": "✹", ".": "" }[value] ?? value;
    cell.className =
      value === "#" || value === "F"
        ? "is-closed"
        : value === "*"
          ? "is-mine"
          : "is-open";
    cell.dataset.near = value;
    cell.dataset.key = "abcdefghi"[x] + (y + 1);
    cell.setAttribute(
      "aria-label",
      `Rândul ${y + 1}, coloana ${x + 1}: ${name}`,
    );
    // Open cells stay focusable, so the arrows can cross them.
    cell.setAttribute("aria-disabled", String(over || !/[#F]/.test(value)));
  });
}
function fourView(lines) {
  const rows = lines.filter((line) => /^[.XOxo]{7}$/.test(line));
  if (rows.length !== 6) return;
  const box = node("div", undefined, "four");
  for (let x = 0; x < 7; x++) {
    const pieces = rows.map((row) => row[x]);
    const column = node("button");
    column.type = "button";
    column.dataset.key = x + 1;
    column.disabled = !live || pieces[0] !== ".";
    const names = pieces
      .filter((piece) => piece !== ".")
      .reverse()
      .map((piece) => (/x/i.test(piece) ? "roșu" : "albastru"));
    column.setAttribute(
      "aria-label",
      `Coloana ${x + 1}: ${names.join(", ") || "goală"}`,
    );
    column.append(
      ...pieces.map((piece, y) => {
        const kind = { X: "is-x", O: "is-o" }[piece.toUpperCase()] ?? "is-free";
        const cell = node("i", undefined, kind);
        if (/[xo]/.test(piece)) {
          cell.classList.add("is-latest");
          cell.style.setProperty("--fall", y + 1);
        }
        return cell;
      }),
    );
    box.append(column);
  }
  const focused = screen.contains(document.activeElement)
    ? document.activeElement.dataset.key
    : undefined;
  screen.replaceChildren(box);
  if (focused) box.querySelector(`[data-key="${focused}"]`)?.focus();
}
function lifeView(lines) {
  const rows = lines.filter((line) => /^[o.]{14}$/.test(line));
  if (rows.length !== 12) return;
  const box = cells("life", 14, rows, (cell, value, x, y) => {
    const alive = value === "o";
    if (cell.ariaPressed === String(alive)) return;
    cell.className = alive ? "is-alive" : "";
    cell.dataset.key = "abcdefghijklmn"[x] + "abcdefghijkl"[y];
    cell.setAttribute("aria-pressed", String(alive));
    cell.setAttribute("aria-label", `Rândul ${y + 1}, coloana ${x + 1}`);
  });
  const [, age, count] =
    lines.join(" ").match(/Generatia: (\d+) {2}Celule: (\d+)/) ?? [];
  // Not a live region: it changes several times a second.
  if (!box.nextElementSibling) screen.append(node("p"));
  box.nextElementSibling.textContent = `Generația ${age}, celule vii: ${count}`;
}
const views = {
  board,
  grid,
  lights: grid,
  sticks,
  word,
  tiles: tilesView,
  mines: minesView,
  four: fourView,
  life: lifeView,
};
/** A result worth sending to a friend. */
function result() {
  const name = `${game.name}, un joc scris în Brainfuck`;
  if (game.scored) return `Am făcut ${score()} la ${name}.`;
  if (frame?.outcome?.kind === "won") return `Am câștigat la ${name}.`;
  return `Încearcă ${name}.`;
}
async function share() {
  const text = result(),
    url = new URL("/arcade/" + game.id, location.origin).href;
  try {
    if (navigator.share) await navigator.share({ text, url });
    else {
      await navigator.clipboard.writeText(`${text} ${url}`);
      status("Rezultatul a fost copiat. Îl poți lipi oriunde.");
    }
  } catch (error) {
    // Closing the share sheet is a choice, not a failure.
    if (error.name !== "AbortError") status(`Copiază linkul: ${url}`);
  }
}

function finish() {
  live = false;
  clearTimeout(timer);
  $("arcade-start").textContent = "Joacă din nou";
  $("arcade-pause").disabled = true;
  $("arcade-share").hidden = false;
  controls();
}
function receive(data) {
  // The first frame of a seeded game only asks for the seed, already on its way.
  if (seeding && !data.error) {
    seeding = false;
    return;
  }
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
        (game.scored ? ` Scor: ${score()}.` : ""),
    );
    return;
  }
  // A frame computed before the pause must not replace its message.
  if (paused) pauseStatus();
  else if (game.id === "2048")
    status(
      `Scor: ${score()}` +
        (frame.outcome ? ". Ai făcut 2048! Poți continua." : ""),
    );
  else if (game.scored) status(`Scor: ${score()}`);
  else if (game.id === "life") status("În mișcare");
  else if (game.id === "mines")
    status(
      `Mine: 10. Steaguri: ${frame.lines.join(" ").match(/Stegulete: (\d+)/)?.[1] ?? 0}.`,
    );
  else if (game.id === "maze")
    status(
      `Pași: ${frame.lines.join(" ").match(/Pasi: (\d+)/)?.[1] ?? 0}.` +
        (frame.lines.join(" ").includes("Ai cheia") ? " Ai cheia." : ""),
    );
  else if (game.id === "lights")
    status(`Nivelul ${frame.lines[0].match(/\d/)?.[0] ?? 1} din 5.`);
  else status("Rândul tău.");
  if (queued.length && (!game.tick || paused)) send(queued.shift());
}
function send(key) {
  busy = true;
  worker.postMessage({ key });
}
function press(key) {
  if (!live || (paused && !game.beat)) return;
  if (key === "flag") {
    flagging = !flagging;
    controls();
    return;
  }
  if (game.tick && !paused) {
    // Two turns may be queued, so quick corners are not lost between ticks.
    if (queued.length < (game.beat ? 60 : 2)) queued.push(key);
    return;
  }
  if (busy && queued.length >= (game.beat ? 60 : 3)) return;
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
    const key = queued.shift();
    // Snake keeps its heading; life goes back to its own beat after each key.
    if (!game.beat) heading = key ?? heading;
    send(key ?? game.beat ?? heading);
  }
  timer = setTimeout(
    tick,
    game.beat ? game.tick : Math.max(95, game.tick - score() * 4),
  );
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
      if (key === "flag") button.setAttribute("aria-pressed", String(flagging));
      return button;
    }),
  );
}
function stop() {
  revision++;
  clearTimeout(timer);
  worker?.terminate();
  worker = null;
  live = busy = paused = seeding = flagging = false;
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
    seeding = Boolean(game.seed);
    screen.replaceChildren();
    controls();
    $("arcade-share").hidden = true;
    $("arcade-start").textContent = "Ia-o de la capăt";
    $("arcade-pause").hidden = !game.tick;
    $("arcade-pause").disabled = false;
    $("arcade-pause").textContent = "Pauză";
    worker.postMessage({ code });
    if (game.seed) {
      const { from, count } = game.seed;
      worker.postMessage({
        key: String.fromCharCode(from + Math.floor(Math.random() * count)),
      });
    }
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
const pauseStatus = () =>
  status(game.beat ? "Pauză" : `Pauză. Scor: ${score()}`);
function pause(value = !paused) {
  if (!live || !game.tick || paused === value) return;
  paused = value;
  $("arcade-pause").textContent = paused ? "Continuă" : "Pauză";
  if (paused) pauseStatus();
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
  const current = document.querySelector('[data-game][aria-current="true"]');
  if (current)
    current.parentElement.scrollLeft =
      current.offsetLeft - current.parentElement.offsetLeft - 16;
  $("arcade-title").textContent = game.name;
  $("arcade-description").textContent = game.description;
  $("arcade-help").textContent = game.help;
  $("arcade-source").href = "/static/programs/" + game.file;
  $("arcade-source").download = game.file;
  $("arcade-start").textContent = "Joacă";
  $("arcade-start").disabled = false;
  $("arcade-pause").hidden = true;
  $("arcade-share").hidden = true;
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
$("arcade-share").addEventListener("click", share);
for (const id of ["arcade-screen", "arcade-controls"])
  $(id).addEventListener("click", (event) => {
    const button = event.target.closest("[data-key]");
    if (!button) return;
    if (game.view === "mines" && screen.contains(button)) mine(button);
    else press(button.dataset.key);
  });
function mine(cell, flag = flagging) {
  const { key, near } = cell.dataset;
  // An open cell and a flagged one have nothing to open.
  if (near === "#" || (flag && near === "F"))
    press(flag ? key.toUpperCase() : key);
}
screen.addEventListener("contextmenu", (event) => {
  const cell = event.target.closest(".mines [data-key]");
  if (!cell) return;
  event.preventDefault();
  mine(cell, true);
});
screen.addEventListener("focusin", (event) => {
  const cell = event.target.closest(".mines button, .life button");
  if (!cell) return;
  const previous = cell.parentElement.querySelector('[tabindex="0"]');
  if (previous) previous.tabIndex = -1;
  cell.tabIndex = 0;
});
/** Arrows walk over boards made of many cells, which take one tab stop. */
function walk(event) {
  const box = event.target.closest(".mines, .life");
  const step = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[event.key];
  if (!box || !step) return false;
  const columns = game.view === "life" ? 14 : 9,
    at = Array.prototype.indexOf.call(box.children, event.target),
    x = (at % columns) + step[0],
    y = Math.floor(at / columns) + step[1],
    next = x < 0 || x >= columns ? null : box.children[y * columns + x];
  if (next) {
    next.focus();
  }
  return true;
}
document.addEventListener("keydown", (event) => {
  if (!live || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest("a, input, textarea, select, summary")) return;
  if (walk(event)) {
    event.preventDefault();
    return;
  }
  const cell = event.target.closest(".mines [data-key]");
  if (cell && event.key.toLowerCase() === "f") {
    event.preventDefault();
    mine(cell, true);
    return;
  }
  // On a focused cell, space switches that cell like any other button.
  if (
    event.key === " " &&
    game.tick &&
    !event.target.closest(".life, .arcade-controls")
  ) {
    event.preventDefault();
    pause();
    return;
  }
  const key = arrows[event.key] ?? event.key.toLowerCase();
  const allowed = {
    board: /^[wasd]$/,
    tiles: /^[wasd]$/,
    word: /^[a-z]$/,
    sticks: /^[1-3]$/,
    four: /^[1-7]$/,
    life: /^[0-5]$/,
    grid: /^[1-9]$/,
    lights: /^[1-9]$/,
  }[game.view];
  if (!allowed?.test(key)) return;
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
  if (!touch || !["board", "tiles"].includes(game.view)) return;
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
select(
  location.pathname.match(/\/arcade\/([a-z0-9]+)$/)?.[1] ??
    new URLSearchParams(location.search).get("game"),
);
