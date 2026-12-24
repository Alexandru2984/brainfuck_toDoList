/** Every board game is compared with a separate model, move by move. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ArcadeSession } from "../static/arcade-session.mjs";
const code = (name) =>
  readFileSync(
    new URL(`../static/programs/arcade-${name}.bf`, import.meta.url),
    "utf8",
  );
const lines = (text) => text.slice(text.lastIndexOf("\f") + 1).split("\n");
const letter = (index) => String.fromCharCode(97 + index);
/** Repeatable choices for the test itself. */
function chooser(seed) {
  let state = seed;
  return (n) => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return (state >>> 8) % n;
  };
}
/** The generator documented in tools/build_boards.py. */
class Generator {
  first = 0;
  second = 0;
  add(text) {
    for (const c of text) this.first = (this.first + c.charCodeAt(0)) & 255;
  }
  next() {
    this.first = (this.first * 5 + 17) & 255;
    this.second = (this.second + this.first) & 255;
    return this.second;
  }
}

class Model2048 {
  board = Array(16).fill(0);
  score = 0;
  reached = false;
  random = new Generator();
  constructor(seed) {
    this.random.add(seed);
    this.spawn();
    this.spawn();
  }
  copy() {
    const twin = Object.create(Model2048.prototype);
    Object.assign(twin, this, { board: [...this.board] });
    twin.random = Object.assign(new Generator(), this.random);
    return twin;
  }
  spawn() {
    const value = this.random.next() < 26 ? 2 : 1,
      free = this.board.flatMap((v, i) => (v ? [] : [i]));
    this.board[free[Math.floor(this.random.next() / 3) % free.length]] = value;
  }
  press(key) {
    this.random.add(key);
    const cell = {
      a: (line, k) => line * 4 + k,
      d: (line, k) => line * 4 + 3 - k,
      w: (line, k) => k * 4 + line,
      s: (line, k) => (3 - k) * 4 + line,
    }[key];
    if (!cell) return false;
    let changed = false;
    for (let line = 0; line < 4; line++) {
      const tiles = [0, 1, 2, 3]
          .map((k) => this.board[cell(line, k)])
          .filter(Boolean),
        result = [];
      while (tiles.length) {
        const value = tiles.shift();
        if (value === tiles[0]) {
          tiles.shift();
          result.push(value + 1);
          this.score += 2 ** (value + 1);
          this.reached ||= value === 10;
        } else result.push(value);
      }
      for (let k = 0; k < 4; k++) {
        const value = result[k] ?? 0;
        changed ||= this.board[cell(line, k)] !== value;
        this.board[cell(line, k)] = value;
      }
    }
    if (changed) this.spawn();
    return changed;
  }
  get stuck() {
    return !this.board.some(
      (v, i) =>
        !v ||
        (i % 4 < 3 && this.board[i + 1] === v) ||
        (i < 12 && this.board[i + 4] === v),
    );
  }
  get rows() {
    return [0, 4, 8, 12].map((at) =>
      this.board
        .slice(at, at + 4)
        .map((v) => (v ? 2 ** v : "."))
        .join(" "),
    );
  }
}
/** A corner-seeking player that is good enough to reach 2048. */
const WEIGHTS = [15, 14, 13, 12, 8, 9, 10, 11, 7, 6, 5, 4, 0, 1, 2, 3];
function outlook(model, depth) {
  if (!depth)
    return model.board.reduce(
      (sum, v, i) => sum + (v ? 2 ** v * 2 ** (WEIGHTS[i] / 2) : 40),
      0,
    );
  let best = 0;
  for (const key of "adws") {
    const next = model.copy();
    if (next.press(key)) best = Math.max(best, outlook(next, depth - 1));
  }
  return best;
}
function compare2048(last, model, label) {
  const shown = lines(last.text);
  assert.deepEqual(shown.slice(0, 4), model.rows, label);
  assert.equal(shown[4], "Scor: " + model.score, label);
  assert.equal(last.text.includes("Ai facut 2048!"), model.reached, label);
  assert.equal(last.done, model.stuck, label);
  assert.equal(last.text.includes("Nu mai ai mutari"), model.stuck, label);
}
test("2048 slides, merges, scores and spawns like the model", () => {
  const next = chooser(3);
  let finished = 0;
  for (let game = 0; game < 10; game++) {
    const session = new ArcadeSession(code("2048")),
      seed = String.fromCharCode(1 + next(126)),
      model = new Model2048(seed);
    session.advance();
    let last = session.send(seed);
    compare2048(last, model, `game ${game} start`);
    for (let move = 0; !last.done; move++) {
      const key = next(30) ? "wasd"[next(4)] : "xW 1"[next(4)];
      last = session.send(key);
      model.press(key);
      compare2048(last, model, `game ${game} move ${move} ${key}`);
    }
    finished++;
  }
  assert.equal(finished, 10);
});
test("2048 can be won, continues, and prints five digit scores", () => {
  const session = new ArcadeSession(code("2048")),
    model = new Model2048("k");
  session.advance();
  let last = session.send("k");
  while (!last.done && !(model.reached && model.score > 25000)) {
    let best = "a",
      value = -1;
    for (const key of "adws") {
      const after = model.copy();
      if (!after.press(key)) continue;
      const score = outlook(after, 3);
      if (score > value) [best, value] = [key, score];
    }
    last = session.send(best);
    model.press(best);
    compare2048(last, model, `score ${model.score}`);
  }
  assert.ok(model.reached, `stopped at ${model.score}`);
});

