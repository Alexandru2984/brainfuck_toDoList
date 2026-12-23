import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  graphicPrograms,
  decodeFrames,
  pixelBuffer,
} from "../static/graphics.mjs";
import { TurboVM } from "../static/bf-turbo.mjs";
const alive = (values, rule) =>
  Uint8Array.from(values, (_, i) => {
    const at = (offset) => (values[(i + offset + 32) % 32] ? 1 : 0);
    return (rule >> (at(-1) * 4 + at(0) * 2 + at(1))) & 1 ? 255 : 0;
  });
function automaton(rule) {
  const rows = [
    Uint8Array.from({ length: 32 }, (_, i) => (i === 16 ? 255 : 0)),
  ];
  while (rows.length < 32) rows.push(alive(rows.at(-1), rule));
  return rows.flatMap((row) => [...row]);
}
function life() {
  let grid = new Uint8Array(256);
  for (const cell of [18, 35, 49, 50, 51, 169, 170, 171]) grid[cell] = 255;
  return Array.from({ length: 8 }, () => {
    const frame = grid;
    grid = grid.map((cell, i) => {
      const count = [-17, -16, -15, -1, 1, 15, 16, 17].filter(
        (offset) => frame[(i + offset) & 255],
      ).length;
      return count === 3 || (cell && count === 2) ? 255 : 0;
    });
    return [...frame];
  });
}
const computed = {
  rule30: [automaton(30)],
  rule90: [automaton(90)],
  life: life(),
};
for (const p of graphicPrograms)
  test("BF computes pixels for " + p.id, () => {
    const code = readFileSync(
      new URL("../static/programs/" + p.file, import.meta.url),
      "utf8",
    );
    const vm = new TurboVM(code);
    const bytes = vm.run();
    const frames = decodeFrames([...bytes], p.width, p.height, p.frames);
    for (let f = 0; f < p.frames; f++)
      for (let y = 0; y < p.height; y++)
        for (let x = 0; x < p.width; x++) {
          const expected =
            {
              gradient: x * 16,
              checker: (x + y) % 2 ? 255 : 0,
              diagonal: x === y ? 255 : 0,
              pulse: f * 32,
              scanline: y === f ? 255 : 0,
            }[p.id] ?? computed[p.id][f][y * p.width + x];
          assert.equal(frames[f][y * p.width + x], expected);
        }
  });
test("frame decoding rejects malformed dimensions and payloads", () => {
  for (const [output, w, h, n] of [
    [[], 0, 8, 1],
    [[], 33, 8, 1],
    [[], 8, 8, 9],
    [[], 8, 8, 1],
    [[999], 1, 1, 1],
  ])
    assert.throws(() => decodeFrames(output, w, h, n));
  assert.deepEqual(
    [...pixelBuffer(Uint8Array.from([0, 255]))],
    [0, 0, 0, 255, 255, 255, 255, 255],
  );
});
