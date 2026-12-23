import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { BrainfuckVM } from "../static/bf-vm.mjs";
import { TurboVM, compile } from "../static/bf-turbo.mjs";
import { library } from "../static/library-data.mjs";
const source = (file) =>
  readFile(new URL("../static/programs/" + file, import.meta.url), "utf8");
function agree(code, input = "", limits = {}) {
  const reference = new BrainfuckVM(code, input, {
      history: 0,
      profiling: false,
      ...limits,
    }),
    turbo = new TurboVM(code, input, limits);
  const expected = reference.run(),
    actual = turbo.run(),
    label = JSON.stringify([code.slice(0, 120), input]);
  assert.deepEqual(actual, expected, label);
  assert.equal(turbo.steps, reference.steps, "steps " + label);
  assert.equal(turbo.ptr, reference.ptr, "pointer " + label);
  assert.deepEqual(turbo.tape, reference.tape, "tape " + label);
}
test("turbo matches the reference on every library case, step for step", async () => {
  for (const program of library.filter((p) => !p.turbo)) {
    const code = await source(program.file);
    for (const sample of program.cases) agree(code, sample.input);
  }
});
test("turbo recognizes loops without changing their edge cases", () => {
  for (const code of [
    "+++[-]",
    "+++[+]",
    "---[+]",
    "[-]",
    "+++++[>+++<-]",
    "+++++[->+>++<<]",
    "-[>-<-]",
    "+++[>+<+]",
    "<+++[>++<-]",
    "<+++[<++>-]",
    "+>+>+>+[<]",
    "+[>]",
    "<+<+<+>>[<]",
    "+++[>+++[>+<-]<-]",
    "++[>[-]+<-]",
    "+-+-[>+<-]><><",
    "+++[>+-<-]",
    "++++[>++<--]",
    "",
    "comments only",
  ])
    agree(code);
});
test("turbo matches the reference on random bounded programs", () => {
  let seed = 20261223;
  const random = (n) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) % n;
  };
  let compared = 0;
  for (let i = 0; i < 4000; i++) {
    let depth = 0,
      code = "";
    for (let j = 0; j < 40; j++) {
      const op = "+-<>+-<>.,[]"[random(12)];
      if (op === "]" && !depth) continue;
      depth += op === "[" ? 1 : op === "]" ? -1 : 0;
      code += op;
    }
    code += "]".repeat(depth);
    const reference = new BrainfuckVM(code, "ab\u00ff", {
      history: 0,
      profiling: false,
      steps: 3000,
      cells: 97,
    });
    try {
      reference.run();
    } catch {
      continue;
    }
    agree(code, "ab\u00ff", { cells: 97, steps: 3000 });
    compared++;
  }
  assert.ok(compared > 2500, `only ${compared} programs terminated`);
});
test("turbo folds runs and loops into single operations", () => {
  assert.equal(compile("+++++>>>[-]").op.length, 3);
  assert.equal(compile("+++[>++<-]").op.length, 2);
  assert.equal(compile("[>]").op.length, 1);
});
test("turbo stops runaway programs and reports malformed brackets", () => {
  assert.throws(() => new TurboVM("]"), /fără pereche/);
  assert.throws(() => new TurboVM("[["), /fără pereche/);
  assert.throws(
    () => new TurboVM("+[>+]", "", { steps: 100000 }).run(),
    /Limita de/,
  );
  assert.throws(() => new TurboVM("+[.]", "", { output: 100 }).run(), /output/);
  assert.throws(() => new TurboVM("+[>]", "", { cells: 1 }).run(), /opri/);
});
test("turbo waits for interactive input and resumes at the same instruction", () => {
  const vm = new TurboVM(",[.,]", "", { interactive: true });
  assert.equal(vm.slice(), false);
  assert.equal(vm.waiting, true);
  vm.feedInput("A");
  vm.slice();
  assert.deepEqual([...vm.takeOutput()], [65]);
  assert.equal(vm.waiting, true);
  vm.feedInput("B", true);
  while (vm.slice());
  assert.deepEqual([...vm.output], [66]);
  assert.equal(vm.done, true);
});
test("every shipped program compiles", async () => {
  for (const file of await readdir(
    new URL("../static/programs/", import.meta.url),
  ))
    assert.ok(compile(await source(file)).op.length > 0, file);
});
