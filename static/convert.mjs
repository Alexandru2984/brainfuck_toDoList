/** Text generation, transpilers and dialects. No DOM, so everything is testable. */
import { TurboVM } from "./bf-turbo.mjs";
const commands = "><+-.,[]";
export const strip = (source) => source.replace(/[^><+\-.,[\]]/g, "");
const repeat = (delta, up, down) =>
  (delta < 0 ? down : up).repeat(Math.abs(delta));
/** Shortest signed distance between bytes, using wrap-around. */
const distance = (from, to) => {
  const forward = (to - from) & 255;
  return forward > 128 ? forward - 256 : forward;
};
/** Greedy choice of the cheapest cell for each byte; `write` receives the moves. */
function walk(bytes, bank, write) {
  const values = [...bank];
  let at = 0,
    length = 0;
  for (const byte of bytes) {
    let best = 0,
      cost = Infinity;
    for (let i = 0; i < values.length; i++) {
      const total = Math.abs(distance(values[i], byte)) + Math.abs(i - at);
      if (total < cost) {
        cost = total;
        best = i;
      }
    }
    write?.(best - at, distance(values[best], byte));
    length += cost + 1;
    values[best] = byte;
    at = best;
  }
  return length;
}
/** `loops` turns fill one cell per factor, so common bytes start nearby. */
const bankOf = (loops, factors) => [
  0,
  ...factors.map((f) => (f * loops) & 255),
];
const costOf = (bytes, loops, factors) =>
  (factors.length
    ? loops + 3 + factors.reduce((sum, factor) => sum + factor + 2, 0)
    : 0) + walk(bytes, bankOf(loops, factors));
function render(bytes, loops, factors) {
  let code = factors.length
    ? "+".repeat(loops) +
      "[" +
      factors.map((factor) => ">" + "+".repeat(factor)).join("") +
      "<".repeat(factors.length) +
      "-]"
    : "";
  walk(bytes, bankOf(loops, factors), (move, change) => {
    code += repeat(move, ">", "<") + repeat(change, "+", "-") + ".";
  });
  return code;
}
/** Local search over factor sets: nudge, drop, insert or swap while it helps. */
function search(bytes, budget) {
  const sorted = [...new Set(bytes)].sort((a, b) => a - b);
  let best = { loops: 0, factors: [], cost: costOf(bytes, 0, []) };
  for (let loops = 4; loops <= 16; loops++) {
    let factors = [0.1, 0.5, 0.9]
        .map((q) => sorted[Math.floor(q * (sorted.length - 1))])
        .map((byte) => Math.max(1, Math.round(byte / loops))),
      cost = costOf(bytes, loops, factors);
    for (let improved = true; improved && budget > 0;) {
      improved = false;
      const candidates = [];
      factors.forEach((factor, i) => {
        for (const next of [factor - 1, factor + 1])
          if (next > 0) candidates.push(factors.with(i, next));
        candidates.push(factors.toSpliced(i, 1));
        for (let j = i + 1; j < factors.length; j++)
          candidates.push(factors.with(i, factors[j]).with(j, factor));
      });
      if (factors.length < 9)
        for (const byte of sorted)
          for (let i = 0; i <= factors.length; i++)
            candidates.push(
              factors.toSpliced(i, 0, Math.max(1, Math.round(byte / loops))),
            );
      for (const candidate of candidates) {
        if (--budget < 0) break;
        const total = costOf(bytes, loops, candidate);
        if (total < cost) {
          cost = total;
          factors = candidate;
          improved = true;
        }
      }
    }
    if (cost < best.cost) best = { loops, factors, cost };
  }
  return best;
}
export function textToBrainfuck(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (!bytes.length) return "";
  if (bytes.length > 2000)
    throw new Error("Textul poate avea cel mult 2.000 de octeți.");
  const { loops, factors } = search(
    bytes,
    Math.min(60000, Math.ceil(4000000 / bytes.length)),
  );
  const code = render(bytes, loops, factors);
  // Never hand out a program that was not executed first.
  const actual = new TurboVM(code).run();
  if (
    actual.length !== bytes.length ||
    actual.some((byte, i) => byte !== bytes[i])
  )
    throw new Error("Programul generat nu a trecut verificarea.");
  return code;
}

