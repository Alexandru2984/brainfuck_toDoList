"""Assemble the second wave of algorithms, cellular automata, tunes and a quine."""

from pathlib import Path

from bf_builder import Program
from build_terminal import decimal, number

TEXT = (1, 2, 3, 4)


def show(p, cell):
    """Print a byte and leave the decimal scratch registers clean."""
    decimal(p, cell)
    for scratch in (0, 9, 10, 11, 12, 13):
        p.clear(scratch)


def glyph(p, value):
    p.set(6, value)
    p.output(6)
    p.clear(6)


def primes():
    p = Program()
    limit, candidate, divisor, rest, prime, running = range(30, 36)
    number(p)
    p.copy(1, limit)
    p.set(candidate, 2)

    def divide():
        """rest = candidate mod divisor, by counting down."""
        p.copy(candidate, 5)
        p.clear(rest)
        p.loop(
            5,
            lambda: (
                p.add(5, -1),
                p.add(rest),
                p.equal_cells(rest, divisor, lambda: p.clear(rest)),
            ),
        )
        p.equal(rest, 0, lambda: p.clear(prime))
        p.add(divisor)

    def test():
        p.set(prime, 1)
        p.set(divisor, 2)
        p.set(7, 1)
        p.equal_cells(divisor, candidate, lambda: p.clear(7))

        def search():
            divide()
            p.equal_cells(divisor, candidate, lambda: p.clear(7))
            p.equal(prime, 0, lambda: p.clear(7))

        p.loop(7, search)
        p.nonzero(prime, lambda: (show(p, candidate), glyph(p, 32)))
        p.add(candidate)
        p.equal(candidate, 0, lambda: p.clear(running))
        p.greater_equal(limit, candidate, 8)
        p.equal(8, 0, lambda: p.clear(running))
        p.clear(8)

    p.set(8, 2)
    p.greater_equal(limit, 8, running)
    p.loop(running, test)
    return p.source()


def fizzbuzz():
    p = Program()
    left, value, three, five, plain = range(30, 35)
    p.set(left, 100)
    p.set(three, 3)
    p.set(five, 5)

    def line():
        p.add(value)
        p.add(three, -1)
        p.add(five, -1)
        p.set(plain, 1)
        p.equal(three, 0, lambda: (p.text("Fizz", TEXT), p.set(three, 3), p.clear(plain)))
        p.equal(five, 0, lambda: (p.text("Buzz", TEXT), p.set(five, 5), p.clear(plain)))
        p.when(plain, lambda: show(p, value))
        glyph(p, 10)
        p.add(left, -1)

    p.loop(left, line)
    return p.source()


def long_fibonacci():
    """Six-digit terms, added digit by digit with an explicit carry."""
    p = Program()
    digits = 6
    a, b = 30, 36
    left, carry, shown = 42, 43, 44
    p.set(b, 1)
    p.set(left, 30)

    def term():
        p.clear(shown)
        for place in reversed(range(digits)):
            if place == 0:
                p.set(shown, 1)
            p.nonzero(a + place, lambda: p.set(shown, 1))

            def digit(place=place):
                p.copy(a + place, 6)
                p.add(6, 48)
                p.output(6)
                p.clear(6)

            p.nonzero(shown, digit)
        glyph(p, 32)
        p.clear(carry)
        for place in range(digits):
            # (a, b) becomes (b, a + b); the sum never exceeds nineteen.
            p.copy(b + place, 5)
            p.transfer(a + place, b + place, replace=False)
            p.transfer(carry, b + place, replace=False)
            p.transfer(5, a + place)
            p.set(7, 10)
            p.greater_equal(b + place, 7, 8)
            p.when(8, lambda place=place: (p.add(b + place, -10), p.set(carry, 1)))
        p.clear(7)
        p.add(left, -1)

    p.loop(left, term)
    return p.source()


def gcd():
    p = Program()
    a, b = 30, 31
    number(p)
    p.copy(1, a)
    number(p)
    p.copy(1, b)
    p.clear(1)

    def reduce():
        p.greater_equal(a, b, 6)
        p.set(7, 1)

        def shrink_a():
            p.copy(b, 5)
            p.loop(5, lambda: (p.add(5, -1), p.add(a, -1)))
            p.clear(7)

        p.when(6, shrink_a)
        p.when(7, lambda: (p.transfer(a, 5), p.transfer(b, a), p.transfer(5, b)))

    p.loop(b, reduce)
    show(p, a)
    return p.source()


