import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { library } from "../static/library-data.mjs";
import { BrainfuckVM } from "../static/bf-vm.mjs";
import { TurboVM } from "../static/bf-turbo.mjs";
const sources = new Map(
  library.map((p) => [
    p.id,
    readFileSync(
      new URL("../static/programs/" + p.file, import.meta.url),
      "utf8",
    ),
  ]),
);
function execute(name, input) {
  const vm = new TurboVM(sources.get(name), input);
  return new TextDecoder().decode(vm.run());
}
for (const p of library)
  test("library references: " + p.id, () => {
    for (const sample of p.cases) {
      const code = sources.get(p.id);
      const vm = p.turbo
        ? new TurboVM(code, sample.input)
        : new BrainfuckVM(code, sample.input, { history: 0, steps: 2000000 });
      const bytes = vm.run();
      assert.deepEqual(
        [...bytes],
        sample.expectedBytes ?? [
          ...new TextEncoder().encode(
            sample.expectedSource ? code : sample.expected,
          ),
        ],
      );
    }
    assert.ok(p.memory.length && p.explanation.length && p.domain);
  });
test("arithmetic algorithms cover their complete single-digit domains", () => {
  for (let a = 0; a <= 9; a++)
    for (let b = 0; b <= 9; b++) {
      assert.equal(
        execute("sort-pair", `${a}${b}`),
        [a, b].sort((a, b) => a - b).join(""),
      );
      assert.equal(
        execute("division", `${a}${b}`),
        b === 0 ? "?" : `${Math.floor(a / b)} ${a % b}`,
      );
      if (a + b <= 9)
        assert.equal(execute("calculator", `${a}+${b}`), String(a + b));
      if (a >= b)
        assert.equal(execute("calculator", `${a}-${b}`), String(a - b));
      if (a * b <= 9)
        assert.equal(execute("calculator", `${a}*${b}`), String(a * b));
    }
  for (let n = 0; n <= 6; n++)
    assert.equal(
      execute("fibonacci", String(n)),
      String([0, 1, 1, 2, 3, 5, 8][n]),
    );
  for (let n = 0; n <= 9; n++)
    assert.equal(execute("parity", String(n)), n % 2 ? "IMPAR" : "PAR");
});
test("ROT13 preserves printable ASCII outside letters and roundtrips UTF-8", () => {
  for (let code = 32; code <= 126; code++) {
    const c = String.fromCharCode(code);
    const expected =
      code >= 65 && code <= 90
        ? String.fromCharCode(65 + ((code - 65 + 13) % 26))
        : code >= 97 && code <= 122
          ? String.fromCharCode(97 + ((code - 97 + 13) % 26))
          : c;
    assert.equal(execute("rot13", c), expected);
  }
  assert.equal(execute("rot13", "Salut, 🧠"), "Fnyhg, 🧠");
  assert.equal(execute("rot13", "Hello, World!"), "Uryyb, Jbeyq!");
});
const prime = (n) => {
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return n > 1;
};
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
test("numeric studies agree with independent JavaScript implementations", () => {
  for (const limit of [0, 1, 2, 3, 4, 30, 97, 98])
    assert.equal(
      execute("primes", String(limit)),
      Array.from({ length: limit + 1 }, (_, n) => n)
        .filter(prime)
        .map((n) => n + " ")
        .join(""),
    );
  for (let n = 0; n < 256; n++)
    assert.equal(execute("binary", String(n)), n.toString(2).padStart(8, "0"));
  for (const a of [0, 1, 2, 12, 35, 128, 255])
    for (const b of [0, 1, 6, 49, 64, 254, 255])
      if (a || b)
        assert.equal(execute("gcd", `${a}\n${b}\n`), String(gcd(a, b)));
  for (let start = 1; start < 256; start++) {
    const path = [start];
    while (path.at(-1) !== 1) {
      const n = path.at(-1);
      path.push(n % 2 ? 3 * n + 1 : n / 2);
    }
    if (Math.max(...path) < 256)
      assert.equal(execute("collatz", String(start)), path.join(" ") + " ");
  }
});
test("text studies handle limits, UTF-8 and mixed case", () => {
  const long = "zyxwvutsrqponmlkjihgfedcbaZYXWVUTSRQPONMLKJ";
  assert.equal(
    execute("sort-text", long),
    [...long.slice(0, 40)].sort().join(""),
  );
  assert.equal(execute("palindrome", "Abba"), "NU");
  assert.equal(execute("palindrome", "a".repeat(40)), "DA");
  assert.equal(execute("run-length", "a".repeat(255) + "b"), "a255b1");
  assert.equal(
    execute("hexdump", "ăȘ~"),
    [...new TextEncoder().encode("ăȘ~")]
      .map((b) => b.toString(16).toUpperCase().padStart(2, "0") + " ")
      .join(""),
  );
  assert.equal(execute("morse", "aZ é"), ".- --.. / ");
  assert.equal(execute("vowels", "aeiou AEIOU bcd"), "10");
});
