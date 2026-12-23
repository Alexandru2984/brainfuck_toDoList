import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  clean,
  exportText,
  importText,
  merge,
  streaks,
  summary,
} from "../static/progress.mjs";
import { build } from "../tools/build_programs.mjs";
const record = (length, steps = 10, cells = 1) => ({ length, steps, cells });
test("streaks count consecutive UTC days and survive until tomorrow", () => {
  const days = ["2026-12-30", "2026-12-31", "2027-01-01"];
  assert.deepEqual(streaks(days, "2027-01-01"), { current: 3, longest: 3 });
  assert.deepEqual(streaks(days, "2027-01-02"), { current: 3, longest: 3 });
  assert.deepEqual(streaks(days, "2027-01-03"), { current: 0, longest: 3 });
  assert.deepEqual(
    streaks(["2028-02-28", "2028-02-29", "2028-03-02"], "2028-03-02"),
    {
      current: 1,
      longest: 2,
    },
  );
  assert.deepEqual(streaks([], "2027-01-01"), { current: 0, longest: 0 });
});
test("hostile or damaged progress is reduced to known fields", () => {
  const empty = { lessons: [], challenges: [], daily: {}, arcade: {} };
  for (const raw of [null, 5, "x", [], { lessons: {}, daily: [], arcade: 1 }])
    assert.deepEqual(clean(raw), empty);
  const data = clean({
    lessons: ["cells", "cells", "<img src=x>", "__proto__"],
    challenges: ["letter", 7],
    daily: {
      "2026-12-01": record(5),
      "2026-02-31": record(5),
      "2026-12-02": record(-1),
      "2026-12-03": { ...record(5), code: "+++" },
      constructor: record(1),
    },
    arcade: {
      snake: { played: 3, won: 0, best: 12, extra: 1 },
      xo: { played: 1, won: 2, best: 0 },
      doom: { played: 1, won: 1, best: 1 },
    },
  });
  assert.deepEqual(data, {
    lessons: ["cells"],
    challenges: ["letter"],
    daily: { "2026-12-01": record(5), "2026-12-03": record(5) },
    arcade: { snake: { played: 3, won: 0, best: 12 } },
  });
});
test("exports round-trip and merging never loses a better result", () => {
  const a = clean({
    lessons: ["cells"],
    daily: { "2026-12-01": record(5, 90) },
    arcade: { snake: { played: 2, won: 0, best: 9 } },
  });
  const b = clean({
    lessons: ["pointer"],
    daily: { "2026-12-01": record(8, 40), "2026-12-02": record(3) },
    arcade: { snake: { played: 1, won: 0, best: 20 } },
  });
  assert.deepEqual(importText(exportText(a)), a);
  const merged = merge(a, b);
  assert.deepEqual(merged, merge(b, a));
  assert.deepEqual(merged.lessons, ["cells", "pointer"]);
  assert.deepEqual(merged.daily["2026-12-01"], record(5, 40));
  assert.equal(merged.arcade.snake.best, 20);
  for (const [text, reason] of [
    ["{", /JSON/],
    ["null", /export/],
    ["{}", /export/],
    [" ".repeat(200001), /mare/],
  ])
    assert.throws(() => importText(text), reason);
});
test("achievements unlock exactly at their goal", () => {
  const done = (data) =>
    summary(clean(data), "2026-12-03")
      .achievements.filter((item) => item.done)
      .map((item) => item.name);
  assert.deepEqual(done({}), []);
  assert.deepEqual(done({ lessons: ["cells"] }), ["Primul octet"]);
  assert.deepEqual(
    done({
      daily: Object.fromEntries(
        ["2026-12-01", "2026-12-02", "2026-12-03"].map((d) => [d, record(1)]),
      ),
    }),
    ["Obicei"],
  );
  assert.deepEqual(
    done({ arcade: { snake: { played: 1, won: 0, best: 10 } } }),
    ["Șarpe hrănit"],
  );
});
test("server program data matches the browser library", () => {
  assert.equal(
    readFileSync(new URL("../data/programs.json", import.meta.url), "utf8"),
    build(),
  );
});