def binary():
    p = Program()
    value, bit = 30, 31
    number(p)
    p.copy(1, value)
    p.clear(1)
    for weight in (128, 64, 32, 16, 8, 4, 2, 1):
        p.set(7, weight)
        p.greater_equal(value, 7, bit)
        p.nonzero(bit, lambda weight=weight: p.add(value, -weight))
        p.add(bit, 48)
        p.output(bit)
        p.clear(bit)
    return p.source()


def read_line(p, base, length, char, limit):
    """Store up to `limit` bytes; the rest of the input is read and ignored."""
    p.read(char)

    def store():
        p.set(7, limit)
        p.greater_equal(length, 7, 8)
        p.clear(7)
        p.set(5, 1)
        p.nonzero(8, lambda: p.clear(5))
        p.clear(8)
        p.when(5, lambda: (p.array(base, length, char, write=True), p.add(length)))
        p.read(char)

    p.loop(char, store)


def sort_text():
    """All letters count down together; the ones that reach zero are printed."""
    p = Program()
    char, length, index, value, level, remaining = range(30, 36)
    base = 40
    read_line(p, base, length, char, 40)
    p.copy(length, remaining)

    def sweep():
        p.add(level)
        p.clear(index)
        p.copy(length, 5)

        def visit():
            p.array(base, index, value)

            def age():
                p.add(value, -1)
                p.array(base, index, value, write=True)
                p.equal(value, 0, lambda: (p.output(level), p.add(remaining, -1)))

            p.nonzero(value, age)
            p.add(index)
            p.add(5, -1)

        p.loop(5, visit)

    p.loop(remaining, sweep)
    return p.source()


def palindrome():
    p = Program()
    char, length, front, back, left, right, same = range(30, 37)
    base = 40
    read_line(p, base, length, char, 40)
    p.set(same, 1)
    p.copy(length, back)

    def compare():
        p.add(back, -1)
        p.array(base, front, left)
        p.array(base, back, right)
        p.set(5, 1)
        p.equal_cells(left, right, lambda: p.clear(5))
        p.when(5, lambda: p.clear(same))
        p.add(front)

    p.loop(back, compare)
    p.set(5, 1)
    p.when(same, lambda: (p.text("DA", TEXT), p.clear(5)))
    p.when(5, lambda: p.text("NU", TEXT))
    return p.source()


def brackets():
    p = Program()
    char, depth, valid = range(30, 33)
    p.set(valid, 1)
    p.read(char)

    def scan():
        p.equal(char, ord("("), lambda: p.add(depth))

        def close():
            p.equal(depth, 0, lambda: (p.clear(valid), p.add(depth)))
            p.add(depth, -1)

        p.equal(char, ord(")"), close)
        p.read(char)

    p.loop(char, scan)
    p.nonzero(depth, lambda: p.clear(valid))
    p.set(5, 1)
    p.when(valid, lambda: (p.text("CORECT", TEXT), p.clear(5)))
    p.when(5, lambda: p.text("GRESIT", TEXT))
    return p.source()


def collatz():
    p = Program()
    value, half, odd, running = range(30, 34)
    number(p)
    p.copy(1, value)
    p.clear(1)
    p.copy(value, running)

    def step():
        show(p, value)
        glyph(p, 32)
        p.set(running, 1)
        p.equal(value, 1, lambda: p.clear(running))

        def advance():
            p.copy(value, 5)
            p.clear(half)
            p.clear(odd)

            def split():
                p.add(5, -1)
                p.nonzero(odd, lambda: p.add(half))
                p.toggle(odd)

            p.loop(5, split)
            p.set(7, 1)

            def triple():
                p.copy(value, 5)
                p.loop(5, lambda: (p.add(5, -1), p.add(value, 2)))
                p.add(value)
                p.clear(7)

            p.when(odd, triple)
            p.when(7, lambda: p.copy(half, value))

        p.nonzero(running, advance)

    p.loop(running, step)
    return p.source()


def squares():
    """n * n grows by consecutive odd numbers, so no multiplication is needed."""
    p = Program()
    left, value, odd = range(30, 33)
    p.set(left, 15)
    p.set(odd, 1)
    p.loop(
        left,
        lambda: (
            p.accumulate(odd, value),
            p.add(odd, 2),
            show(p, value),
            glyph(p, 32),
            p.add(left, -1),
        ),
    )
    return p.source()


