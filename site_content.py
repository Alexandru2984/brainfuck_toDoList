"""Public copy shared by templates, metadata and structured data."""

import json
from pathlib import Path

LANGUAGES = {"ro": "Română", "en": "English"}

PUBLIC_STUDIOS = {
    "academy": (
        "Lecții ghidate de Brainfuck",
        "Învață Brainfuck în 12 lecții interactive: memorie, bucle, copiere, aritmetică și prelucrarea textului.",
        "Învață",
    ),
    "challenges": (
        "Provocarea zilei și code golf",
        "Rezolvă un puzzle Brainfuck nou în fiecare zi UTC și îmbunătățește recordurile locale de lungime, pași și memorie.",
        "Provocări",
    ),
    "arcade": (
        "Jocuri scrise în Brainfuck",
        "Snake, 2048, Cuvântul zilei, blocuri care cad, Câmpul minat și altele. Regulile și adversarul sunt programe Brainfuck care rulează în browser.",
        "Jocuri",
    ),
    "library": (
        "Algoritmi scriși în Brainfuck",
        "Explorează programe Brainfuck cu surse descărcabile, hărți de memorie, explicații și cazuri de test.",
        "Colecție",
    ),
    "convert": (
        "Convertor text în Brainfuck",
        "Transformă orice text în Brainfuck scurt și verificat. Tradu programe în C, Python, JavaScript, Rust, Go, Ook!, Blub sau emoji.",
        "Unelte",
    ),
    "music": (
        "Muzică scrisă în Brainfuck",
        "Programe Brainfuck care compun melodii. Modifică bucla, ascultă rezultatul și descarcă-l ca WAV sau MIDI.",
        "Experimente",
    ),
    "graphics": (
        "Pixeli și animații în Brainfuck",
        "Programele Brainfuck emit octeți. Urmărește cum devin desene și animații, direct în browser.",
        "Experimente",
    ),
    "optimize": (
        "Optimizare și comparație Brainfuck",
        "Explorează transformări explicate și compară outputul, memoria și costul a două programe Brainfuck.",
        "Experimente",
    ),
    "compiler": (
        "Compilator Brainfuck scris în Brainfuck",
        "Compilează Brainfuck în C, Python sau JavaScript, direct în browser. Compilatorul este el însuși un program Brainfuck și se poate compila pe sine.",
        "Experimente",
    ),
    "self": (
        "Brainfuck în Brainfuck",
        "Un interpretor Brainfuck real, scris numai cu cele opt instrucțiuni, cu sursa și costul execuției la vedere.",
        "Experimente",
    ),
    "terminal": (
        "Terminal Brainfuck interactiv",
        "Conversează cu programe Brainfuck: input în timpul execuției, calculator pe octeți, conversii zecimale și joc text. Direct în browser.",
        "Experimente",
    ),
    "reference": (
        "Referință Brainfuck",
        "Cele opt instrucțiuni, convențiile care diferă între interpretoare, rețete gata de rulat și tabelul ASCII.",
        "Unelte",
    ),
    "progress": (
        "Progresul tău",
        "Lecții, provocări, serii și realizări, păstrate numai pe dispozitivul tău. Le poți exporta și importa.",
        "Unelte",
    ),
}

# (operator, family, name, description); the family selects its colour everywhere.
INSTRUCTIONS = [
    (">", "move", "Înainte", "Mută pointerul cu o celulă la dreapta."),
    ("<", "move", "Înapoi", "Mută pointerul cu o celulă la stânga."),
    ("+", "math", "Adună", "Crește celula curentă cu 1. După 255 urmează 0."),
    ("-", "math", "Scade", "Scade celula curentă cu 1. Sub 0 urmează 255."),
    (".", "io", "Afișează", "Trimite celula curentă în output, ca octet."),
    (",", "io", "Citește", "Citește un octet din input. La sfârșit scrie 0."),
    ("[", "loop", "Deschide bucla", "Dacă celula este 0, sare după ] pereche."),
    ("]", "loop", "Închide bucla", "Dacă celula nu este 0, revine la [ pereche."),
]