class ModelMines {
  mines = null;
  shown = new Set();
  flags = new Set();
  lost = false;
  random = new Generator();
  constructor(seed) {
    this.random.add(seed);
  }
  around(cell) {
    const x = cell % 9,
      y = Math.floor(cell / 9),
      result = [];
    for (let v = Math.max(0, y - 1); v <= Math.min(8, y + 1); v++)
      for (let u = Math.max(0, x - 1); u <= Math.min(8, x + 1); u++)
        if (u !== x || v !== y) result.push(v * 9 + u);
    return result;
  }
  near(cell) {
    return this.around(cell).filter((other) => this.mines?.has(other)).length;
  }
  bury(cell) {
    const safe = new Set([cell, ...this.around(cell)]);
    this.mines = new Set();
    let tries = 0;
    while (this.mines.size < 10) {
      assert.ok(++tries < 2000, "the generator must find ten places");
      const value = this.random.next(),
        x = (value % 11) - 1,
        y = Math.floor(value / 11) - 1;
      if (x < 0 || y < 0 || x > 8 || y > 8) continue;
      const place = y * 9 + x;
      if (!safe.has(place)) this.mines.add(place);
    }
    return tries;
  }
  press(keys) {
    this.random.add(keys);
    const [c, r] = keys,
      flag = c < "a",
      cell = (r.charCodeAt(0) - 49) * 9 + c.toLowerCase().charCodeAt(0) - 97;
    if (flag) {
      if (this.shown.has(cell)) return;
      if (!this.flags.delete(cell)) this.flags.add(cell);
      return;
    }
    if (this.flags.has(cell)) return;
    if (!this.mines) this.bury(cell);
    const queue = [cell];
    for (const at of queue) {
      if (this.shown.has(at) || this.flags.has(at)) continue;
      this.shown.add(at);
      if (this.mines.has(at)) this.lost = true;
      else if (!this.near(at)) queue.push(...this.around(at));
    }
  }
  get won() {
    return !this.lost && this.mines !== null && this.shown.size === 71;
  }
  get rows() {
    return Array.from({ length: 9 }, (_, y) =>
      Array.from({ length: 9 }, (_, x) => {
        const cell = y * 9 + x;
        if (this.lost && this.mines.has(cell)) return "*";
        if (this.shown.has(cell)) return String(this.near(cell) || ".");
        return this.flags.has(cell) ? "F" : "#";
      }).join(""),
    );
  }
}
const spot = (cell, flag = false) => {
  const column = letter(cell % 9);
  return (flag ? column.toUpperCase() : column) + (Math.floor(cell / 9) + 1);
};
function compareMines(last, model, label) {
  const shown = lines(last.text);
  assert.deepEqual(shown.slice(0, 9), model.rows, label);
  assert.equal(shown[9], "Stegulete: " + model.flags.size, label);
  assert.equal(last.done, model.lost || model.won, label);
  assert.equal(last.text.includes("Ai calcat pe o mina"), model.lost, label);
  assert.equal(last.text.includes("Camp curatat!"), model.won, label);
}
test("minesweeper opens, floods, flags, wins and loses like the model", () => {
  const next = chooser(11),
    tally = { won: 0, lost: 0, flags: 0 };
  for (let game = 0; game < 60; game++) {
    const session = new ArcadeSession(code("mines")),
      seed = String.fromCharCode(1 + next(126)),
      model = new ModelMines(seed);
    session.advance();
    let last = session.send(seed);
    compareMines(last, model, `game ${game} start`);
    // Some games know where the mines are, so that wins are exercised too.
    const careful = game % 2 === 0;
    for (let move = 0; !last.done && move < 200; move++) {
      let cell = next(81),
        flag = next(6) === 0;
      if (careful && model.mines) {
        const open = [];
        for (let i = 0; i < 81; i++)
          if (!model.shown.has(i) && !model.mines.has(i)) open.push(i);
        cell = flag ? next(81) : open[next(open.length)];
        if (model.flags.has(cell)) flag = true;
      }
      if (flag) tally.flags++;
      const keys = spot(cell, flag);
      last = session.send(keys);
      model.press(keys);
      compareMines(last, model, `game ${game} move ${move} ${keys}`);
    }
    if (model.won) tally.won++;
    if (model.lost) tally.lost++;
  }
  assert.ok(
    tally.won > 20 && tally.lost > 15 && tally.flags > 50,
    JSON.stringify(tally),
  );
});
test("every first move of every minesweeper seed finds ten places", () => {
  let most = 0;
  for (let first = 0; first < 256; first++)
    for (let cell = 0; cell < 81; cell++) {
      const model = new ModelMines("");
      model.random.first = first;
      most = Math.max(most, model.bury(cell));
    }
  assert.ok(most < 1200, String(most));
});
test("minesweeper ignores keys outside the board", () => {
  const session = new ArcadeSession(code("mines"));
  session.advance();
  const start = lines(session.send("s").text);
  for (const keys of ["j1", "J1", "a0", "a:", "A0", "z", "5", "@", "`"])
    assert.deepEqual(lines(session.send(keys).text), start, keys);
});

