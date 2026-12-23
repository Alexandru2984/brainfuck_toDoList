import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  detectDialect,
  dialects,
  fromDialect,
  minify,
  strip,
  targets,
  textToBrainfuck,
  toDialect,
  transpile,
} from "../static/convert.mjs";
import { TurboVM } from "../static/bf-turbo.mjs";
const run = (code, input = "") =>
  new TextDecoder().decode(new TurboVM(code, input).run());
const program = (name) =>
  readFileSync(
    new URL(`../static/programs/${name}.bf`, import.meta.url),
    "utf8",
  );
test("generated programs print the exact text, including UTF-8", () => {
  for (const text of [
    "a",
    "Hello, World!",
    "Salut, București! Știi Brainfuck? 🧠",
    "\n\t\0\u0001",
    "zzzzzzzzzzzzzz",
    "ÿ".repeat(40),
    "Lorem ipsum dolor sit amet. ".repeat(20),
  ]) {
    const code = textToBrainfuck(text);
    assert.match(code, /^[><+\-.,[\]]+$/);
    assert.equal(run(code), text);
  }
  assert.equal(textToBrainfuck(""), "");
  assert.throws(() => textToBrainfuck("a".repeat(2001)), /2\.000/);
  assert.ok(textToBrainfuck("Hello, World!").length < 125);
});
test("dialects round-trip every command and are detected", () => {
  const code = strip(program("rot13")).slice(0, 4000);
  for (const id of Object.keys(dialects)) {
    const text = toDialect(code, id);
    assert.equal(fromDialect(text, id), code, id);
    assert.equal(detectDialect(text), id);
    assert.throws(() => fromDialect("nimic aici", id), /Nu am găsit/);
  }
  assert.equal(fromDialect("Ook.\nOok? Ook!Ook.", "ook"), ">.");
  assert.equal(detectDialect("+++."), null);
});
test("minify keeps behavior and removes only inert text", () => {
  const code = "salut +++>><< [-  >+<] >. +- comentariu";
  assert.equal(minify(code), "+++[->+<]>.");
  assert.equal(run(minify(code)), run(code));
});
test("translations are rejected for malformed programs and unknown targets", () => {
  for (const bad of ["[", "]", "][", "[[]"])
    assert.throws(() => transpile(bad, "c"), /fără pereche/);
  assert.throws(() => transpile("+", "constructor"), /necunoscut/);
});
const cases = [
  ["hello", "", "Hello World!\n"],
  ["reverse", "brainfuck", "kcufniarb"],
  ["sort-pair", "82", "28"],
  ["hexdump", "Hi ", "48 69 20 "],
];
// `[]` and wrap-around exercise the syntax edge cases of each target.
const edges = "[][-]-.<+.>[>+<-]+[-[]].,.,.";
const toolchains = {
  c: (dir, file) => {
    const binary = join(dir, "c.out");
    execFileSync("cc", ["-O1", "-Wall", "-Werror", "-o", binary, file]);
    return [binary];
  },
  python: (dir, file) => ["python3", file],
  javascript: (dir, file) => [process.execPath, file],
  rust: (dir, file) => {
    const binary = join(dir, "rust.out");
    execFileSync("rustc", ["-O", "-o", binary, file], { stdio: "pipe" });
    return [binary];
  },
  go: (dir, file) => {
    const binary = join(dir, "go.out");
    execFileSync("go", ["build", "-o", binary, file], {
      stdio: "pipe",
      env: { ...process.env, GOFLAGS: "-mod=mod", GO111MODULE: "off" },
    });
    return [binary];
  },
};
const available = (command) =>
  spawnSync(command, [command === "go" ? "version" : "--version"]).status === 0;
const tools = { c: "cc", python: "python3", rust: "rustc", go: "go" };
for (const id of Object.keys(targets))
  test(
    `${targets[id].name} output compiles and behaves like Brainfuck`,
    { skip: tools[id] && !available(tools[id]) && `${tools[id]} missing` },
    () => {
      const dir = mkdtempSync(join(tmpdir(), "bf-convert-"));
      try {
        const execute = (code, input) => {
          const file = join(dir, "program." + targets[id].extension);
          writeFileSync(file, transpile(code, id));
          const [command, ...args] = toolchains[id](dir, file);
          return execFileSync(command, args, { input });
        };
        for (const [name, input, expected] of cases)
          assert.equal(execute(program(name), input).toString(), expected);
        assert.deepEqual(
          new Uint8Array(execute(edges, "A")),
          new TurboVM(edges, "A").run(),
        );
      } finally {
        rmSync(dir, { recursive: true });
      }
    },
  );
