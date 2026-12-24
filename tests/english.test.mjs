import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { build } from "../tools/build_english.mjs";
import { build as programs } from "../tools/build_programs.mjs";
import { localizeModule, localizeTemplate } from "../tools/localize.mjs";
import { ArcadeSession } from "../static/arcade-session.mjs";
import { TurboVM } from "../static/bf-turbo.mjs";
import * as arcade from "../static/arcade-data.mjs";
import * as arcadeEnglish from "../static/en/arcade-data.mjs";
import { library } from "../static/library-data.mjs";
import { library as libraryEnglish } from "../static/en/library-data.mjs";
import { lessons } from "../static/en/curriculum.mjs";
import { challenges, examples } from "../static/en/catalog.mjs";
import { solutions } from "./challenge-solutions.mjs";

const read = (path) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = (file) => read("static/programs/" + file);
const decode = (bytes) => new TextDecoder().decode(bytes);

test("the English site is reproducible and complete", () => {
  const { output } = build();
  for (const [path, content] of output) assert.equal(read(path), content, path);
  const generated = ["static/en", "templates/en"].flatMap((folder) =>
    readdirSync(new URL("../" + folder, import.meta.url)).map(
      (name) => folder + "/" + name,
    ),
  );
  assert.deepEqual(generated.sort(), [...output.keys()].sort());
  assert.equal(read("data/programs.en.json"), programs(libraryEnglish));
  for (const [path, content] of output)
    assert.doesNotMatch(content.replace("Română", ""), /[ăâîșțĂÂÎȘȚ„]/, path);
});
test("nested templates, regular expressions and escapes are translated", () => {
  const messages = {
    "Au {0} {1}": "{1} have {0}",
    " și {0}": " and {0}",
    mere: "apples",
    "/Scor: (\\d+)/": "/Score: (\\d+)/",
    "a\nb `c`": "x\ny `z`",
  };
  const translate = (text) => messages[text];
  assert.equal(
    localizeModule(
      'f(`Au ${n} ${ok ? "mere" : ` și ${"mere"}`}`, /Scor: (\\d+)/g, `a\\nb \\`c\\``);',
      translate,
    ),
    'f(`${ok ? "apples" : ` and ${"apples"}`} have ${n}`, /Score: (\\d+)/g, `x\\ny \\`z\\``);',
  );
  assert.equal(
    localizeTemplate(
      `<p title="mere">mere</p>{% set x = 'mere' %}{{ y|default('mere') }}`,
      translate,
    ),
    `<p title="apples">apples</p>{% set x = 'apples' %}{{ y|default('apples') }}`,
  );
});
test("both libraries describe the same programs", () => {
  assert.deepEqual(
    libraryEnglish.map((p) => [p.id, p.cases.length, p.memory.length]),
    library.map((p) => [p.id, p.cases.length, p.memory.length]),
  );
});
for (const program of libraryEnglish)
  test("English library: " + program.id, () => {
    const code = source(program.file);
    for (const sample of program.cases)
      assert.deepEqual(
        [...new TurboVM(code, sample.input).run()],
        sample.expectedBytes ?? [
          ...new TextEncoder().encode(
            sample.expectedSource ? code : sample.expected,
          ),
        ],
      );
  });
test("English lessons and challenges accept the reference solutions", () => {
  for (const lesson of lessons)
    for (const sample of lesson.cases)
      assert.deepEqual(
        [
          ...new TurboVM(
            lesson.solution ?? source(lesson.file),
            sample.input,
          ).run(),
        ],
        sample.expectedBytes ?? [...new TextEncoder().encode(sample.expected)],
        lesson.id,
      );
  for (const { id, cases } of challenges) {
    const code =
      id === "letter"
        ? "+".repeat(65) + "."
        : (solutions[id] ?? source(examples.find((e) => e.id === id).file));
    for (const { input, expected } of cases)
      assert.equal(decode(new TurboVM(code, input).run()), expected, id);
  }
});

const boards = (frame) => frame.lines.filter((line) => !/[a-z]/.test(line));
function transcript(data, id, keys) {
  const game = data.games.find((g) => g.id === id);
  const session = new ArcadeSession(source(game.file));
  const frames = [session.advance()];
  for (const key of keys)
    if (!frames.at(-1).done) frames.push(session.send(key));
  return frames.map((f) => ({ ...data.parseFrame(f.text), text: f.text }));
}
const rounds = {
  snake: ["d".repeat(20), "ddddsssaaawwwddd".repeat(3)],
  xo: ["15937", "5", "123456789"],
  maze: ["dddsssdddwwwaaassdd".repeat(4)],
  lights: ["5", "1379", "123456789"],
  sticks: ["1".repeat(21), "321321321321"],
  // The first key selects the only word that both versions share.
  hangman: ["1POINTER", "1QXZWYV", "1PQOXI"],
  blocks: ["k" + "a wd d s a.".repeat(30), "Q" + " ".repeat(30)],
  2048: ["k" + "asdw".repeat(400), "Z" + "as".repeat(40)],
  mines: [
    ["k", "e5", "A1", "a1", "A1", "b2", "i9"],
    ["Q", ..."abcdefghi"].flatMap((c, i) => (i ? [c + "1", c + "5"] : c)),
  ],
  four: [
    "1122334455667712345671234567",
    "4444443333332222221111115555556666667777777",
  ],
  life: [["1", " ", " ", "ab", "4", " ", "0", "cc", " "]],
};
for (const [id, plays] of Object.entries(rounds))
  test(`${id} plays identically in both languages`, () => {
    for (const keys of plays) {
      const romanian = transcript(arcade, id, keys),
        english = transcript(arcadeEnglish, id, keys);
      assert.equal(english.length, romanian.length);
      english.forEach((frame, i) => {
        assert.deepEqual(boards(frame), boards(romanian[i]));
        assert.equal(frame.outcome?.kind, romanian[i].outcome?.kind);
        assert.doesNotMatch(
          frame.text,
          /Scor:|castig|Alege|facut|mutari|calcat|curatat|Stegulete|Generatia|Celule|Pasi|cheia|Nivel|Ramase|Urmeaza|Linii|bete|Vieti|pierdut|Muta|Era /,
        );
      });
    }
  });
test("English hangman hides English words and can be won", () => {
  const words = {
    1: "POINTER",
    2: "MEMORY",
    3: "BRACKET",
    4: "COUNTER",
    5: "PROGRAM",
  };
  for (const [key, word] of Object.entries(words)) {
    const letters = [...new Set(word)].join("");
    assert.equal(
      transcript(arcadeEnglish, "hangman", key + letters).at(-1).outcome.kind,
      "won",
    );
    const lost = transcript(arcadeEnglish, "hangman", key + "QXZWVJ").at(-1);
    assert.equal(lost.outcome.kind, "lost");
    assert.match(lost.text, new RegExp("It was " + word));
  }
});
test("no Romanian connecting word is left between translated texts", () => {
  const folder = new URL("../templates/en/", import.meta.url);
  for (const file of readdirSync(folder)) {
    const text = readFileSync(new URL(file, folder), "utf8")
      .replace(/<(script|style)\b.*?<\/\1>/gs, " ")
      .replace(/\{[%{#].*?[%}#]\}|<[^>]*>/gs, " | ");
    assert.doesNotMatch(
      text,
      /\b(sau|si|pentru|este|sunt|din|cu|la|pe|iar|dar|fiecare|unde)\b/i,
      file,
    );
  }
});