/** Runs of equal commands become one operation; [-] and [+] become a reset. */
function operations(source) {
  const code = strip(source).replace(/\[[+-]\]/g, "0"),
    list = [];
  let depth = 0;
  for (const symbol of code) {
    const last = list.at(-1);
    if ("><".includes(symbol)) {
      const step = symbol === ">" ? 1 : -1;
      if (last?.kind === "move") last.by += step;
      else list.push({ kind: "move", by: step });
    } else if ("+-".includes(symbol)) {
      const step = symbol === "+" ? 1 : -1;
      if (last?.kind === "add") last.by += step;
      else list.push({ kind: "add", by: step });
    } else {
      if (symbol === "[") depth++;
      if (symbol === "]" && --depth < 0)
        throw new Error("Există o paranteză ] fără pereche.");
      list.push({
        kind: { ".": "out", ",": "in", "[": "open", "]": "close", 0: "zero" }[
          symbol
        ],
      });
    }
  }
  if (depth) throw new Error("Există o paranteză [ fără pereche.");
  return list.filter((item) => item.by !== 0);
}
const wrap = (by) => ((by % 30000) + 30000) % 30000;
const byte = (by) => ((by % 256) + 256) % 256;
function translate(source, { head, tail, indent, lines, tab = "    " }) {
  const list = operations(source),
    out = [];
  let level = indent;
  const pad = () => tab.repeat(level);
  list.forEach((item, i) => {
    if (item.kind === "close") {
      // Python needs a body even for the empty loop [].
      if (list[i - 1].kind === "open" && lines.empty)
        out.push(pad() + lines.empty);
      level--;
      if (lines.close) out.push(pad() + lines.close);
      return;
    }
    const value =
      item.kind === "move"
        ? wrap(item.by)
        : item.kind === "add"
          ? byte(item.by)
          : undefined;
    if (value === 0) return;
    out.push(pad() + lines[item.kind](value));
    if (item.kind === "open") level++;
  });
  return head + out.map((line) => line + "\n").join("") + tail;
}
export const targets = {
  c: {
    name: "C",
    extension: "c",
    head: `#include <stdio.h>

static unsigned char tape[30000];

int main(void) {
    unsigned int p = 0;
    int c;
    (void)c;
`,
    tail: "    return 0;\n}\n",
    indent: 1,
    lines: {
      move: (n) => `p = (p + ${n}) % 30000;`,
      add: (n) => `tape[p] += ${n};`,
      zero: () => "tape[p] = 0;",
      out: () => "putchar(tape[p]);",
      in: () => "tape[p] = (c = getchar()) == EOF ? 0 : c;",
      open: () => "while (tape[p]) {",
      close: "}",
    },
  },
  python: {
    name: "Python",
    extension: "py",
    head: `import sys

tape = bytearray(30000)
p = 0
`,
    tail: "sys.stdout.buffer.flush()\n",
    indent: 0,
    lines: {
      move: (n) => `p = (p + ${n}) % 30000`,
      add: (n) => `tape[p] = (tape[p] + ${n}) & 255`,
      zero: () => "tape[p] = 0",
      out: () => "sys.stdout.buffer.write(tape[p:p + 1])",
      in: () => 'tape[p] = (sys.stdin.buffer.read(1) or b"\\0")[0]',
      open: () => "while tape[p]:",
      empty: "pass",
    },
  },
  javascript: {
    name: "JavaScript (Node)",
    extension: "mjs",
    head: `import { readFileSync } from "node:fs";

const input = process.stdin.isTTY ? Buffer.alloc(0) : readFileSync(0);
const tape = new Uint8Array(30000);
const out = [];
let p = 0;
let read = 0;
`,
    tail: "process.stdout.write(Uint8Array.from(out));\n",
    indent: 0,
    lines: {
      move: (n) => `p = (p + ${n}) % 30000;`,
      add: (n) => `tape[p] += ${n};`,
      zero: () => "tape[p] = 0;",
      out: () => "out.push(tape[p]);",
      in: () => "tape[p] = read < input.length ? input[read++] : 0;",
      open: () => "while (tape[p]) {",
      close: "}",
    },
  },
  rust: {
    name: "Rust",
    extension: "rs",
    head: `#![allow(unused)]
use std::io::{Read, Write};

fn main() {
    let mut tape = vec![0u8; 30000];
    let mut p = 0usize;
    let mut stdin = std::io::stdin().lock();
    let mut out = std::io::BufWriter::new(std::io::stdout().lock());
`,
    tail: "    out.flush().unwrap();\n}\n",
    indent: 1,
    lines: {
      move: (n) => `p = (p + ${n}) % 30000;`,
      add: (n) => `tape[p] = tape[p].wrapping_add(${n});`,
      zero: () => "tape[p] = 0;",
      out: () => "out.write_all(&tape[p..p + 1]).unwrap();",
      in: () =>
        "let mut b = [0u8; 1]; tape[p] = if stdin.read(&mut b).unwrap_or(0) == 1 { b[0] } else { 0 };",
      open: () => "while tape[p] != 0 {",
      close: "}",
    },
  },
  go: {
    name: "Go",
    extension: "go",
    head: `package main

import (
	"bufio"
	"os"
)

func main() {
	in := bufio.NewReader(os.Stdin)
	out := bufio.NewWriter(os.Stdout)
	defer out.Flush()
	_ = in
	tape := make([]byte, 30000)
	p := 0
	_ = p
`,
    tail: "}\n",
    indent: 1,
    tab: "\t",
    lines: {
      move: (n) => `p = (p + ${n}) % 30000`,
      add: (n) => `tape[p] += ${n}`,
      zero: () => "tape[p] = 0",
      out: () => "out.WriteByte(tape[p])",
      in: () => "tape[p], _ = in.ReadByte()",
      open: () => "for tape[p] != 0 {",
      close: "}",
    },
  },
};
export function transpile(source, target) {
  if (!Object.hasOwn(targets, target)) throw new Error("Limbaj necunoscut.");
  return translate(source, targets[target]);
}

