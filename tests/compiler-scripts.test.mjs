/** Python and JavaScript written by Brainfuck, judged by python3 and node. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  closeSync,
  mkdtempSync,
  openSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { edges, program, run, samples } from "./compiler-samples.mjs";
const compile = (code, by) => run(by, code).toString();
let folder;
before(() => (folder = mkdtempSync(join(tmpdir(), "bf-to-script-"))));
after(() => rmSync(folder, { recursive: true, force: true }));
const scripts = [
  { id: "bf-to-python", name: "Python", extension: ".py", command: "python3" },
  { id: "bf-to-js", name: "JavaScript", extension: ".cjs", command: "node" },
];
/** Run a generated script with its input coming from a file. */
function script({ command, extension }, text, input = "") {
  const file = join(folder, "script" + extension),
    data = join(folder, "script-input");
  writeFileSync(file, text);
  writeFileSync(data, input);
  const stdin = openSync(data);
  try {
    return spawnSync(command, [file], {
      stdio: [stdin, "pipe", "pipe"],
      maxBuffer: 1 << 26,
      timeout: 40000,
    });
  } finally {
    closeSync(stdin);
  }
}
for (const language of scripts) {
  const by = program(language.id),
    english = program(language.id + "-en"),
    skip = spawnSync(language.command, ["--version"]).status !== 0;
  test(`compiled ${language.name} behaves like the lab`, { skip }, () => {
    const programs = [
      // The interpreted interpreter would only make Python slow.
      ...samples.slice(0, language.name === "Python" ? -1 : undefined),
      ...edges.map((code) => [code, "z"]),
      ["+".repeat(700) + ".<" + ">".repeat(600) + "-.", ""],
    ];
    for (const [name, input] of programs) {
      const code = /[a-z]/.test(name) ? program(name) : name,
        result = script(language, compile(code, by), input);
      assert.equal(result.stderr.toString(), "", name);
      assert.deepEqual(result.stdout, run(code, input), name);
    }
  });
  test(`unmatched brackets never run as ${language.name}`, { skip }, () => {
    for (const code of [".[", "].", ".[[]", ".[]].", "].[", "+[.->+<"]) {
      const result = script(language, compile(code, by));
      assert.notEqual(result.status, 0, code);
      assert.equal(result.stdout.toString(), "", code);
    }
    assert.match(compile("]", by), /"Paranteze fara pereche"/);
    assert.match(compile("]", english), /"Unmatched brackets"/);
    assert.doesNotMatch(compile("[[][]]", by), /Paranteze/);
  });
}
test("Python is told about its limit of twenty nested loops", () => {
  const by = program("bf-to-python"),
    nested = (n) => "[".repeat(n) + "-" + "]".repeat(n) + "+.",
    limit = /^# Python accepta cel mult 20 de bucle una in alta$/gm;
  assert.equal(compile(nested(20), by).match(limit), null);
  assert.equal(compile(nested(23), by).match(limit).length, 1);
  const result = script(scripts[0], compile(nested(20), by));
  if (!result.error) assert.deepEqual([...result.stdout], [1]);
});
test("a translated compiler still compiles", () => {
  // JavaScript written by one Brainfuck program runs another one.
  const native = compile(program("bf-to-python"), program("bf-to-js")),
    sample = program("fizzbuzz"),
    result = script(scripts[1], native, sample);
  assert.equal(result.stderr.toString(), "");
  assert.equal(
    result.stdout.toString(),
    compile(sample, program("bf-to-python")),
  );
});
