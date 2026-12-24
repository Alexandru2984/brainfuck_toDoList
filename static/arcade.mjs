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
// The word of the day: today's guesses, so a reload does not give new tries.
const WORD_KEY = "bf-word-v1",
  FIRST_DAY = 20811;
let typed = "",
  transcript = "",
  day = 0,
  practice = false;
const today = () => Math.floor(Date.now() / 86400000);
const wordState = () => {
  const saved = read(WORD_KEY, {})?.[game.file];
  if (saved?.day !== today()) return { ...saved, guesses: [], done: false };
  const guesses = Array.isArray(saved.guesses) ? saved.guesses : [];
  return {
    ...saved,
    guesses: guesses.filter((word) => /^[a-z]{5}$/.test(word)).slice(0, 6),
  };
};
function saveWord(change) {
  const all = read(WORD_KEY, {}) ?? {};
  save(WORD_KEY, { ...all, [game.file]: { ...wordState(), day, ...change } });
}

function status(text, error = false) {
  $("arcade-status").textContent = text;
  $("arcade-status").classList.toggle("has-error", error);
}
function record(kind) {
  const entry = (stats[game.id] ??= { played: 0, won: 0, best: 0 });
  entry.played++;
  if (kind === "won") entry.won++;
  if (game.daily) {
    const { wonDay, streak = 0 } = wordState();
    const run = kind !== "won" ? 0 : wonDay === day - 1 ? streak + 1 : 1;
    saveWord({ done: true, streak: run, ...(run && { wonDay: day }) });
    entry.best = Math.max(entry.best, run);
  }
  if (game.scored) entry.best = Math.max(entry.best, score());
  save("bf-arcade-v1", stats);
  drawRecord();
}
function drawRecord() {
  const entry = stats[game.id];
  $("arcade-record").hidden = Boolean(game.beat);
  $("arcade-record").textContent = !entry
    ? "Niciun joc terminat încă."
    : game.daily
      ? `Ghicite: ${entry.won} din ${entry.played}. Cea mai lungă serie: ${entry.best}.`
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
/** Seven shapes on two rows, only for the preview of the next piece. */
const shapes = {
  A: "####....",
  B: ".##..##.",
  C: ".#..###.",
  D: ".##.##..",
  E: "##...##.",
  F: "#...###.",
  G: "..#.###.",
};
const linesCleared = () =>
  Number(frame?.lines.join("\n").match(/Linii: (\d+)/)?.[1] ?? 0);
function blocksView(lines) {
  const rows = lines.filter((line) => /^[.A-G]{10}$/.test(line));
  if (rows.length !== 20) return;
  let box = screen.querySelector(".blocks");
  if (!box) {
    box = node("div", undefined, "blocks");
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", "Tabla de joc, 10 pe 20 de căsuțe");
    box.append(...Array.from({ length: 200 }, () => node("i")));
    const side = node("div", undefined, "blocks-side"),
      preview = node("div", undefined, "blocks-next");
    preview.append(...Array.from({ length: 8 }, () => node("i")));
    side.append(node("p", "Urmează"), preview, node("p"), node("p"));
    const both = node("div", undefined, "blocks-stage");
    both.append(box, side);
    screen.replaceChildren(both);
  }
  const paint = (cell, kind) => {
    if (cell.dataset.piece !== kind) cell.dataset.piece = kind;
  };
  Array.from(rows.join(""), (kind, i) => paint(box.children[i], kind));
  const side = box.nextElementSibling,
    next = lines.join("\n").match(/Urmeaza: ([A-G])/)?.[1];
  if (next)
    Array.from(shapes[next], (square, i) =>
      paint(side.children[1].children[i], square === "#" ? next : "."),
    );
  side.children[2].textContent = `Linii: ${linesCleared()}`;
  side.children[3].textContent = `Nivel: ${1 + Math.floor(linesCleared() / 10)}`;
}
const marks = {
  "=": ["is-exact", "la locul ei"],
  "+": ["is-present", "în alt loc"],
  "-": ["is-absent", "nu apare"],
};
const guessRows = () =>
  (frame?.lines ?? []).filter((line) => /^(?:[a-z][-+=]){5}$/.test(line));
function guessView() {
  const rows = guessRows();
  const box = node("div", undefined, "guesses");
  for (let y = 0; y < 6; y++) {
    const row = node("div");
    const done = rows[y];
    const letters = done
      ? [...done].filter((_, i) => i % 2 === 0)
      : [...(y === rows.length ? typed : "")];
    row.setAttribute("role", "img");
    row.setAttribute(
      "aria-label",
      `Rândul ${y + 1}: ` +
        (letters
          .map((c, i) => (done ? `${c} ${marks[done[2 * i + 1]][1]}` : c))
          .join(", ") || "liber"),
    );
    for (let x = 0; x < 5; x++)
      row.append(
        node(
          "i",
          letters[x]?.toUpperCase() ?? "",
          done ? marks[done[2 * x + 1]][0] : letters[x] ? "is-typed" : "",
        ),
      );
    box.append(row);
  }
  screen.replaceChildren(box);
  // The keyboard shows the best mark known for each letter.
  for (const key of $("arcade-controls").querySelectorAll("[data-key]")) {
    const known = [...rows.join("").matchAll(/(.)([-+=])/g)]
      .filter(([, c]) => c === key.dataset.key)
      .map(([, , mark]) => mark);
    const best = ["=", "+", "-"].find((mark) => known.includes(mark));
    key.classList.remove("is-exact", "is-present", "is-absent");
    if (best) key.classList.add(marks[best][0]);
  }
}
function type(key) {
  if (key === "enter") {
    if (typed.length < 5) {
      status("Scrie cinci litere.");
      return;
    }
    const guess = typed;
    typed = "";
    if (busy) queued.push(guess);
    else send(guess);
    return;
  }
  if (key === "back") typed = typed.slice(0, -1);
  else if (typed.length < 5) typed += key;
  guessView();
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
  blocks: blocksView,
  guess: guessView,
};
/** A result worth sending to a friend. */
function result() {
  if (game.daily) {
    const squares = { "=": "🟩", "+": "🟨", "-": "⬛" },
      rows = guessRows(),
      tries = frame?.outcome?.kind === "won" ? rows.length : "X";
    return (
      `${practice ? "Un cuvânt" : `${game.name} #${day - FIRST_DAY}`}, scris în Brainfuck: ${tries}/6` +
      "\n\n" +
      rows
        .map((row) =>
          row.replace(/[a-z]/g, "").replace(/./g, (m) => squares[m]),
        )
        .join("\n") +
      "\n\n"
    );
  }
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
  $("arcade-start").hidden = false;
  $("arcade-start").textContent =
    game.daily && wordState().done ? "Cuvânt la întâmplare" : "Joacă din nou";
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
  // Without a form feed, the program continues on the same screen.
  transcript = data.text.includes("\f") ? data.text : transcript + data.text;
  const text = game.daily ? transcript : data.text;
  frame = parseFrame(text);
  if (data.done) live = false;
  $("arcade-raw").textContent = text.replaceAll("\f", "");
  $("arcade-steps").textContent = data.steps.toLocaleString("ro-RO");
  $("arcade-total").textContent = data.total.toLocaleString("ro-RO");
  $("arcade-ms").textContent = data.ms.toLocaleString("ro-RO", {
    maximumFractionDigits: 1,
  });
  // A finished hangman keeps its last word: the final frame has no board.
  views[game.view](frame.lines);
  const rows = game.daily && !practice ? guessRows() : [];
  if (rows.length > wordState().guesses.length)
    saveWord({ guesses: rows.map((row) => row.replace(/[-+=]/g, "")) });
  if (data.done) {
    if (!practice && !(game.daily && wordState().done))
      record(frame.outcome?.kind);
    finish();
    if (game.daily) {
      const answer = transcript.match(/Era ([a-z]+)/)?.[1].toUpperCase();
      status(
        answer
          ? `Ai pierdut. Cuvântul era ${answer}.`
          : `Ai ghicit din ${guessRows().length}!` +
              (practice ? "" : " Mâine vine altul."),
      );
      return;
    }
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
  else if (game.daily) status(`Încercarea ${guessRows().length + 1} din 6.`);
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
  if (queued.length && (!game.tick || game.fall || paused))
    send(queued.shift());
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
  if (game.daily) {
    type(key);
    return;
  }
  if (game.tick && !game.fall && !paused) {
    // Two turns may be queued, so quick corners are not lost between ticks.
    if (queued.length < (game.beat ? 60 : 2)) queued.push(key);
    return;
  }
  if (busy && queued.length >= (game.beat ? 60 : game.fall ? 8 : 3)) return;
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
  if (game.fall) {
    // Time only adds one more key: the fall itself is decided by the program.
    if (!busy) send(game.fall);
    else if (!queued.includes(game.fall)) queued.push(game.fall);
    const level = Math.floor(linesCleared() / 10);
    timer = setTimeout(tick, Math.max(90, game.tick * 0.82 ** level));
    return;
  }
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
function keyboard() {
  const rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((letters) =>
    [...letters].map((c) => [c, c.toUpperCase(), c.toUpperCase()]),
  );
  rows[2].unshift(["enter", "Trimite cuvântul", "Enter"]);
  rows[2].push(["back", "Șterge", "⌫"]);
  return rows.map((row) => {
    const line = node("div");
    line.append(...row.map(keyButton));
    return line;
  });
}
function keyButton([key, label, text]) {
  const button = node("button", text, "ghost-button");
  button.type = "button";
  button.dataset.key = key;
  button.setAttribute("aria-label", label);
  if (key === "flag") button.setAttribute("aria-pressed", String(flagging));
  return button;
}
function controls() {
  const letters = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (l) => [l, l, l]);
  const list = game.view === "word" ? letters : game.controls;
  $("arcade-controls").className = `arcade-controls is-${game.view}`;
  $("arcade-controls").hidden = !live;
  $("arcade-controls").replaceChildren(
    ...(game.view === "guess" ? keyboard() : list.map(keyButton)),
  );
}
function stop() {
  revision++;
  clearTimeout(timer);
  worker?.terminate();
  worker = null;
  live = busy = paused = seeding = flagging = false;
  queued = [];
  typed = transcript = "";
}
/** The first key of a seeded game. The daily word uses the date instead. */
function seedKey() {
  if (game.daily) {
    const number = practice ? Math.floor(Math.random() * 256) : day % 256;
    return String.fromCharCode(97 + (number >> 4), 97 + (number & 15));
  }
  const { from, count } = game.seed;
  return String.fromCharCode(from + Math.floor(Math.random() * count));
}
async function start(random = game.daily && wordState().done) {
  stop();
  practice = random;
  day = today();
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
    seeding = Boolean(game.seed || game.daily);
    screen.replaceChildren();
    controls();
    $("arcade-share").hidden = true;
    $("arcade-start").textContent = "Ia-o de la capăt";
    // The word of the day cannot be started over, only finished.
    $("arcade-start").hidden = Boolean(game.daily) && !practice;
    $("arcade-pause").hidden = !game.tick;
    $("arcade-pause").disabled = false;
    $("arcade-pause").textContent = "Pauză";
    worker.postMessage({ code });
    if (seeding) worker.postMessage({ key: seedKey() });
    // Earlier guesses of the day are played again, so the program knows them.
    if (game.daily && !practice) queued.push(...wordState().guesses);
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
  $("arcade-start").hidden = false;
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
  // A solved word opens again on its result.
  if (game.daily && wordState().guesses.length) start(false);
}
$("arcade-start").addEventListener("click", () => start());
// A tapped key must not take the focus, or Enter would press it again.
$("arcade-controls").addEventListener("mousedown", (event) => {
  if (game.view === "guess") event.preventDefault();
});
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
  if (game.view === "guess") {
    const plain = event.key.normalize("NFD")[0].toLowerCase(),
      name = { Enter: "enter", Backspace: "back" }[event.key];
    if (event.target.closest("button") && event.key === "Enter") return;
    if (!name && !(event.key.length === 1 && /[a-z]/.test(plain))) return;
    event.preventDefault();
    if (!event.repeat || name === "back") press(name ?? plain);
    return;
  }
  if (game.fall && event.key.toLowerCase() === "p") {
    event.preventDefault();
    if (!event.repeat) pause();
    return;
  }
  // On a focused cell, space switches that cell like any other button.
  if (
    event.key === " " &&
    game.tick &&
    !game.fall &&
    !event.target.closest(".life, .arcade-controls")
  ) {
    event.preventDefault();
    pause();
    return;
  }
  const key = arrows[event.key] ?? event.key.toLowerCase();
  const allowed = {
    board: /^[wasd]$/,
    blocks: /^[wasd ]$/,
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
  // Holding a key down helps in the maze and when a block slides.
  if (event.repeat && game.id !== "maze" && !(game.fall && /[asd]/.test(key)))
    return;
  press(game.view === "word" ? key.toUpperCase() : key);
});
let touch = null;
screen.addEventListener("pointerdown", (event) => {
  touch = {
    x: event.clientX,
    y: event.clientY,
    top: event.clientY,
    time: event.timeStamp,
  };
});
/** A block follows the finger; a tap turns it and a flick drops it. */
screen.addEventListener("pointermove", (event) => {
  const board = game.fall && touch && screen.querySelector(".blocks");
  if (!board) return;
  const size = board.clientWidth / 10;
  for (; event.clientX - touch.x > size; touch.x += size) follow("d");
  for (; touch.x - event.clientX > size; touch.x -= size) follow("a");
  for (; event.clientY - touch.y > size * 1.3; touch.y += size) follow("s");
});
function follow(key) {
  touch.moved = true;
  press(key);
}
screen.addEventListener("pointerup", (event) => {
  if (touch && game.fall && screen.querySelector(".blocks")) {
    const flick =
      event.timeStamp - touch.time < 250 && event.clientY - touch.top > 50;
    if (flick || !touch.moved) press(flick ? " " : "w");
    touch = null;
    return;
  }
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
// The Back button may restore this page as it was, but without its Worker.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) select(game.id);
});
select(
  location.pathname.match(/\/arcade\/([a-z0-9]+)$/)?.[1] ??
    new URLSearchParams(location.search).get("game"),
);