const FOUR = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];
function fourWins(board, mark) {
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 7; x++)
      for (const [dx, dy] of FOUR)
        if ([0, 1, 2, 3].every((k) => board[y + dy * k]?.[x + dx * k] === mark))
          return true;
  return false;
}
const dropped = (board, column, mark) => {
  const next = board.map((row) => [...row]);
  for (let y = 5; y >= 0; y--)
    if (next[y][column] === ".") {
      next[y][column] = mark;
      return next;
    }
  return null;
};
const ORDER = [3, 2, 4, 1, 5, 0, 6];
function reply(board) {
  for (const mark of "OX")
    for (const column of ORDER) {
      const next = dropped(board, column, mark);
      if (next && fourWins(next, mark)) return column;
    }
  let fallback = -1;
  for (const column of ORDER) {
    const next = dropped(board, column, "O");
    if (!next) continue;
    fallback = column;
    const above = dropped(next, column, "X");
    if (!above || !fourWins(above, "X")) return column;
  }
  return fallback;
}
test("connect four is legal, judged correctly and never misses a win or a block", () => {
  const next = chooser(5),
    tally = { won: 0, lost: 0, draw: 0 };
  let slowest = 0;
  for (let game = 0; game < 150; game++) {
    const session = new ArcadeSession(code("four"));
    let last = session.advance(),
      board = Array.from({ length: 6 }, () => Array(7).fill(".")),
      latest = null;
    for (let done = false; !done;) {
      const shown = lines(last.text).slice(0, 6);
      assert.deepEqual(
        shown.map((row) => row.toUpperCase()),
        board.map((row) => row.join("")),
        `game ${game}`,
      );
      // Only the newest piece is written in lower case.
      const small = shown.flatMap((row, y) =>
        [...row].flatMap((c, x) => (/[xo]/.test(c) ? [`${x},${y}`] : [])),
      );
      assert.deepEqual(small, latest ? [latest] : []);
      let column = next(7);
      // Every third game plays the program's own strategy with colours swapped.
      if (game % 3 === 0 && next(5)) {
        const swapped = board.map((row) =>
          row.map((c) => ({ X: "O", O: "X" })[c] ?? c),
        );
        column = reply(swapped);
      }
      const mine = dropped(board, column, "X");
      last = session.send(String(column + 1));
      slowest = Math.max(slowest, last.ms);
      if (!mine) continue;
      board = mine;
      let expected;
      const place = (column) =>
        `${column},${board.findIndex((row) => row[column] !== ".")}`;
      latest = place(column);
      if (fourWins(board, "X")) expected = ["Ai castigat!", "won"];
      else {
        const answer = reply(board);
        board = dropped(board, answer, "O");
        latest = place(answer);
        if (fourWins(board, "O")) expected = ["Brainfuck castiga", "lost"];
        else if (!board[0].includes(".")) expected = ["Remiza", "draw"];
      }
      done = Boolean(expected);
      assert.equal(last.done, done, `game ${game}`);
      if (expected) {
        assert.ok(last.text.includes(expected[0]), last.text);
        assert.deepEqual(
          lines(last.text)
            .slice(0, 6)
            .map((row) => row.toUpperCase()),
          board.map((row) => row.join("")),
        );
        tally[expected[1]]++;
      }
    }
  }
  assert.ok(tally.lost > 60 && tally.won > 3, JSON.stringify(tally));
  assert.ok(slowest < 1000, `${slowest} ms`);
});
test("a full connect four board is a draw", () => {
  // Found by searching for a legal line of play that fills the board.
  const search = (board, moves, next) => {
    for (let tries = 0; tries < 4000; tries++) {
      let current = board,
        played = "";
      while (true) {
        const free = ORDER.filter((column) => current[0][column] === ".");
        const swapped = current.map((row) =>
          row.map((c) => ({ X: "O", O: "X" })[c] ?? c),
        );
        const column = next(8) ? reply(swapped) : free[next(free.length)];
        current = dropped(current, column, "X");
        played += column + 1;
        if (fourWins(current, "X")) break;
        current = dropped(current, reply(current), "O");
        if (fourWins(current, "O")) break;
        if (!current[0].includes(".")) return played;
      }
    }
    return null;
  };
  const moves = search(
    Array.from({ length: 6 }, () => Array(7).fill(".")),
    "",
    chooser(77),
  );
  assert.ok(moves, "a drawn game exists");
  const session = new ArcadeSession(code("four"));
  let last = session.advance();
  for (const key of moves) last = session.send(key);
  assert.ok(last.done && last.text.includes("Remiza"), last.text);
});