/** Dialects rename the eight commands; the program stays the same. */
export const dialects = {
  ook: {
    name: "Ook!",
    words: [
      "Ook. Ook?",
      "Ook? Ook.",
      "Ook. Ook.",
      "Ook! Ook!",
      "Ook! Ook.",
      "Ook. Ook!",
      "Ook! Ook?",
      "Ook? Ook!",
    ],
    token: /Ook[.?!]\s*Ook[.?!]/g,
    normal: (word) => word.replace(/\s*Ook([.?!])\s*Ook/, "Ook$1 Ook"),
  },
  blub: {
    name: "Blub",
    words: [
      "Blub. Blub?",
      "Blub? Blub.",
      "Blub. Blub.",
      "Blub! Blub!",
      "Blub! Blub.",
      "Blub. Blub!",
      "Blub! Blub?",
      "Blub? Blub!",
    ],
    token: /Blub[.?!]\s*Blub[.?!]/g,
    normal: (word) => word.replace(/\s*Blub([.?!])\s*Blub/, "Blub$1 Blub"),
  },
  troll: {
    name: "Trollscript",
    words: ["ooo", "ool", "olo", "oll", "loo", "lol", "llo", "lll"],
    token: /[ol]{3}/g,
    wrap: ["Tro", "ll."],
  },
  emoji: {
    name: "Emoji",
    words: ["👉", "👈", "👍", "👎", "📢", "👂", "🔁", "🔚"],
    token: /👉|👈|👍|👎|📢|👂|🔁|🔚/gu,
  },
};
export function toDialect(source, id) {
  const dialect = dialects[id];
  const words = Array.from(
    strip(source),
    (symbol) => dialect.words[commands.indexOf(symbol)],
  );
  const text = words.join(id === "troll" || id === "emoji" ? "" : " ");
  return dialect.wrap ? dialect.wrap[0] + text + dialect.wrap[1] : text;
}
export function fromDialect(text, id) {
  const dialect = dialects[id];
  const body = dialect.wrap
    ? text.trim().replace(/^Tro/, "").replace(/ll\.$/, "")
    : text;
  const words = body.match(dialect.token) ?? [];
  const code = words
    .map((word) => {
      const index = dialect.words.indexOf(dialect.normal?.(word) ?? word);
      if (index < 0) throw new Error(`Cuvânt necunoscut: ${word}`);
      return commands[index];
    })
    .join("");
  if (!code) throw new Error(`Nu am găsit instrucțiuni ${dialect.name}.`);
  return code;
}
/** Recognize what was pasted, so one field accepts every dialect. */
export function detectDialect(text) {
  if (/Ook[.?!]\s*Ook[.?!]/.test(text)) return "ook";
  if (/Blub[.?!]\s*Blub[.?!]/.test(text)) return "blub";
  if (/^\s*Tro[ol]*ll\.\s*$/.test(text)) return "troll";
  if (/👉|👈|👍|👎|📢|👂|🔁|🔚/u.test(text)) return "emoji";
  return null;
}
export function minify(source) {
  const code = strip(source);
  let previous,
    current = code;
  // Opposite neighbours cancel out; repeat until nothing changes.
  do {
    previous = current;
    current = current.replace(/\+-|-\+|><|<>/g, "");
  } while (current !== previous);
  return current;
}