def vowels():
    p = Program()
    char, count = 30, 31
    p.read(char)

    def scan():
        for letter in "aeiouAEIOU":
            p.equal(char, ord(letter), lambda: p.add(count))
        p.read(char)

    p.loop(char, scan)
    show(p, count)
    return p.source()


def hexdump():
    p = Program()
    char, high = 30, 31
    p.read(char)

    def nibble(cell):
        p.set(7, 10)
        p.greater_equal(cell, 7, 8)
        p.clear(7)
        p.when(8, lambda: p.add(cell, 7))
        p.add(cell, 48)
        p.output(cell)
        p.clear(cell)

    def byte():
        p.clear(high)
        p.clear(5)

        def split():
            p.add(char, -1)
            p.add(5)
            p.equal(5, 16, lambda: (p.clear(5), p.add(high)))

        p.loop(char, split)
        nibble(high)
        nibble(5)
        glyph(p, 32)
        p.read(char)

    p.loop(char, byte)
    return p.source()


def times_table():
    p = Program()
    base, factor, product, left = range(30, 34)
    number(p)
    p.copy(1, base)
    p.clear(1)
    p.set(left, 10)

    def line():
        p.add(factor)
        p.accumulate(base, product)
        show(p, base)
        p.text(" x ", TEXT)
        show(p, factor)
        p.text(" = ", TEXT)
        show(p, product)
        glyph(p, 10)
        p.add(left, -1)

    p.loop(left, line)
    return p.source()


def tree():
    p = Program()
    left, stars, spaces, height = range(30, 34)
    p.read(height)
    p.add(height, -48)
    p.copy(height, left)
    p.set(stars, 1)

    def indent():
        p.copy(spaces, 5)
        p.set(6, 32)
        p.loop(5, lambda: (p.output(6), p.add(5, -1)))

    def line():
        p.copy(left, spaces)
        p.add(spaces, -1)
        indent()
        p.copy(stars, 5)
        p.set(6, 42)
        p.loop(5, lambda: (p.output(6), p.add(5, -1)))
        glyph(p, 10)
        p.add(stars, 2)
        p.add(left, -1)

    p.loop(left, line)

    def trunk():
        p.copy(height, spaces)
        p.add(spaces, -1)
        indent()
        p.text("|\n", TEXT)

    p.nonzero(height, trunk)
    return p.source()


def run_length():
    p = Program()
    char, previous, count, same = range(30, 34)
    p.read(char)
    p.copy(char, previous)

    def flush():
        p.output(previous)
        show(p, count)

    def scan():
        p.clear(same)
        p.equal_cells(char, previous, lambda: p.set(same, 1))
        p.set(7, 1)
        p.when(same, lambda: (p.add(count), p.clear(7)))
        p.when(7, lambda: (flush(), p.copy(char, previous), p.set(count, 1)))
        p.read(char)

    p.loop(char, scan)
    p.nonzero(count, flush)
    return p.source()


MORSE = [
    ".-",
    "-...",
    "-.-.",
    "-..",
    ".",
    "..-.",
    "--.",
    "....",
    "..",
    ".---",
    "-.-",
    ".-..",
    "--",
    "-.",
    "---",
    ".--.",
    "--.-",
    ".-.",
    "...",
    "-",
    "..-",
    "...-",
    ".--",
    "-..-",
    "-.--",
    "--..",
]


def morse():
    p = Program()
    char, dot, dash, space = range(30, 34)
    p.set(dot, 46)
    p.set(dash, 45)
    p.set(space, 32)
    p.read(char)

    def letter():
        p.set(7, 97)
        p.greater_equal(char, 7, 8)
        p.clear(7)
        p.when(8, lambda: p.add(char, -32))
        p.equal(char, 32, lambda: p.text("/ ", TEXT))
        p.copy(char, 5)
        p.add(5, -65)
        for code in MORSE:

            def signal(code=code):
                for mark in code:
                    p.output(dot if mark == "." else dash)
                p.output(space)

            p.equal(5, 0, signal)
            p.add(5, -1)
        p.clear(5)
        p.read(char)

    p.loop(char, letter)
    return p.source()


def quine():
    """Data cells hold (command - 42); the core prints the data, then itself."""
    core = (
        "[<]>[<<++++++[>++++++++++<-]>++." + "-" * 19 + ">[<.<<+>>>-]<[-]>>]"
        "<<<<[<]>[<++++++[>+++++++<-]>.[-]>]"
    )
    return "".join(">" + "+" * (ord(command) - 42) for command in core) + core