function generation(rows) {
  return rows.map((row, y) =>
    [...row]
      .map((c, x) => {
        let near = 0;
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++)
            if ((u || v) && rows[(y + v + 12) % 12][(x + u + 14) % 14] === "o")
              near++;
        return near === 3 || (near === 2 && c === "o") ? "o" : ".";
      })
      .join(""),
  );
}
function compareLife(last, rows, age, label) {
  const shown = lines(last.text),
    alive = rows.join("").replaceAll(".", "").length;
  assert.deepEqual(shown.slice(0, 12), rows, label);
  assert.equal(shown[12], `Generatia: ${age}  Celule: ${alive}`, label);
}
test("life follows Conway's rules on a torus, from patterns and from noise", () => {
  const next = chooser(23),
    session = new ArcadeSession(code("life"));
  let last = session.advance();
  assert.equal(lines(last.text).slice(0, 12).join("").split("o").length, 6);
  for (const pattern of "12345") {
    last = session.send(pattern);
    let rows = lines(last.text).slice(0, 12);
    assert.ok(rows.join("").includes("o"), pattern);
    for (let age = 0; age < 120; age++) {
      compareLife(last, rows, age, `pattern ${pattern} age ${age}`);
      last = session.send(" ");
      rows = generation(rows);
    }
  }
  for (let round = 0; round < 6; round++) {
    last = session.send("0");
    let rows = Array(12).fill(".".repeat(14));
    compareLife(last, rows, 0, "cleared");
    for (let i = 0; i < 60; i++) {
      const x = next(14),
        y = next(12);
      last = session.send(letter(x) + letter(y));
      rows = rows.map((row, at) =>
        at === y
          ? row.slice(0, x) + (row[x] === "o" ? "." : "o") + row.slice(x + 1)
          : row,
      );
      compareLife(last, rows, 0, `toggle ${x} ${y}`);
    }
    for (let age = 1; age < 25; age++) {
      last = session.send(" ");
      rows = generation(rows);
      compareLife(last, rows, age, `round ${round} age ${age}`);
    }
  }
  for (const keys of ["o", "am", "z", "7", "A"])
    assert.deepEqual(
      lines(session.send(keys).text).slice(0, 12),
      lines(last.text).slice(0, 12),
      keys,
    );
});
test("a glider crosses both edges of the torus and comes back", () => {
  const session = new ArcadeSession(code("life"));
  const start = lines(session.advance().text).slice(0, 12);
  let last;
  // One cell diagonally every four generations; 84 is the period of 14 x 12.
  for (let age = 1; age <= 336; age++) last = session.send(" ");
  assert.deepEqual(lines(last.text).slice(0, 12), start);
  assert.equal(lines(last.text)[12], "Generatia: 336  Celule: 5");
});
