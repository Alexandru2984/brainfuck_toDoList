/** Falling blocks in Brainfuck against a separate model, one frame at a time. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ArcadeSession } from "../static/arcade-session.mjs";
const code = readFileSync(
  new URL("../static/programs/arcade-blocks.bf", import.meta.url),
  "utf8",
);
const NAMES = "ABCDEFG"; // I O T S Z J L
/** Squares as [row, column] inside a box, turned clockwise by formula. */
const PIECES = [
  {
    size: 4,
    squares: [
      [1, 0],
      [1, 1],
      [1, 2],
      [1, 3],
    ],
    turns: 2,
    top: 1,
  },
  {
    size: 0,
    squares: [
      [0, 1],
      [0, 2],
      [1, 1],
      [1, 2],
    ],
    turns: 1,
    top: 2,
  },
  {
    size: 3,
    squares: [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
    turns: 4,
    top: 2,
  },
  {
    size: 3,
    squares: [
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
    ],
    turns: 2,
    top: 2,
  },
  {
    size: 3,
    squares: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
    turns: 2,
    top: 2,
  },
  {
    size: 3,
    squares: [
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
    turns: 4,
    top: 2,
  },
  {
    size: 3,
    squares: [
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
    turns: 4,
    top: 2,
  },
];
const turned = ({ size, squares }, times) => {
  let result = squares;
  for (let i = 0; i < times; i++)
    result = result.map(([row, column]) => [column, size - 1 - row]);
  return result;
};
class Model {
  rows = Array.from({ length: 22 }, () => ".".repeat(10));
  score = 0;
  lines = 0;
  over = false;
  bag = new Set();
  first = 0;
  second = 0;
  candidate = 0;
  constructor(seed) {
    this.first = seed.charCodeAt(0);
    this.following = this.deal();
    this.spawn();
  }
  deal() {
    if (!this.bag.size) this.bag = new Set([0, 1, 2, 3, 4, 5, 6]);
    this.first = (this.first * 5 + 17) & 255;
    this.second = (this.second + this.first) & 255;
    this.candidate = (this.candidate + this.second) % 7;
    while (!this.bag.has(this.candidate))
      this.candidate = (this.candidate + 1) % 7;
    this.bag.delete(this.candidate);
    return this.candidate;
  }
  squares(piece = this) {
    return turned(PIECES[piece.type], piece.turn).map(([row, column]) => [
      row + piece.row,
      column + piece.column,
    ]);
  }
  fits(piece) {
    return this.squares(piece).every(
      ([row, column]) => this.rows[row]?.[column] === ".",
    );
  }
  move(change) {
    const { type, turn, row, column } = this;
    const next = { type, turn, row, column, ...change };
    if (!this.fits(next)) return false;
    Object.assign(this, next);
    return true;
  }
  spawn() {
    const type = this.following;
    this.following = this.deal();
    this.falling = { type, turn: 0, row: PIECES[type].top, column: 3 };
    this.visible = this.fits(this.falling);
    if (this.visible) Object.assign(this, this.falling);
    else this.over = true;
  }
  settle() {
    for (const [row, column] of this.squares())
      this.rows[row] =
        this.rows[row].slice(0, column) +
        NAMES[this.type] +
        this.rows[row].slice(column + 1);
    const kept = this.rows.filter((row, i) => i < 2 || row.includes("."));
    const cleared = 22 - kept.length;
    while (kept.length < 22) kept.unshift(".".repeat(10));
    this.rows = kept;
    this.lines += cleared;
    this.score += [0, 100, 300, 500, 800][cleared];
    this.spawn();
  }
  press(key) {
    this.first = (this.first + key.charCodeAt(0)) & 255;
    if (key === "a") this.move({ column: this.column - 1 });
    if (key === "d") this.move({ column: this.column + 1 });
    if (key === "w")
      for (const kick of this.type ? [0, 1, -1] : [0, 1, -1, 2, -2]) {
        const turn = (this.turn + 1) % PIECES[this.type].turns;
        if (this.move({ turn, column: this.column + kick })) break;
      }
    if (key === "." || key === "s")
      if (!this.move({ row: this.row + 1 })) this.settle();
    if (key === " ") {
      while (this.move({ row: this.row + 1 }));
      this.settle();
    }
  }
  text() {
    const rows = this.rows.map((row) => [...row]);
    if (this.visible)
      for (const [row, column] of this.squares())
        rows[row][column] = NAMES[this.type];
    return (
      rows
        .slice(2)
        .map((row) => row.join("") + "\n")
        .join("") +
      `Urmeaza: ${NAMES[this.following]}\nScor: ${this.score}\nLinii: ${this.lines}\n` +
      (this.over ? "Sfarsit de joc\n" : "")
    );
  }
  /** Where a careful player would drop the current piece. */
  best() {
    let best = { cost: Infinity, keys: " " };
    for (let turn = 0; turn < PIECES[this.type].turns; turn++)
      for (let column = -2; column < 10; column++) {
        const piece = { type: this.type, turn, row: this.row, column };
        if (!this.fits(piece)) continue;
        while (this.fits({ ...piece, row: piece.row + 1 })) piece.row++;
        const squares = new Set(
          this.squares(piece).map(([r, c]) => r * 10 + c),
        );
        const full = (r, c) =>
          squares.has(r * 10 + c) || this.rows[r][c] !== ".";
        let holes = 0,
          heights = [],
          cleared = 0;
        for (let c = 0; c < 10; c++) {
          let r = 0;
          while (r < 22 && !full(r, c)) r++;
          heights.push(22 - r);
          for (; r < 22; r++) holes += !full(r, c);
        }
        for (let r = 0; r < 22; r++)
          cleared += Array.from({ length: 10 }, (_, c) => full(r, c)).every(
            Boolean,
          );
        const bumps = heights
          .slice(1)
          .reduce((sum, h, i) => sum + Math.abs(h - heights[i]), 0);
        const cost =
          heights.reduce((a, b) => a + b, 0) * 0.51 +
          holes * 3.6 +
          bumps * 0.18 -
          cleared * 7.6;
        if (cost < best.cost) {
          const slide = column - this.column;
          best = {
            cost,
            keys:
              "w".repeat((turn - this.turn + 4) % PIECES[this.type].turns) +
              (slide < 0 ? "a" : "d").repeat(Math.abs(slide)) +
              " ",
          };
        }
      }
    return best.keys;
  }
}
const chooser = (seed) => () =>
  (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8;
function play(seed, keys, limit = Infinity) {
  const session = new ArcadeSession(code),
    model = new Model(seed);
  assert.equal(session.advance().text, "\fAlege piesele: orice tasta\n");
  assert.equal(session.send(seed).text, "\f" + model.text());
  let slowest = 0,
    pressed = 0;
  while (!model.over && pressed < limit)
    for (const key of keys(model)) {
      const frame = session.send(key);
      model.press(key);
      pressed++;
      slowest = Math.max(slowest, frame.ms);
      assert.equal(frame.text, "\f" + model.text(), `${seed}: key ${pressed}`);
      assert.equal(frame.done, model.over);
      if (model.over) break;
    }
  return { model, slowest, pressed };
}
test("careless games match the model until the board is full", () => {
  for (let game = 0; game < 12; game++) {
    const next = chooser(game + 1);
    const { model } = play(String.fromCharCode(33 + game * 7), () => [
      "aadww.s d"[next() % 9],
    ]);
    assert.ok(model.over);
  }
});
test("a careful player clears single and multiple rows", () => {
  const seen = new Set();
  let last = 0;
  const { model, slowest } = play(
    "q",
    (m) => {
      seen.add(m.score - last);
      last = m.score;
      return m.best();
    },
    900,
  );
  assert.ok(model.lines > 60, `lines: ${model.lines}`);
  assert.ok(
    [100, 300].every((points) => seen.has(points)),
    [...seen].join(),
  );
  assert.ok(slowest < 1500, `slowest move: ${slowest} ms`);
});
