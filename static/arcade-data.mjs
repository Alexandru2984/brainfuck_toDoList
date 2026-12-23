/** Presentation only: rules, opponents and frames come from the BF programs. */
const steer = [
  ["w", "Sus", "↑"],
  ["a", "Stânga", "←"],
  ["s", "Jos", "↓"],
  ["d", "Dreapta", "→"],
];
export const games = [
  {
    id: "snake",
    name: "Snake",
    file: "arcade-snake.bf",
    view: "board",
    controls: steer,
    tick: 190,
    description:
      "Mănâncă, crești și nu te lovi. Șarpele nu are listă de segmente: fiecare celulă ține minte câte ture mai rămâne corpul acolo.",
    help: "Săgeți, WASD sau glisare pe tablă. Spațiu pune pauză.",
  },
  {
    id: "xo",
    name: "X și 0",
    file: "arcade-xo.bf",
    view: "grid",
    controls: [],
    description:
      "Adversarul este tot în Brainfuck. Își completează linia, o blochează pe a ta și preferă centrul. Se poate bate.",
    help: "Atinge o căsuță sau apasă 1–9. Tu ești X.",
  },
  {
    id: "maze",
    name: "Labirintul",
    file: "arcade-maze.bf",
    view: "board",
    controls: steer,
    description:
      "Ia cheia (K), deschide ușa (D) și ajungi la ieșire (E). Harta stă în memorie, câte patru celule pentru fiecare pătrat.",
    help: "Săgeți, WASD sau glisare pe tablă.",
  },
  {
    id: "lights",
    name: "Stinge luminile",
    file: "arcade-lights.bf",
    view: "lights",
    controls: [],
    description:
      "O apăsare schimbă becul și vecinii lui. Cinci niveluri, toate au soluție.",
    help: "Atinge un bec sau apasă 1–9.",
  },
  {
    id: "sticks",
    name: "Ultimul băț",
    file: "arcade-sticks.bf",
    view: "sticks",
    controls: [
      ["1", "Ia unul", "1"],
      ["2", "Ia două", "2"],
      ["3", "Ia trei", "3"],
    ],
    description:
      "Sunt 21 de bețe. Luați pe rând 1, 2 sau 3, iar cine ia ultimul câștigă. Programul știe strategia perfectă. Tu începi.",
    help: "Butoanele sau tastele 1, 2 și 3.",
  },
  {
    id: "hangman",
    name: "Spânzurătoarea",
    file: "arcade-hangman.bf",
    view: "word",
    controls: [],
    description:
      "Ghicește cuvântul din lumea Brainfuck înainte să rămâi fără cele șase vieți.",
    help: "Atinge o literă sau scrie de la tastatură.",
  },
];
/** Programs emit plain ASCII; the page adds diacritics and the outcome. */
export const outcomes = [
  ["Sfarsit de joc", "Sfârșit de joc", "over"],
  ["Ai castigat!", "Ai câștigat!", "won"],
  ["Brainfuck castiga", "Brainfuck câștigă", "lost"],
  ["Remiza", "Remiză", "draw"],
  ["Ai iesit!", "Ai ieșit din labirint!", "won"],
  ["Ai ghicit!", "Ai ghicit!", "won"],
  ["Ai pierdut", "Ai pierdut", "lost"],
];
/** Split one raw frame into board rows and text lines. */
export function parseFrame(text) {
  const lines = text.slice(text.lastIndexOf("\f") + 1).split("\n");
  const result = outcomes.find(([marker]) => text.includes(marker));
  return {
    lines,
    outcome: result ? { label: result[1], kind: result[2] } : null,
  };
}
