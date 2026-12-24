"""English messages for the Brainfuck programs that print Romanian text."""

from contextlib import contextmanager

# Whole messages whose words also occur elsewhere with another meaning.
MESSAGES = {
    "CORECT": "VALID",
    "GRESIT": "INVALID",
    "DA": "YES",
    "NU": "NO",
    "PAR": "EVEN",
    "IMPAR": "ODD",
    # Hangman words: at most seven letters each.
    "MEMORIE": "MEMORY",
    "BUCLA": "BRACKET",
    "OCTET": "COUNTER",
    "CELULA": "PROGRAM",
}
PHRASES = {
    "Ia 1, 2 sau 3 bete. Cine ia ultimul bat castiga.": (
        "Take 1, 2 or 3 sticks. Whoever takes the last one wins."
    ),
    "Paranteze fara pereche": "Unmatched brackets",
    "Python accepta cel mult 20 de bucle una in alta": "Python allows at most 20 nested loops",
    "Ziua: doua litere a..p": "Day: two letters a..p",
    "Alege piesele: orice tasta": "Pick the pieces: any key",
    "Urmeaza: ": "Next: ",
    "Linii: ": "Lines: ",
    "Alege tabla: orice tasta": "Pick a board: any key",
    "Alege campul: orice tasta": "Pick a field: any key",
    "Ai facut 2048!": "You made 2048!",
    "Nu mai ai mutari": "No moves left",
    "Ai calcat pe o mina": "You hit a mine",
    "Camp curatat!": "Field cleared!",
    "Stegulete: ": "Flags: ",
    "Generatia: ": "Generation: ",
    "Celule: ": "Cells: ",
    "Ghici numarul 0..255. Ai 5 incercari.": "Guess the number 0..255. You have 5 tries.",
    "Input invalid sau incomplet.": "Invalid or incomplete input.",
    "Ecou UTF-8. EOF pentru stop.": "UTF-8 echo. EOF to stop.",
    "Text UTF-8. EOF pentru stop.": "UTF-8 text. EOF to stop.",
    "Input invalid.": "Invalid input.",
    "Rezultat mod 256: ": "Result mod 256: ",
    "Brainfuck castiga": "Brainfuck wins",
    "Ai pierdut. Era ": "You lost. It was ",
    "Alege cuvantul": "Choose a word",
    "Toate stinse.": "All off.",
    "Sfarsit de joc": "Game over",
    "Brainfuck ia ": "Brainfuck takes ",
    "Ai castigat!": "You win!",
    "Ai ghicit!": "You got it!",
    "Ai iesit!": "You are out!",
    "Ai cheia": "You have the key",
    "Valoare: ": "Value: ",
    "Ramase: ": "Left: ",
    "MAI MARE": "HIGHER",
    "MAI MIC": "LOWER",
    "Remiza": "Draw",
    "Numar ": "Number ",
    "Vieti: ": "Lives: ",
    "CORECT": "CORRECT",
    "Nivel ": "Level ",
    "Gata.": "Done.",
    "Muta: ": "Move: ",
    "Pasi: ": "Steps: ",
    "Scor: ": "Score: ",
}
_active = False


@contextmanager
def english():
    global _active
    _active = True
    try:
        yield
    finally:
        _active = False


def translated(romanian, english):
    """The value for the language being built."""
    return english if _active else romanian


def message(text):
    """The text a builder should emit in the language being built."""
    if not _active:
        return text
    if text in MESSAGES:
        return MESSAGES[text]
    for romanian, translation in PHRASES.items():
        text = text.replace(romanian, translation)
    return text


def english_programs(builders):
    """Only the programs that differ from their Romanian version."""
    programs = {}
    for name, build in builders.items():
        source = build()
        with english():
            translated = build()
        if translated != source:
            programs[name + "-en"] = translated
    return programs


def write_programs(builders, folder):
    sources = {name: build() for name, build in builders.items()} | english_programs(builders)
    for name, source in sources.items():
        if len(source) > 20000:
            raise SystemExit(f"{name} exceeds the source budget: {len(source)}")
        (folder / (name + ".bf")).write_text(source)
        print(name, len(source.strip()))
