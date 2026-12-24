/** Second wave of library programs. `turbo` marks sources that need the fast engine. */
const fizz = Array.from({ length: 100 }, (_, i) => {
  const n = i + 1;
  return (n % 3 ? "" : "Fizz") + (n % 5 ? "" : "Buzz") || String(n);
}).join("\n");
/** The C file that bf-to-c.bf writes around the translated lines. */
const C = (lines) =>
  `#include <stdio.h>\nstatic unsigned char t[30000];\nint main(void) {\n  int p = 0;\n${lines.map((line) => `  ${line}\n`).join("")}  return 0;\n}\n`;
const python = (lines) =>
  `import sys\n\n\ndef read():\n    sys.stdout.flush()\n    return (sys.stdin.buffer.read(1) or b"\\0")[0]\n\n\ndef main():\n    t, p, write = bytearray(30000), 0, sys.stdout.buffer.write\n${lines.map((line) => `    ${line}\n`).join("")}\n\nmain()\n`;
const js = (lines) =>
  `const fs = require("node:fs");\nconst t = new Uint8Array(30000);\nfunction read() {\n  const byte = new Uint8Array(1);\n  return fs.readSync(0, byte) ? byte[0] : 0;\n}\nfunction main() {\n  let p = 0;\n${lines.map((line) => `  ${line}\n`).join("")}}\nmain();\n`;
