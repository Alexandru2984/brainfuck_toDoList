/** The compiler is Brainfuck, its output is C, and a real C compiler judges it. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  closeSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TurboVM } from "../static/bf-turbo.mjs";
const program = (name) =>
  readFileSync(
    new URL(`../static/programs/${name}.bf`, import.meta.url),
    "utf8",
  );
const compiler = program("bf-to-c"),
  LIMITS = { input: 200000, output: 4000000 };
const run = (code, input = "") =>
  Buffer.from(new TurboVM(code, input, LIMITS).run());
const compile = (code, by = compiler) => run(by, code).toString();
const gcc = spawnSync("cc", ["--version"]).status === 0;
let folder;
before(() => (folder = mkdtempSync(join(tmpdir(), "bf-to-c-"))));
after(() => rmSync(folder, { recursive: true, force: true }));
function build(name, c) {
  writeFileSync(join(folder, name + ".c"), c);
  execFileSync(
    "cc",
    [
      "-O1",
      "-Wall",
      "-Werror",
      "-o",
      join(folder, name),
      join(folder, name + ".c"),
    ],
    { stdio: "pipe" },
  );
  // A file, not a pipe: programs that never read would break a pipe.
  return (input = "") => {
    const file = join(folder, "input");
    writeFileSync(file, input);
    const stdin = openSync(file);
    try {
      return execFileSync(join(folder, name), {
        stdio: [stdin, "pipe", "pipe"],
        maxBuffer: 1 << 26,
        timeout: 20000,
      });
    } finally {
      closeSync(stdin);
    }
  };
}
test("runs are joined, comments skipped and blocks indented", () => {
  assert.equal(
    compile("++ doi +\n[->+<] , .."),
    `#include <stdio.h>
static unsigned char t[30000];
int main(void) {
  int p = 0;
  t[p] += 3;
  while (t[p]) {
    t[p] -= 1;
    p = (p + 1) % 30000;
    t[p] += 1;
    p = (p + 30000 - 1) % 30000;
  }
  { int c = getchar(); t[p] = c < 0 ? 0 : c; }
  putchar(t[p]);
  putchar(t[p]);
  return 0;
}
`,
  );
});
test("long runs are split before the byte counter wraps", () => {
  const amounts = (code, pattern) =>
    [...compile(code).matchAll(pattern)].map((m) => Number(m[1]));
  for (const length of [1, 9, 10, 99, 100, 254, 255, 256, 510, 511, 700])
    for (const [symbol, pattern] of [
      ["+", /\+= (\d+);/g],
      ["-", /-= (\d+);/g],
      [">", /\(p \+ (\d+)\) %/g],
      ["<", /30000 - (\d+)\) %/g],
    ]) {
      const parts = amounts(symbol.repeat(length), pattern);
      assert.equal(
        parts.reduce((a, b) => a + b, 0),
        length,
        `${symbol} x ${length}`,
      );
      assert.equal(parts.length, Math.ceil(length / 255));
    }
});
test("unmatched brackets become a C error instead of a wrong program", () => {
  for (const code of ["[", "]", "[[]", "[]]", "][", "+[->+<"])
    assert.match(compile(code), /^#error Paranteze fara pereche$/m, code);
  assert.match(
    compile("]", program("bf-to-c-en")),
    /^#error Unmatched brackets$/m,
  );
  for (const code of ["", "[]", "[[][]]", "nimic"])
    assert.doesNotMatch(compile(code), /#error/, code);
});
test("compiled programs behave like the lab", { skip: !gcc }, () => {
  const samples = [
    ["hello", ""],
    ["fizzbuzz", ""],
    ["primes", "60"],
    ["sort-text", "brainfuck"],
    ["calculator", "7*8"],
    ["quine", ""],
    ["rot13", "Salut, lume!"],
    ["self-interpreter", ",.!A"],
  ];
  for (const [name, input] of samples) {
    const code = program(name);
    assert.deepEqual(build(name, compile(code))(input), run(code, input), name);
  }
  // Wrapping cells, a circular tape and zero at the end of input.
  for (const [i, code] of ["-.", "<+++.>.", "+,.,."].entries())
    assert.deepEqual(build("edge" + i, compile(code))("z"), run(code, "z"));
});
test(
  "the compiler compiles itself and reaches a fixed point",
  { skip: !gcc },
  () => {
    const first = compile(compiler),
      native = build("compiler", first);
    assert.equal(native(compiler).toString(), first);
    const game = program("arcade-2048");
    assert.equal(native(game).toString(), compile(game));
  },
);
