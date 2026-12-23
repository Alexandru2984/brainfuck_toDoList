import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ArcadeSession } from "../static/arcade-session.mjs";
import { games, parseFrame } from "../static/arcade-data.mjs";
const code = Object.fromEntries(
  games.map((game) => [
    game.id,
    readFileSync(
      new URL("../static/programs/" + game.file, import.meta.url),
      "utf8",
    ),
  ]),
);
function play(id, keys = "") {
  const session = new ArcadeSession(code[id]);
  let last = session.advance();
  for (const key of keys) last = session.send(key);
  return { session, last, frame: parseFrame(last.text) };
}
test("snake follows an independent model tick for tick", () => {
  const W = 14,
    H = 10,
    moves = { d: [1, 0], s: [0, 1], a: [-1, 0], w: [0, -1] },
    order = "dsaw";
  let random = 7;
  const next = (n) => {
    random = (Math.imul(random, 1103515245) + 12345) >>> 0;
    return (random >>> 8) % n;
  };
  let eatenTotal = 0,
    deaths = 0;
  for (let round = 0; round < 14; round++) {
    const session = new ArcadeSession(code.snake);
    let last = session.advance(),
      body = [
        [5, 5],
        [4, 5],
        [3, 5],
      ],
      food = 5 * W + 10,
      seed = 91,
      heading = 0,
      alive = true;
    const at = ([x, y]) => y * W + x;
    for (let tick = 0; tick < 90 && alive; tick++) {
      // Mostly chase the food so growth is exercised; sometimes wander.
      const [x, y] = body[0],
        fx = food % W,
        fy = Math.floor(food / W);
      const wish =
        next(12) === 0
          ? order[next(4)]
          : fx > x
            ? "d"
            : fx < x
              ? "a"
              : fy > y
                ? "s"
                : "w";
      last = session.send(wish);
      seed = (seed + wish.charCodeAt(0)) & 255;
      const turn = order.indexOf(wish);
      if ((turn + 2) % 4 !== heading) heading = turn;
      const [dx, dy] = moves[order[heading]],
        head = [x + dx, y + dy];
      if (head[0] < 0 || head[1] < 0 || head[0] >= W || head[1] >= H)
        alive = false;
      else {
        const eats = at(head) === food;
        if (!eats) body.pop();
        if (body.some((part) => at(part) === at(head))) alive = false;
        body.unshift(head);
        if (alive && eats) {
          eatenTotal++;
          do {
            seed = (seed * 5 + 17) & 255;
            food = seed >= W * H ? seed - W * H : seed;
          } while (body.some((part) => at(part) === food));
        }
      }
      assert.equal(last.done, !alive, `round ${round} tick ${tick}`);
      if (!alive) {
        deaths++;
        assert.equal(parseFrame(last.text).outcome.kind, "over");
        break;
      }
      const rows = Array.from({ length: H }, (_, r) =>
        Array.from({ length: W }, (_, c) => {
          const cell = r * W + c;
          if (cell === at(body[0])) return "@";
          if (cell === food) return "*";
          return body.some((part) => at(part) === cell) ? "o" : " ";
        }).join(""),
      );
      const { lines } = parseFrame(last.text);
      assert.deepEqual(
        lines.slice(1, H + 1).map((line) => line.slice(1, -1)),
        rows,
        `round ${round} tick ${tick}`,
      );
      assert.equal(lines[H + 2], "Scor: " + (body.length - 3));
    }
  }
  assert.ok(eatenTotal > 20 && deaths > 3, `${eatenTotal} / ${deaths}`);
});
test("tic-tac-toe is legal and judged correctly in every reachable game", () => {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  const winner = (b, mark) =>
    lines.some((line) => line.every((cell) => b[cell] === mark));
  const cells = (text) =>
    parseFrame(text)
      .lines.slice(0, 3)
      .flatMap((line) => line.trim().split(" "));
  const tally = { won: 0, lost: 0, draw: 0 };
  const explore = (moves, before) => {
    for (let cell = 0; cell < 9; cell++) {
      if (!/\d/.test(before[cell])) continue;
      const keys = moves + (cell + 1),
        { last, frame } = play("xo", keys),
        after = cells(last.text);
      const mine = after.filter((v, i) => v === "X" && before[i] !== "X"),
        reply = after.filter((v, i) => v === "O" && before[i] !== "O");
      assert.equal(after[cell], "X", keys);
      assert.equal(mine.length, 1, keys);
      assert.ok(
        before.every((v, i) => /\d/.test(v) || v === after[i]),
        keys,
      );
      const full = !after.some((v) => /\d/.test(v));
      const expected = winner(after, "X")
        ? "won"
        : winner(after, "O")
          ? "lost"
          : full
            ? "draw"
            : undefined;
      assert.equal(frame.outcome?.kind, expected, keys);
      assert.equal(last.done, Boolean(expected), keys);
      assert.equal(
        reply.length,
        expected === "won" || (full && expected === "draw") ? 0 : 1,
        keys,
      );
      if (expected) tally[expected]++;
      else explore(keys, after);
    }
  };
  explore("", cells(play("xo").last.text));
  assert.ok(tally.lost > tally.won && tally.draw > 0, JSON.stringify(tally));
  assert.deepEqual(cells(play("xo", "11x").last.text)[0], "X");
});
test("the maze needs its key and can be solved", () => {
  const start = parseFrame(play("maze").last.text).lines.slice(0, 9);
  const width = start[0].length,
    map = start.join("");
  const step = { w: -width, s: width, a: -1, d: 1 };
  const route = (from, to, blocked) => {
    const seen = new Map([[from, ""]]),
      queue = [from];
    for (const cell of queue)
      for (const [key, delta] of Object.entries(step)) {
        const next = cell + delta;
        if (seen.has(next) || blocked.includes(map[next])) continue;
        seen.set(next, seen.get(cell) + key);
        queue.push(next);
      }
    return seen.get(to);
  };
  const at = (glyph) => map.indexOf(glyph);
  assert.equal(route(at("@"), at("E"), "#D"), undefined);
  const early = route(at("@"), at("D"), "#");
  const refused = play("maze", early);
  assert.ok(refused.last.text.includes("D"));
  assert.ok(refused.last.text.includes("Pasi: " + (early.length - 1)));
  const keys = route(at("@"), at("K"), "#D") + route(at("K"), at("E"), "#");
  const solved = play("maze", keys);
  assert.equal(solved.last.done, true);
  assert.equal(solved.frame.outcome.kind, "won");
  assert.ok(solved.last.text.includes("Pasi: " + keys.length));
});
test("every lights level is solvable by its own press pattern", () => {
  const presses = ["5", "19", "2468", "1567", "12357"];
  let keys = "";
  presses.forEach((level, i) => {
    assert.ok(play("lights", keys).last.text.includes(`Nivel ${i + 1}`));
    keys += level;
  });
  const { last, frame } = play("lights", keys);
  assert.ok(last.done);
  assert.equal(frame.outcome.kind, "won");
});
test("sticks plays optimally, refuses illegal moves and can be beaten", () => {
  const pile = (text) => Number(text.match(/Ramase: (\d+)/)?.[1] ?? 0);
  const win = play("sticks", "1");
  let last = win.last;
  while (!last.done) last = win.session.send(String(pile(last.text) % 4 || 1));
  assert.equal(parseFrame(last.text).outcome.kind, "won");
  for (const move of "23") {
    const game = play("sticks", move);
    last = game.last;
    while (!last.done) {
      assert.equal(pile(last.text) % 4, 0);
      last = game.session.send("1");
    }
    assert.equal(parseFrame(last.text).outcome.kind, "lost");
  }
  assert.equal(play("sticks", "9x").last.text, "");
});
test("hangman handles hits, repeats, misses, wins and losses", () => {
  const words = ["POINTER", "MEMORIE", "BUCLA", "OCTET", "CELULA"];
  words.forEach((word, i) => {
    const letters = [...new Set(word)].join("");
    const won = play("hangman", i + 1 + letters);
    assert.ok(won.last.done, word);
    assert.equal(won.frame.outcome.kind, "won");
    const lost = play("hangman", i + 1 + "ZZZXYW");
    assert.equal(lost.frame.outcome.kind, "lost");
    assert.ok(lost.last.text.includes("Era " + word));
    assert.ok(play("hangman", i + 1 + word[0]).last.text.includes("Vieti: 6"));
  });
});
test("EOF ends every game and unknown keys never break a session", () => {
  for (const { id } of games) {
    const { session } = play(id, "~\t");
    if (session.vm.done) continue;
    session.vm.feedInput("", true);
    assert.equal(session.advance().done, true, id);
  }
  const session = new ArcadeSession("+[]", { moveMs: 20 });
  assert.throws(() => session.advance(), /prea mult/);
  assert.throws(() => session.send("\0"), /invalidă/);
});
