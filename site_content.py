"""Public copy shared by templates, metadata and structured data."""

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
        "Snake, X și 0, un labirint, spânzurătoarea și altele. Regulile și adversarul sunt programe Brainfuck care rulează în browser.",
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