def pixel(p, cell):
    """255 for a live cell, otherwise 0."""
    p.clear(6)
    p.nonzero(cell, lambda: p.add(6, -1))
    p.output(6)
    p.clear(6)


def automaton(rule):
    """Elementary automaton, 32 columns by 32 generations.

    A cell keeps the current state in bit 0 and the next one in bit 1, so both
    generations share the array.
    """

    def build():
        p = Program()
        rows, index, columns, value, pattern, result, wanted = range(30, 37)
        base = 42
        p.add(base + 4 * 16 + 1, 1)
        p.set(rows, 32)

        def state(offset, weight):
            p.copy(index, wanted)
            p.add(wanted, offset)
            # Column 32 wraps to 0 and column -1 (255) wraps to 31.
            p.equal(wanted, 32, lambda: p.clear(wanted))
            p.equal(wanted, 255, lambda: p.set(wanted, 31))
            p.array(base, wanted, value)
            for odd in (1, 3):
                p.equal(value, odd, lambda: p.add(pattern, weight))

        def compute():
            p.clear(pattern)
            state(-1, 4)
            state(1, 1)
            state(0, 2)
            p.clear(result)
            for number_ in range(8):
                if rule >> number_ & 1:
                    p.equal(pattern, number_, lambda: p.set(result, 1))
            p.nonzero(result, lambda: (p.add(value, 2), p.array(base, index, value, write=True)))
            p.add(index)
            p.add(columns, -1)

        def commit():
            p.array(base, index, value)
            p.clear(result)
            for old in (1, 3):
                p.equal(value, old, lambda: p.set(result, 1))
            pixel(p, result)
            p.clear(result)
            for new in (2, 3):
                p.equal(value, new, lambda: p.set(result, 1))
            p.array(base, index, result, write=True)
            p.add(index)
            p.add(columns, -1)

        def generation():
            for body in (compute, commit):
                p.clear(index)
                p.set(columns, 32)
                p.loop(columns, body)
            p.add(rows, -1)

        p.loop(rows, generation)
        return p.source()

    return build


def life():
    """Conway's Life on 256 cells; byte overflow makes the grid wrap around."""
    p = Program()
    frames, index, left, value, around, neighbour, result = range(30, 37)
    base = 42
    glider = (1 * 16 + 2, 2 * 16 + 3, 3 * 16 + 1, 3 * 16 + 2, 3 * 16 + 3)
    blinker = (10 * 16 + 9, 10 * 16 + 10, 10 * 16 + 11)
    for cell in glider + blinker:
        p.set(index, cell)
        p.set(value, 1)
        p.array(base, index, value, write=True)
    p.set(frames, 8)

    def cells(body):
        """Visit all 256 indices: the byte returns to zero after the last one."""
        p.clear(index)
        p.set(left, 1)

        def visit():
            body()
            p.add(index)
            p.equal(index, 0, lambda: p.clear(left))

        p.loop(left, visit)

    def draw():
        p.array(base, index, value)
        pixel(p, value)

    def compute():
        p.clear(around)
        p.copy(index, neighbour)
        previous = 0
        for offset in (-17, -16, -15, -1, 1, 15, 16, 17):
            p.add(neighbour, offset - previous)
            previous = offset
            p.array(base, neighbour, value)
            for odd in (1, 3):
                p.equal(value, odd, lambda: p.add(around))
        p.array(base, index, value)
        p.clear(result)
        p.equal(around, 3, lambda: p.set(result, 1))
        p.equal(around, 2, lambda: p.equal(value, 1, lambda: p.set(result, 1)))
        p.nonzero(result, lambda: (p.add(value, 2), p.array(base, index, value, write=True)))

    def commit():
        p.array(base, index, value)
        p.clear(result)
        for new in (2, 3):
            p.equal(value, new, lambda: p.set(result, 1))
        p.array(base, index, result, write=True)

    def frame():
        cells(draw)
        cells(compute)
        cells(commit)
        p.add(frames, -1)

    p.loop(frames, frame)
    return p.source()


# Tunes emit (MIDI note, length in sixteenths) byte pairs; note 0 is a rest.
def score(notes):
    """Note and length live in two cells, so repeated values cost nothing."""

    def build():
        p = Program()
        previous = [0, 0]
        for event in notes:
            for cell, value in enumerate(event):
                p.add(cell, value - previous[cell])
                p.output(cell)
            previous = list(event)
        return p.source()

    return build