FAQ = [
    (
        "Ce este Brainfuck?",
        "Un limbaj de programare creat de Urban Müller în 1993. Are doar opt instrucțiuni, "
        "o bandă de celule și un pointer. Este Turing-complet: în principiu, poate calcula "
        "orice poate calcula un limbaj obișnuit.",
    ),
    (
        "La ce folosește Brainfuck?",
        "Mai ales la învățat și la distrat. Te obligă să înțelegi memoria, buclele și octeții "
        "fără nicio scurtătură. Este și un exercițiu bun pentru cine scrie interpretoare "
        "sau compilatoare.",
    ),
    (
        "Trebuie să instalez ceva sau să îmi fac cont?",
        "Nu. Editorul, debuggerul, jocurile și lecțiile rulează direct în browser, gratuit. "
        "Progresul rămâne pe dispozitivul tău.",
    ),
    (
        "Codul meu ajunge pe server?",
        "Nu. Programele rulează local, într-un Web Worker. Linkurile de partajare țin codul "
        "în fragmentul adresei, partea pe care browserul nu o trimite serverului.",
    ),
    (
        "De unde încep dacă nu am programat niciodată?",
        "De la prima lecție. Pornești cu o singură celulă și o singură instrucțiune, iar "
        "fiecare exercițiu îți spune imediat dacă a funcționat.",
    ),
]

# (title, snippet, explanation, setup, epilogue, output bytes). The page runs
# setup + snippet + epilogue, and the test suite checks the bytes.
RECIPES = [
    (
        "Golește celula",
        "[-]",
        "Scade până la zero. Merge pentru orice valoare.",
        "+++++",
        ".",
        [0],
    ),
    (
        "Mută valoarea la dreapta",
        "[->+<]",
        "Celula de plecare rămâne zero. Dacă destinația nu era goală, valorile se adună.",
        "+++++",
        ".>.",
        [0, 5],
    ),
    (
        "Copiază o celulă",
        "[->+>+<<]>>[-<<+>>]<<",
        "Orice citire în buclă distruge valoarea, așa că ai nevoie de o celulă temporară ca să o refaci.",
        "+++++",
        ".>.>.",
        [5, 5, 0],
    ),
    (
        "Scade o celulă din alta",
        ">[-<->]<",
        "Celula 0 devine a − b, iar celula 1 devine zero. Sub zero, rezultatul reia de la 255.",
        "+++++>++<",
        ".",
        [3],
    ),
    (
        "Înmulțește cu o constantă",
        "[->+++++++<]",
        "Aici cu 7. Numărul de plusuri din buclă este factorul.",
        "+++++",
        ">.",
        [35],
    ),
    (
        "Construiește un număr mare",
        "++++++++[>++++++++<-]>+",
        "8 × 8 + 1 = 65, adică litera A, în 23 de semne în loc de 65.",
        "",
        ".",
        [65],
    ),
    (
        "Transformă o cifră în număr",
        ">++++++[<-------->-]<",
        "Cifrele încep în ASCII la 48. Scazi de șase ori câte 8.",
        ",",
        ".",
        [7],
    ),
    (
        "Dacă nu este zero",
        "[[-]>+<]",
        "Bucla se execută cel mult o dată, pentru că celula se golește imediat. Pune acțiunea în locul lui >+<.",
        "+++++",
        ">.",
        [1],
    ),
    (
        "Dacă da, altfel",
        ">+<[[-]>-<]>[-<+>]<",
        "Negare logică: 0 devine 1, orice altceva devine 0. Celula din dreapta ține ramura „altfel”.",
        "",
        ".",
        [1],
    ),
    (
        "Citește tot inputul",
        ",[.,]",
        "Prelucrează fiecare octet până la sfârșit. Aici, bucla doar îl afișează.",
        "",
        "",
        [55],
    ),
    (
        "Caută primul zero",
        "[>]",
        "Mută pointerul la dreapta până găsește o celulă goală. Cu [<] cauți spre stânga.",
        "+>+>+<<",
        "+++.",
        [3],
    ),
]

# Conventions are not standardised; the last column is what this site does.
CONVENTIONS = [
    ("Mărimea celulei", "8 biți, uneori 16 sau 32", "8 biți: 255 + 1 = 0"),
    ("Lungimea benzii", "De obicei 30.000 de celule", "30.000 de celule"),
    ("Capătul benzii", "Eroare, oprire sau continuare", "Circulară: la stânga lui 0 este 29.999"),
    ("Sfârșitul inputului", "0, −1 (255) sau celulă neschimbată", "Scrie 0"),
    ("Text", "Un caracter pe octet", "UTF-8: ș are 2 octeți, 🧠 are 4"),
    ("Alte caractere", "Comentarii, se ignoră", "Comentarii, se ignoră"),
]


# The same catalogue produces the English templates and browser modules.
MESSAGES = json.loads((Path(__file__).parent / "i18n/en.json").read_text(encoding="utf-8"))[
    "messages"
]


def localized(value, language):
    """Translate every known string of a nested structure; keys are identifiers."""
    if language == "ro":
        return value
    if isinstance(value, str):
        return MESSAGES.get(value, value)
    if isinstance(value, dict):
        return {key: localized(item, language) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return type(value)(localized(item, language) for item in value)
    return value
