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
    title: "Snake scris în Brainfuck",
    file: "arcade-snake.bf",
    view: "board",
    controls: steer,
    tick: 190,
    scored: true,
    description:
      "Mănâncă, crești și nu te lovi. Șarpele nu are listă de segmente: fiecare celulă ține minte câte ture mai rămâne corpul acolo.",
    help: "Săgeți, WASD sau glisare pe tablă. Spațiu pune pauză.",
    how: [
      "Tabla are 14 × 10 celule. Când capul intră într-o celulă, programul scrie acolo lungimea șarpelui. La fiecare tură, toate valorile scad cu 1, iar coada dispare singură când ajunge la zero.",
      "Mâncarea apare într-un loc ales de un generator pseudoaleator pe un octet, amestecat cu tastele tale.",
    ],
  },
  {
    id: "blocks",
    name: "Blocuri",
    title: "Blocuri care cad, scrise în Brainfuck",
    file: "arcade-blocks.bf",
    view: "blocks",
    controls: [
      ["a", "Stânga", "←"],
      ["w", "Rotește", "↻"],
      ["d", "Dreapta", "→"],
      ["s", "Coboară", "↓"],
      [" ", "Lasă să cadă", "⤓"],
    ],
    tick: 800,
    fall: ".",
    seed: { from: 1, count: 126 },
    scored: true,
    description:
      "Piesele cad, tu le rotești și umpli rânduri, ca în clasicul Tetris. Coliziunile, rotirile, rândurile și scorul sunt calculate în Brainfuck.",
    help: "Săgeți sau WASD, spațiu pentru cădere, P pentru pauză. Pe telefon glisezi piesa și atingi ca să o rotești.",
    how: [
      "O piesă înseamnă patru numere de celulă. O mutare, o rotire sau o piesă nouă doar propun alte patru numere, iar aceeași trecere peste tablă verifică dacă celulele sunt libere.",
      "Rotirile sunt diferențe între poziții: 19 orientări, fiecare cu patru adunări. Lângă un perete, programul încearcă și o coloană mai la stânga sau la dreapta.",
      "Un rând plin devine un gol, iar rândurile de deasupra cad în el câte unul. Toate cele șapte piese ies o dată înainte ca vreuna să se repete.",
    ],
  },
  {
    id: "word",
    name: "Cuvântul zilei",
    title: "Cuvântul zilei, un joc scris în Brainfuck",
    file: "arcade-word.bf",
    view: "guess",
    controls: [],
    daily: true,
    description:
      "Un cuvânt nou în fiecare zi, același pentru toată lumea. Are cinci litere, fără diacritice, iar tu ai șase încercări.",
    help: "Scrii cuvântul și apeși Enter. Verde: litera e la locul ei. Galben: litera există, dar în alt loc.",
    how: [
      "Programul conține 256 de cuvinte. Cele asemănătoare stau unul după altul, iar în cod apar numai diferențele dintre literele lor, în bucle aflate una în alta.",
      "Pagina trimite numărul zilei ca două litere. Brainfuck îl înmulțește cu 77 și adună 13, așa că două zile vecine nu primesc cuvinte vecine.",
      "Literele aflate la locul lor sunt verificate primele. Fiecare literă folosită dispare dintr-o copie a răspunsului, deci una repetată nu este numărată de două ori.",
    ],
  },
  {
    id: "2048",
    name: "2048",
    title: "2048 scris în Brainfuck",
    file: "arcade-2048.bf",
    view: "tiles",
    controls: steer,
    seed: { from: 1, count: 126 },
    scored: true,
    description:
      "Împinge piesele, unește-le pe cele egale și ajungi la 2048. Mutările, unirile, scorul și piesele noi sunt calculate în Brainfuck.",
    help: "Săgeți, WASD sau glisare pe tablă.",
    how: [
      "O celulă de memorie ajunge doar până la 255, așa că piesele sunt ținute ca exponenți: 11 înseamnă 2048. Două piese egale se unesc printr-un singur plus.",
      "Programul știe să împingă numai spre stânga. Pentru celelalte direcții răstoarnă tabla, împinge și o răstoarnă la loc.",
      "Scorul nu încape într-un octet. Are șase cifre zecimale în șase celule, iar transportul se face ca pe hârtie.",
    ],
  },
  {
    id: "mines",
    name: "Câmpul minat",
    title: "Câmpul minat scris în Brainfuck",
    file: "arcade-mines.bf",
    view: "mines",
    controls: [["flag", "Pune sau ridică steaguri", "⚑ Steag"]],
    seed: { from: 1, count: 126 },
    description:
      "Zece mine pe o tablă de 9 × 9. Prima căsuță este mereu sigură, iar zonele goale se deschid singure.",
    help: "Atinge ca să deschizi. Pentru steag: butonul Steag, clic dreapta sau tasta F. Săgețile mută selecția.",
    how: [
      "Minele sunt puse abia după prima mutare, departe de ea. Fiecare mină adaugă 1 la numărul celor opt vecini, deci cifrele sunt gata înainte să le vezi.",
      "Când deschizi o căsuță fără mine în jur, ea își marchează vecinii. Pointerul trece din nou peste tablă până când nu mai rămâne nimic marcat.",
    ],
  },
  {
    id: "four",
    name: "Patru în linie",
    title: "Patru în linie contra unui program Brainfuck",
    file: "arcade-four.bf",
    view: "four",
    controls: [],
    description:
      "Pune patru piese la rând înaintea programului. Adversarul își încheie linia, o blochează pe a ta și nu îți face cadouri evidente.",
    help: "Atinge o coloană sau apasă 1–7. Tu joci cu roșu și începi.",
    how: [
      "Programul încearcă pe rând fiecare coloană. Lasă o piesă să cadă, caută patru la rând și apoi o scoate. Întâi caută o victorie, apoi o victorie a ta pe care să o blocheze.",
      "Dacă nu găsește nimic, alege coloana cea mai apropiată de centru care nu îți permite să câștigi imediat deasupra.",
      "Liniile sunt găsite dintr-o singură trecere: fiecare piesă le spune vecinelor din patru direcții câte piese la fel au fost înainte.",
    ],
  },
  {
    id: "life",
    name: "Jocul vieții",
    title: "Jocul vieții scris în Brainfuck",
    file: "arcade-life.bf",
    view: "life",
    controls: [
      ["1", "Pune un planor", "Planor"],
      ["2", "Pune o navă", "Navă"],
      ["3", "Pune un R-pentomino", "R-pentomino"],
      ["4", "Pune o ghindă", "Ghindă"],
      ["5", "Pune șapte celule în linie", "Linie"],
      ["0", "Golește tabla", "Golește"],
      [" ", "Calculează o singură generație", "Un pas"],
    ],
    tick: 150,
    beat: " ",
    description:
      "Automatul lui Conway, pe o tablă fără margini: ce iese printr-o parte revine prin cealaltă. Desenează ce vrei și urmărește ce devine.",
    help: "Atinge celulele ca să le aprinzi sau să le stingi. Spațiu pornește și oprește, iar 0–5 aleg un model.",
    how: [
      "Fiecare celulă vie adaugă 1 la cei opt vecini. Numărul se dublează, se adună starea celulei, iar rezultatul 5, 6 sau 7 înseamnă că ea trăiește în generația următoare.",
      "Tabla are în jur o ramă invizibilă. După numărare, ce s-a adunat pe ramă este mutat pe latura opusă, iar tabla devine un tor.",
    ],
  },
  {
    id: "xo",
    name: "X și 0",
    title: "X și 0 contra unui program Brainfuck",
    file: "arcade-xo.bf",
    view: "grid",
    controls: [],
    description:
      "Adversarul este tot în Brainfuck. Își completează linia, o blochează pe a ta și preferă centrul. Se poate bate.",
    help: "Atinge o căsuță sau apasă 1–9. Tu ești X.",
    how: [
      "Căsuțele tale valorează 1, ale programului 4. Suma unei linii spune totul: 3 înseamnă că ai câștigat, 2 că trebuie blocată, 8 că programul poate încheia.",
    ],
  },
  {
    id: "maze",
    name: "Labirintul",
    title: "Un labirint scris în Brainfuck",
    file: "arcade-maze.bf",
    view: "board",
    controls: steer,
    description:
      "Ia cheia (K), deschide ușa (D) și ajungi la ieșire (E). Harta stă în memorie, câte patru celule pentru fiecare pătrat.",
    help: "Săgeți, WASD sau glisare pe tablă.",
    how: [
      "Poziția ta este un singur număr. Înainte de fiecare pas, programul merge pe bandă până la pătratul următor, vede ce este acolo și se întoarce urmând semnele lăsate la dus.",
    ],
  },
  {
    id: "lights",
    name: "Stinge luminile",
    title: "Stinge luminile, în Brainfuck",
    file: "arcade-lights.bf",
    view: "lights",
    controls: [],
    description:
      "O apăsare schimbă becul și vecinii lui. Cinci niveluri, toate au soluție.",
    help: "Atinge un bec sau apasă 1–9.",
    how: [
      "Nivelurile sunt create invers: se pornește de la becuri stinse și se apasă câteva. Aceleași apăsări, în orice ordine, le sting la loc.",
    ],
  },
  {
    id: "sticks",
    name: "Ultimul băț",
    title: "Ultimul băț: jocul Nim în Brainfuck",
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
    how: [
      "Programul împarte numărul de bețe la 4 și ia restul. Dacă îți lasă mereu un multiplu de 4, nu mai poate pierde. Prima mutare îți dă însă o șansă.",
    ],
  },
  {
    id: "hangman",
    name: "Spânzurătoarea",
    title: "Spânzurătoarea scrisă în Brainfuck",
    file: "arcade-hangman.bf",
    view: "word",
    controls: [],
    seed: { from: 49, count: 5 },
    description:
      "Ghicește cuvântul din lumea Brainfuck înainte să rămâi fără cele șase vieți.",
    help: "Atinge o literă sau scrie de la tastatură.",
    how: [
      "Cuvântul stă în memorie, câte o literă pe celulă, iar lângă el este câte un semn pentru literele ghicite. O literă greșită costă o viață.",
    ],
  },
];
/** Programs emit plain ASCII; the page adds diacritics and the outcome. */
export const outcomes = [
  ["Sfarsit de joc", "Sfârșit de joc.", "over"],
  ["Ai castigat!", "Ai câștigat!", "won"],
  ["Brainfuck castiga", "Brainfuck câștigă", "lost"],
  ["Remiza", "Remiză", "draw"],
  ["Ai iesit!", "Ai ieșit din labirint!", "won"],
  ["Ai ghicit!", "Ai ghicit!", "won"],
  ["Ai pierdut", "Ai pierdut", "lost"],
  // A finished 2048 prints both lines, and the better one comes first.
  ["Ai facut 2048!", "Ai făcut 2048!", "won"],
  ["Nu mai ai mutari", "Nu mai ai mutări.", "over"],
  ["Ai calcat pe o mina", "Ai călcat pe o mină", "lost"],
  ["Camp curatat!", "Ai curățat câmpul!", "won"],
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