def melody(text):
    """Parse `C4:4 D4:2 r:2`; accidentals are written C#4."""
    names = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    notes = []
    for token in text.split():
        name, length = token.split(":")
        if name == "r":
            notes.append((0, int(length)))
        else:
            octave = int(name[-1])
            notes.append((12 * (octave + 1) + names[name[0]] + name.count("#"), int(length)))
    return notes


# Beethoven, Symphony No. 9 (1824); Pachelbel, Canon (about 1680); Petzold, Minuet (1725).
ODE = melody(
    "E4:4 E4:4 F4:4 G4:4 G4:4 F4:4 E4:4 D4:4 C4:4 C4:4 D4:4 E4:4 E4:6 D4:2 D4:8 "
    "E4:4 E4:4 F4:4 G4:4 G4:4 F4:4 E4:4 D4:4 C4:4 C4:4 D4:4 E4:4 D4:6 C4:2 C4:8"
)
MINUET = melody(
    "D5:4 G4:2 A4:2 B4:2 C5:2 D5:4 G4:4 G4:4 E5:4 C5:2 D5:2 E5:2 F#5:2 G5:4 G4:4 G4:4 "
    "C5:4 D5:2 C5:2 B4:2 A4:2 B4:4 C5:2 B4:2 A4:2 G4:2 F#4:4 G4:2 A4:2 B4:2 G4:2 A4:12"
)


def scale():
    """A loop climbs in whole tones and a second one comes back down."""
    p = Program()
    count, note, length = 0, 1, 2
    p.set(note, 60)
    p.set(length, 2)
    for direction in (2, -2):
        p.set(count, 6)
        p.loop(
            count,
            lambda direction=direction: (
                p.output(note),
                p.output(length),
                p.add(note, direction),
                p.add(count, -1),
            ),
        )
    p.add(length, 6)
    p.output(note)
    p.output(length)
    return p.source()


def arpeggio():
    """Pachelbel's eight-chord bass, each root expanded into 1-5-8-10-8-5."""
    p = Program()
    note, length = 0, 1
    p.set(length, 2)
    previous = 0
    for root, third in ((50, 4), (45, 4), (47, 3), (42, 3), (43, 4), (38, 4), (43, 4), (45, 4)):
        for value in (root, root + 7, root + 12, root + 12 + third, root + 12, root + 7):
            p.add(note, value - previous)
            p.output(note)
            p.output(length)
            previous = value
    return p.source()


def drift():
    """A byte sequence folded onto a pentatonic scale; the loop is the composer."""
    p = Program()
    left, seed, note, length = range(30, 34)
    p.set(left, 48)
    p.set(seed, 7)
    pentatonic = (57, 60, 62, 64, 67, 69, 72, 74)

    def event():
        p.transfer(seed, 5)
        p.loop(5, lambda: (p.add(5, -1), p.add(seed, 5)))
        p.add(seed, 3)
        # The upper three bits change pitch slowly enough to sound like a phrase.
        p.copy(seed, 5)
        p.clear(7)
        p.clear(8)

        def shift():
            p.add(5, -1)
            p.add(7)
            p.equal(7, 32, lambda: (p.clear(7), p.add(8)))

        p.loop(5, shift)
        p.clear(7)
        for step, pitch in enumerate(pentatonic):
            p.equal(8, step, lambda pitch=pitch: p.set(note, pitch))
        p.clear(8)
        p.output(note)
        p.set(length, 2)
        p.output(length)
        p.add(left, -1)

    p.loop(left, event)
    return p.source()


BUILDERS = {
    "primes": primes,
    "fizzbuzz": fizzbuzz,
    "fibonacci-long": long_fibonacci,
    "gcd": gcd,
    "binary": binary,
    "sort-text": sort_text,
    "palindrome": palindrome,
    "brackets": brackets,
    "collatz": collatz,
    "squares": squares,
    "vowels": vowels,
    "hexdump": hexdump,
    "times-table": times_table,
    "tree": tree,
    "run-length": run_length,
    "morse": morse,
    "quine": quine,
    "pixels-rule30": automaton(30),
    "pixels-rule90": automaton(90),
    "pixels-life": life,
    "music-ode": score(ODE),
    "music-minuet": score(MINUET),
    "music-scale": scale,
    "music-canon": arpeggio,
    "music-drift": drift,
}

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "static/programs"
    for name, builder in BUILDERS.items():
        source = builder()
        if len(source) > 20000:
            raise SystemExit(f"{name} exceeds the source budget: {len(source)}")
        (root / (name + ".bf")).write_text(source)
        print(name, len(source.strip()))