const compilerMemory = [
  "24: octetul citit",
  "25: instrucțiunea",
  "26: instrucțiunea precedentă",
  "27: repetări",
  "28: adâncime",
  "29: paranteză greșită",
];
export const studies = [
  {
    id: "bf-to-c",
    title: "Compilator Brainfuck → C",
    category: "Text",
    file: "bf-to-c.bf",
    input: "++++++++[>++++++++<-]>+.",
    turbo: true,
    description:
      "Citește un program Brainfuck și scrie programul C echivalent. Se poate compila și pe sine.",
    domain:
      "Sursă Brainfuck de orice lungime. Celelalte caractere sunt ignorate, iar parantezele fără pereche dau un #error.",
    memory: compilerMemory,
    explanation: [
      "Instrucțiunile egale și consecutive sunt numărate, apoi scrise ca o singură linie. La 255 de repetări linia se încheie, fiindcă atât încape într-o celulă.",
      "Adâncimea buclelor crește la [ și scade la ]. Dacă la final nu este zero, programul C conține o eroare explicită.",
    ],
    cases: [
      { input: "+++.", expected: C(["t[p] += 3;", "putchar(t[p]);"]) },
      {
        input: "[-]",
        expected: C(["while (t[p]) {", "  t[p] -= 1;", "}"]),
      },
    ],
  },
  {
    id: "bf-to-python",
    title: "Compilator Brainfuck → Python",
    category: "Text",
    file: "bf-to-python.bf",
    input: "++++++++[>++++++++<-]>+.",
    turbo: true,
    description:
      "Citește un program Brainfuck și scrie programul Python echivalent, gata de rulat.",
    domain:
      "Sursă Brainfuck cu cel mult 20 de bucle una în alta, limita lui Python. Celelalte caractere sunt ignorate.",
    memory: [...compilerMemory, "32: bucla tocmai deschisă"],
    explanation: [
      "Python nu are acolade, așa că adâncimea buclelor devine chiar sintaxa: patru spații pentru fiecare nivel.",
      "O buclă goală are nevoie de o instrucțiune. Programul ține minte dacă bucla tocmai s-a deschis și scrie pass când ea se închide imediat.",
    ],
    cases: [
      {
        input: "+++.",
        expected: python(["t[p] = (t[p] + 3) % 256", "write(t[p:p + 1])"]),
      },
      {
        input: ",[]",
        expected: python(["t[p] = read()", "while t[p]:", "    pass"]),
      },
    ],
  },
  {
    id: "bf-to-js",
    title: "Compilator Brainfuck → JavaScript",
    category: "Text",
    file: "bf-to-js.bf",
    input: "++++++++[>++++++++<-]>+.",
    turbo: true,
    description:
      "Citește un program Brainfuck și scrie programul JavaScript echivalent, pentru Node.",
    domain:
      "Sursă Brainfuck de orice lungime. Celelalte caractere sunt ignorate, iar parantezele fără pereche dau o eroare la pornire.",
    memory: compilerMemory,
    explanation: [
      "Banda este un Uint8Array, deci 255 plus 1 devine zero fără nicio operație în plus.",
      "Același generator produce toate cele trei compilatoare. Diferă doar textele pe care programul le scrie în jurul numerelor.",
    ],
    cases: [
      {
        input: "+++.",
        expected: js(["t[p] += 3;", "fs.writeSync(1, t, p, 1);"]),
      },
      {
        input: "[-]",
        expected: js(["while (t[p]) {", "  t[p] -= 1;", "}"]),
      },
    ],
  },
  {
    id: "primes",
    title: "Numere prime",
    category: "Aritmetică",
    file: "primes.bf",
    input: "50",
    turbo: true,
    description:
      "Găsește toate numerele prime până la limita ta, cel mult 255.",
    domain:
      "Un număr zecimal între 0 și 255. Sub 2 nu există numere prime, deci outputul este gol.",
    memory: [
      "30: limita",
      "31: candidat",
      "32: divizor",
      "33: rest",
      "34: prim?",
    ],
    explanation: [
      "Pentru fiecare candidat, programul încearcă divizorii de la 2 în sus și numără restul prin scăderi repetate.",
      "Limita 255 cere în jur de 15,8 miliarde de pași. Turbo îi parcurge comprimând buclele simple.",
    ],
    cases: [
      { input: "20", expected: "2 3 5 7 11 13 17 19 " },
      { input: "2", expected: "2 " },
      { input: "1", expected: "" },
    ],
  },
  {
    id: "fizzbuzz",
    title: "FizzBuzz",
    category: "Fundamente",
    file: "fizzbuzz.bf",
    input: "",
    turbo: true,
    description: "Clasicul interviului, de la 1 la 100, în opt instrucțiuni.",
    domain: "Fără input. Afișează 100 de linii.",
    memory: [
      "30: linii rămase",
      "31: numărul",
      "32: până la Fizz",
      "33: până la Buzz",
    ],
    explanation: [
      "Două contoare coboară de la 3 și de la 5. Când ajung la zero scriu cuvântul și o iau de la capăt, deci nu e nevoie de împărțire.",
      "Un indicator reține dacă s-a scris un cuvânt. Dacă nu, programul afișează numărul.",
    ],
    cases: [{ input: "", expected: fizz + "\n" }],
  },
  {
    id: "fibonacci-long",
    title: "Fibonacci cu șase cifre",
    category: "Aritmetică",
    file: "fibonacci-long.bf",
    input: "",
    description: "Primii 30 de termeni, adunați cifră cu cifră, ca pe hârtie.",
    domain: "Fără input. Ultimul termen afișat este 514229.",
    memory: [
      "30–35: cifrele lui a",
      "36–41: cifrele lui b",
      "42: termeni rămași",
      "43: transport",
    ],
    explanation: [
      "O celulă ține cel mult 255, așa că fiecare număr ocupă șase celule, una pentru fiecare cifră.",
      "Adunarea merge de la unități spre stânga. Când o cifră trece de 9, transportul ajunge la următoarea.",
    ],
    cases: [
      {
        input: "",
        expected:
          "0 1 1 2 3 5 8 13 21 34 55 89 144 233 377 610 987 1597 2584 4181 6765 10946 17711 28657 46368 75025 121393 196418 317811 514229 ",
      },
    ],
  },
  {
    id: "gcd",
    title: "Cel mai mare divizor comun",
    category: "Aritmetică",
    file: "gcd.bf",
    input: "84\n36\n",
    description: "Algoritmul lui Euclid, prin scăderi repetate.",
    domain: "Două numere între 0 și 255, câte unul pe linie.",
    memory: ["30: a", "31: b", "5–8: temporare"],
    explanation: [
      "Cât timp b nu este zero, programul scade b din a. Când a devine mai mic, cele două își schimbă locul.",
      "Când b ajunge la zero, a este răspunsul.",
    ],
    cases: [
      { input: "84\n36\n", expected: "12" },
      { input: "17\n5\n", expected: "1" },
      { input: "7\n0\n", expected: "7" },
      { input: "255\n85\n", expected: "85" },
    ],
  },
  {
    id: "binary",
    title: "Zecimal în binar",
    category: "Aritmetică",
    file: "binary.bf",
    input: "202",
    turbo: true,
    description: "Scrie un octet ca opt cifre de 0 și 1.",
    domain: "Un număr zecimal între 0 și 255.",
    memory: ["30: valoarea", "31: bitul curent", "7: puterea lui 2"],
    explanation: [
      "Programul compară valoarea cu 128, 64, 32 și așa mai departe. Dacă încape, scrie 1 și o scade; altfel scrie 0.",
    ],
    cases: [
      { input: "202", expected: "11001010" },
      { input: "0", expected: "00000000" },
      { input: "255", expected: "11111111" },
    ],
  },
  {
    id: "sort-text",
    title: "Sortează literele",
    category: "Text",
    file: "sort-text.bf",
    input: "brainfuck",
    turbo: true,
    description: "Pune octeții unui text în ordine, fără nicio comparație.",
    domain: "Cel mult 40 de octeți ASCII, fără NUL. Restul se ignoră.",
    memory: [
      "31: lungime",
      "34: nivelul curent",
      "40+: textul, câte 4 celule pe literă",
    ],
    explanation: [
      "Toate literele scad cu 1 în același timp. Cele care ajung la zero sunt cele mai mici, deci se afișează primele.",
      "Este ideea din „sleep sort”, cu un contor în loc de ceas.",
    ],
    cases: [
      { input: "brainfuck", expected: "abcfiknru" },
      { input: "3120", expected: "0123" },
      { input: "", expected: "" },
    ],
  },
  {
    id: "palindrome",
    title: "Palindrom",
    category: "Text",
    file: "palindrome.bf",
    input: "racecar",
    description: "Spune dacă textul se citește la fel în ambele sensuri.",
    domain:
      "Cel mult 40 de octeți ASCII. Literele mari și mici diferă, iar spațiile contează.",
    memory: [
      "31: lungime",
      "32: din față",
      "33: din spate",
      "36: rezultat",
      "40+: textul",
    ],
    explanation: [
      "Doi indici pornesc din capete și citesc câte o literă. O singură nepotrivire schimbă răspunsul în NU.",
    ],
    cases: [
      { input: "racecar", expected: "DA" },
      { input: "abba", expected: "DA" },
      { input: "brain", expected: "NU" },
      { input: "", expected: "DA" },
    ],
  },
  {
    id: "brackets",
    title: "Paranteze echilibrate",
    category: "Text",
    file: "brackets.bf",
    input: "(()())",
    description: "Verifică perechile de paranteze rotunde dintr-un text.",
    domain: "Text fără NUL, cu cel mult 255 de paranteze deschise simultan.",
    memory: ["30: caracter", "31: adâncime", "32: valid?"],
    explanation: [
      "Adâncimea crește la ( și scade la ). Dacă o închidere apare la adâncimea zero, textul este greșit.",
      "La final, adâncimea trebuie să fie din nou zero.",
    ],
    cases: [
      { input: "(()())", expected: "CORECT" },
      { input: "())(", expected: "GRESIT" },
      { input: "((", expected: "GRESIT" },
      { input: "f(x)", expected: "CORECT" },
    ],
  },
  {
    id: "collatz",
    title: "Șirul lui Collatz",
    category: "Aritmetică",
    file: "collatz.bf",
    input: "6",
    description: "Par: împarte la 2. Impar: înmulțește cu 3 și adună 1.",
    domain:
      "Porniri al căror drum rămâne sub 256, de exemplu 1–26. Numărul 27 urcă până la 9232 și nu încape într-un octet.",
    memory: ["30: valoarea", "31: jumătatea", "32: impar?", "33: continuă?"],
    explanation: [
      "Împărțirea la 2 numără perechile, iar un bit care alternează reține paritatea.",
      "Nimeni nu a demonstrat că șirul ajunge mereu la 1. Aici poți doar să te convingi pe câteva exemple.",
    ],
    cases: [
      { input: "6", expected: "6 3 10 5 16 8 4 2 1 " },
      { input: "1", expected: "1 " },
      {
        input: "15",
        expected: "15 46 23 70 35 106 53 160 80 40 20 10 5 16 8 4 2 1 ",
      },
    ],
  },
  {
    id: "squares",
    title: "Pătrate perfecte",
    category: "Aritmetică",
    file: "squares.bf",
    input: "",
    description: "Pătratele de la 1 la 225, fără nicio înmulțire.",
    domain:
      "Fără input. Se oprește la 15² = 225, ultimul pătrat care încape într-un octet.",
    memory: ["30: termeni rămași", "31: pătratul", "32: următorul număr impar"],
    explanation: [
      "Diferența dintre două pătrate vecine este mereu un număr impar: 1, 3, 5, 7. Programul doar le adună.",
    ],
    cases: [
      {
        input: "",
        expected: "1 4 9 16 25 36 49 64 81 100 121 144 169 196 225 ",
      },
    ],
  },
  {
    id: "vowels",
    title: "Numără vocalele",
    category: "Text",
    file: "vowels.bf",
    input: "Programe in Brainfuck",
    turbo: true,
    description: "Compară fiecare literă cu a, e, i, o, u și ține scorul.",
    domain:
      "Text ASCII fără NUL, cu cel mult 255 de vocale. Literele cu diacritice nu se numără.",
    memory: ["30: caracter", "31: vocale găsite"],
    explanation: [
      "Zece comparații pe caracter, câte una pentru fiecare vocală mică și mare.",
    ],
    cases: [
      { input: "Programe in Brainfuck", expected: "7" },
      { input: "xyz", expected: "0" },
      { input: "AEIOU", expected: "5" },
    ],
  },
  {
    id: "hexdump",
    title: "Hexdump",
    category: "Text",
    file: "hexdump.bf",
    input: "Hi 🧠",
    turbo: true,
    description: "Arată octeții din spatele oricărui text, inclusiv emoji.",
    domain: "Orice text fără NUL. Un emoji ocupă patru octeți UTF-8.",
    memory: ["30: octet", "31: prima cifră hex", "5: a doua cifră hex"],
    explanation: [
      "Octetul se împarte la 16 prin numărare. Câtul și restul devin cele două cifre, iar valorile peste 9 sar la litere.",
    ],
    cases: [
      { input: "Hi 🧠", expected: "48 69 20 F0 9F A7 A0 " },
      { input: "AZ", expected: "41 5A " },
      { input: "", expected: "" },
    ],
  },
  {
    id: "times-table",
    title: "Tabla înmulțirii",
    category: "Aritmetică",
    file: "times-table.bf",
    input: "7",
    description: "Zece rânduri cu înmulțiri pentru numărul ales.",
    domain: "Un număr între 0 și 25, ca rezultatul să rămână sub 256.",
    memory: ["30: baza", "31: factorul", "32: produsul", "33: rânduri rămase"],
    explanation: [
      "Produsul nu se recalculează: la fiecare rând se mai adună o dată baza.",
    ],
    cases: [
      {
        input: "7",
        expected: Array.from(
          { length: 10 },
          (_, i) => `7 x ${i + 1} = ${7 * (i + 1)}\n`,
        ).join(""),
      },
      {
        input: "25",
        expected: Array.from(
          { length: 10 },
          (_, i) => `25 x ${i + 1} = ${25 * (i + 1)}\n`,
        ).join(""),
      },
    ],
  },
  {
    id: "tree",
    title: "Brad din steluțe",
    category: "Fundamente",
    file: "tree.bf",
    input: "5",
    description: "Desenează un brad de înălțimea aleasă.",
    domain: "O cifră între 1 și 9. Pentru 0 nu se desenează nimic.",
    memory: [
      "30: rânduri rămase",
      "31: steluțe",
      "32: spații",
      "33: înălțimea",
    ],
    explanation: [
      "Pe fiecare rând sunt cu un spațiu mai puțin și cu două steluțe mai mult. La final vine trunchiul.",
    ],
    cases: [
      { input: "3", expected: "  *\n ***\n*****\n  |\n" },
      { input: "1", expected: "*\n|\n" },
      { input: "0", expected: "" },
    ],
  },
  {
    id: "run-length",
    title: "Compresie RLE",
    category: "Text",
    file: "run-length.bf",
    input: "aaabbc",
    description: "Înlocuiește literele repetate cu litera și numărul lor.",
    domain: "Text fără NUL, cu cel mult 255 de repetări la rând.",
    memory: ["30: caracter", "31: caracterul anterior", "32: repetări"],
    explanation: [
      "Cât timp caracterul rămâne același crește un contor. Când se schimbă, programul scrie perechea și începe una nouă.",
    ],
    cases: [
      { input: "aaabbc", expected: "a3b2c1" },
      { input: "aaaaaaaaaaaa", expected: "a12" },
      { input: "", expected: "" },
    ],
  },
  {
    id: "morse",
    title: "Text în cod Morse",
    category: "Text",
    file: "morse.bf",
    input: "SOS BF",
    turbo: true,
    description: "Traduce literele în puncte și linii.",
    domain: "Litere ASCII și spații. Celelalte caractere se ignoră.",
    memory: ["30: caracter", "31: punct", "32: linie", "33: spațiu"],
    explanation: [
      "Literele mici devin mari, apoi o serie de 26 de comparații alege semnalul potrivit.",
      "Spațiul dintre cuvinte devine o bară oblică.",
    ],
    cases: [
      { input: "SOS BF", expected: "... --- ... / -... ..-. " },
      { input: "sos", expected: "... --- ... " },
      { input: "", expected: "" },
    ],
  },
  {
    id: "quine",
    title: "Quine",
    category: "Fundamente",
    file: "quine.bf",
    input: "",
    description: "Un program care își afișează exact propriul cod sursă.",
    domain: "Fără input. Outputul este identic cu sursa, caracter cu caracter.",
    memory: [
      "1+: codul nucleului, câte o celulă pe instrucțiune",
      "Restul: temporare",
    ],
    explanation: [
      "Prima parte pune în memorie codul celei de-a doua, câte un număr pe instrucțiune.",
      "A doua parte citește memoria de două ori: întâi scrie instrucțiunile care au creat datele, apoi pe sine.",
    ],
    cases: [{ input: "", expectedSource: true }],
  },
];
