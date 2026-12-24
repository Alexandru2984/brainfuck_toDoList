/** The word of the day, in both languages, against a separate implementation. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ArcadeSession } from "../static/arcade-session.mjs";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const lists = Object.fromEntries(
  [...read("../tools/words.py").matchAll(/^([A-Z]+) = """([^"]+)"""/gm)].map(
    ([, name, words]) => [name, words.trim().split(/\s+/)],
  ),
);
const languages = [
  {
    code: read("../static/programs/arcade-word.bf"),
    words: lists.ROMANIAN,
    prompt: "\fZiua: doua litere a..p\n",
    won: "Ai ghicit!\n",
    lost: "Ai pierdut. Era ",
  },
  {
    code: read("../static/programs/arcade-word-en.bf"),
    words: lists.ENGLISH,
    prompt: "\fDay: two letters a..p\n",
    won: "You got it!\n",
    lost: "You lost. It was ",
  },
];
const letters = (day) =>
  String.fromCharCode(97 + (day >> 4)) + String.fromCharCode(97 + (day & 15));
function open(language, day) {
  const session = new ArcadeSession(language.code);
  assert.equal(session.advance().text, language.prompt);
  assert.equal(session.send(letters(day)).text, "\f");
  return session;
}
function answer(language, day) {
  const session = open(language, day);
  let frame;
  for (let i = 0; i < 6; i++) frame = session.send("11111");
  assert.ok(frame.done);
  const [row, last] = frame.text.split("\n");
  assert.equal(row, "1-1-1-1-1-");
  assert.ok(last.startsWith(language.lost));
  return last.slice(language.lost.length);
}
/** Exact letters first; the others only while unused copies remain. */
function score(target, guess) {
  const left = {};
  for (let i = 0; i < 5; i++)
    if (target[i] !== guess[i]) left[target[i]] = (left[target[i]] ?? 0) + 1;
  return [...guess]
    .map((c, i) => {
      if (target[i] === c) return c + "=";
      if (!left[c]) return c + "-";
      left[c]--;
      return c + "+";
    })
    .join("");
}
for (const [index, language] of languages.entries()) {
  const answers = Array.from({ length: 256 }, (_, day) =>
    answer(language, day),
  );
  test(`list ${index}: 256 days give 256 different known words`, () => {
    assert.equal(language.words.length, 256);
    assert.deepEqual([...answers].sort(), [...language.words].sort());
    // Neighbouring days must not hint at each other.
    const shared = answers.filter((word, i) => {
      const next = answers[(i + 1) % 256];
      return [...word].filter((c, k) => c === next[k]).length >= 4;
    });
    assert.ok(shared.length < 5, shared.join());
  });
  test(`list ${index}: marks follow the rules, repeated letters included`, () => {
    let seed = 7 + index;
    const random = (n) =>
      ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) % n;
    for (let game = 0; game < 60; game++) {
      const day = random(256),
        target = answers[day],
        session = open(language, day);
      for (let turn = 1; turn <= 6; turn++) {
        // Mixes of the answer's own letters exercise the repeated ones.
        const guess =
          game % 7 === 0 && turn === 4
            ? target
            : game % 2
              ? language.words[random(256)]
              : Array.from({ length: 5 }, () => target[random(5)]).join("");
        const frame = session.send(guess),
          won = guess === target;
        assert.equal(
          frame.text,
          score(target, guess) +
            "\n" +
            (won
              ? language.won
              : turn === 6
                ? `${language.lost}${target}\n`
                : ""),
          `${target}: ${guess}`,
        );
        assert.equal(frame.done, won || turn === 6);
        if (won) break;
      }
    }
  });
}
