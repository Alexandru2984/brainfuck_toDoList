"""Assemble the arcade: rules, opponents and rendering are Brainfuck only.

Screen protocol: byte 12 (form feed) starts a new frame, everything after it is
text. Programs read one byte per move; Snake reads one byte per tick. EOF ends
every game. The page draws glyphs and sends keys, it never decides a move.
"""

from pathlib import Path

from bf_builder import Program
from build_terminal import decimal


def frame(p):
    p.set(1, 12)
    p.output(1)
    p.clear(1)


def snake():
    """Cells store how many ticks the body remains there, so tails expire alone."""
    width, height = 14, 10
    size = width * height
    p = Program()
    alive, key, direction, x, y, pos, length, food, seed, value, index, column, eaten = range(
        30, 43
    )
    base = 48
    p.set(alive, 1)
    p.set(x, 5)
    p.set(y, 5)
    p.set(length, 3)
    p.set(food, 5 * width + 10)
    p.set(seed, 91)
    # Physical value slots of cells (3,5), (4,5) and (5,5).
    for cell, ticks in ((3, 1), (4, 2), (5, 3)):
        p.set(base + 4 * (5 * width + cell) + 1, ticks)

    def draw():
        frame(p)
        p.text("#" * (width + 2) + "\n")
        p.clear(index)
        p.set(12, height)

        def row():
            p.set(6, ord("#"))
            p.output(6)
            p.set(column, width)

            def cell():
                p.array(base, index, value)
                p.set(6, ord(" "))
                p.nonzero(value, lambda: p.set(6, ord("o")))
                p.equal_cells(index, food, lambda: p.set(6, ord("*")))
                p.equal_cells(index, pos, lambda: p.set(6, ord("@")))
                p.output(6)
                p.add(index)
                p.add(column, -1)

            p.loop(column, cell)
            p.set(6, ord("#"))
            p.output(6)
            p.set(6, 10)
            p.output(6)
            p.clear(6)
            p.add(12, -1)

        p.loop(12, row)
        p.text("#" * (width + 2) + "\nScor: ")
        p.copy(length, 43)
        p.add(43, -3)
        decimal(p, 43)
        for cell in range(9, 14):
            p.clear(cell)
        p.clear(0)
        p.text("\n")

    def locate():
        """pos = y * width + x"""
        p.copy(x, pos)
        p.copy(y, 5)
        p.loop(5, lambda: (p.add(5, -1), p.add(pos, width)))

    def steer():
        # 0 right, 1 down, 2 left, 3 up; a reversal keeps the current heading.
        p.copy(direction, 7)
        for letter, heading in (("d", 0), ("s", 1), ("a", 2), ("w", 3)):

            def turn(heading=heading):
                p.set(8, 1)
                p.equal(7, (heading + 2) % 4, lambda: p.clear(8))
                p.nonzero(8, lambda: p.set(direction, heading))

            p.equal(key, ord(letter), turn)
        p.clear(7)
        p.clear(8)

    def advance():
        p.copy(direction, 7)

        def step(axis, delta, edge):
            p.set(8, 1)
            p.equal(axis, edge, lambda: (p.clear(alive), p.clear(8)))
            p.nonzero(8, lambda: p.add(axis, delta))
            p.clear(8)

        p.equal(7, 0, lambda: step(x, 1, width - 1))
        p.equal(7, 1, lambda: step(y, 1, height - 1))
        p.equal(7, 2, lambda: step(x, -1, 0))
        p.equal(7, 3, lambda: step(y, -1, 0))
        p.clear(7)

    def expire():
        p.clear(index)
        p.set(11, size)

        def cell():
            p.array(base, index, value)
            p.nonzero(value, lambda: (p.add(value, -1), p.array(base, index, value, write=True)))
            p.add(index)
            p.add(11, -1)

        p.loop(11, cell)

    def next_seed():
        # seed = 5 * seed + 17 visits every byte before repeating.
        p.transfer(seed, 7)
        p.loop(7, lambda: (p.add(7, -1), p.add(seed, 5)))
        p.add(seed, 17)

    def place_food():
        p.set(10, 1)

        def attempt():
            next_seed()
            p.copy(seed, food)
            p.set(7, size)
            p.greater_equal(food, 7, 8)
            p.nonzero(8, lambda: p.add(food, -size))
            p.clear(7)
            p.clear(8)
            p.clear(10)
            p.array(base, food, value)
            p.nonzero(value, lambda: p.set(10, 1))

        p.loop(10, attempt)

    def tick():
        p.accumulate(key, seed)
        steer()
        advance()

        def move():
            locate()
            p.clear(eaten)
            p.equal_cells(pos, food, lambda: p.set(eaten, 1))
            p.nonzero(eaten, lambda: p.add(length))
            p.equal(eaten, 0, expire)
            p.array(base, pos, value)
            p.nonzero(value, lambda: p.clear(alive))

            def survive():
                p.array(base, pos, length, write=True)
                p.nonzero(eaten, place_food)

            p.nonzero(alive, survive)

        p.nonzero(alive, move)
        draw()

    locate()
    draw()

    def play():
        p.read(key)
        p.equal(key, 0, lambda: p.clear(alive))
        p.nonzero(key, tick)

    p.loop(alive, play)
    p.text("Sfarsit de joc\n")
    return p.source()


LINES = ((0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6))


def tic_tac_toe():
    """Board cells hold 0, 1 (player) or 4 (program), so each line sum is unique.

    One pass over the eight lines serves four purposes, chosen by its target:
    3 the player won, 8 complete our pair, 2 block a pair, 12 the program won.
    """
    p = Program(temporaries=range(9, 16))
    total, target, match, hit, stage, digit, cross, nought = range(16, 24)
    key, moves, result, playing, over = range(24, 29)
    text = (29, 30, 31, 32)
    p.set(playing, 1)
    p.set(moves, 5)
    p.set(cross, ord("X"))
    p.set(nought, ord("O"))

    def draw():
        p.set(total, 12)
        p.output(total)
        p.set(digit, ord("0"))
        for cell in range(9):
            p.add(digit)
            p.equal(cell, 0, lambda: p.output(digit))
            p.equal(cell, 1, lambda: p.output(cross))
            p.equal(cell, 4, lambda: p.output(nought))
            p.set(total, 10 if cell % 3 == 2 else 32)
            p.output(total)

    def scan():
        for line in LINES:
            p.clear(total)
            for cell in line:
                p.accumulate(cell, total)
            p.equal_cells(total, target, lambda: p.set(match, 1))

            def matched(line=line):
                # Lines worth 8 or 2 have exactly one gap; finished lines have none.
                for cell in line:
                    p.equal(cell, 0, lambda cell=cell: p.set(cell, 4))
                p.set(hit, 1)
                p.set(target, 255)

            p.when(match, matched)

    def decide():
        for number, wanted in ((4, 3), (3, 8), (2, 2), (1, 12)):
            p.equal(stage, number, lambda wanted=wanted: p.set(target, wanted))
        p.clear(hit)
        scan()
        p.copy(stage, target)

        def after_player():
            p.add(moves, -1)
            p.set(match, 1)
            p.nonzero(moves, lambda: p.clear(match))
            p.nonzero(hit, lambda: (p.set(result, 1), p.clear(match)))
            p.when(match, lambda: p.set(result, 3))
            p.nonzero(result, lambda: p.set(stage, 1))

        def fallback():
            for cell in (4, 0, 2, 6, 8, 1, 3, 5, 7):
                p.equal(hit, 0, lambda cell=cell: p.equal(cell, 0, lambda: p.set(match, 1)))
                p.when(match, lambda cell=cell: (p.set(cell, 4), p.set(hit, 1)))

        p.equal(target, 4, after_player)
        p.equal(target, 3, lambda: p.nonzero(hit, lambda: p.set(stage, 2)))
        p.equal(target, 2, fallback)
        p.equal(target, 1, lambda: p.nonzero(hit, lambda: p.set(result, 2)))
        p.add(stage, -1)

    def play_round():
        p.text("Muta: ", text)
        p.read(key)
        p.equal(key, 0, lambda: p.clear(playing))
        p.add(key, -ord("1"))
        for cell in range(9):
            p.equal(key, 0, lambda cell=cell: p.equal(cell, 0, lambda: p.set(match, 1)))
            p.when(match, lambda cell=cell: (p.set(cell, 1), p.set(stage, 4)))
            p.add(key, -1)
        p.loop(stage, decide)

    def turn():
        draw()
        p.set(over, 1)
        p.nonzero(result, lambda: (p.clear(over), p.clear(playing)))
        p.when(over, play_round)

    p.loop(playing, turn)
    p.equal(result, 1, lambda: p.text("Ai castigat!\n", text))
    p.equal(result, 2, lambda: p.text("Brainfuck castiga\n", text))
    p.equal(result, 3, lambda: p.text("Remiza\n", text))
    return p.source()


# The exit side is sealed by the door, so the key is mandatory.
MAZE = (
    "###############",
    "#@  #   #     #",
    "### # # # ### #",
    "#     # #   # #",
    "# ##### ### # #",
    "# #K  #   # # #",
    "# ### ### # # #",
    "#         D #E#",
    "###############",
)


def maze():
    width = len(MAZE[0])
    p = Program()
    playing, key, pos, target, value, has_key, index, column, moves = range(30, 39)
    base = 44
    codes = {" ": 0, "@": 0, "#": 1, "K": 2, "D": 3, "E": 4}
    for cell, glyph in enumerate("".join(MAZE)):
        if codes[glyph]:
            p.add(base + 4 * cell + 1, codes[glyph])
    p.set(playing, 1)
    p.set(pos, "".join(MAZE).index("@"))

    def draw():
        frame(p)
        p.clear(index)
        p.set(12, len(MAZE))

        def row():
            p.set(column, width)

            def cell():
                p.array(base, index, value)
                p.set(6, ord(" "))
                for glyph, code in codes.items():
                    if code:
                        p.equal(value, code, lambda glyph=glyph: p.set(6, ord(glyph)))
                p.equal_cells(index, pos, lambda: p.set(6, ord("@")))
                p.output(6)
                p.add(index)
                p.add(column, -1)

            p.loop(column, cell)
            p.set(6, 10)
            p.output(6)
            p.clear(6)
            p.add(12, -1)

        p.loop(12, row)
        p.text("Pasi: ")
        decimal(p, moves)
        for cell in range(9, 14):
            p.clear(cell)
        p.clear(0)
        p.nonzero(has_key, lambda: p.text("  Ai cheia"))
        p.text("\n")

    def enter():
        p.set(7, 1)
        p.array(base, target, value)
        p.equal(value, 1, lambda: p.clear(7))
        p.equal(value, 3, lambda: p.equal(has_key, 0, lambda: p.clear(7)))

        def step():
            p.copy(target, pos)
            p.add(moves)
            p.equal(value, 2, lambda: p.set(has_key, 1))
            p.equal(value, 4, lambda: p.clear(playing))
            p.nonzero(value, lambda: (p.clear(value), p.array(base, pos, value, write=True)))

        p.nonzero(7, step)
        p.clear(7)

    def play():
        draw()
        p.read(key)
        p.copy(pos, target)
        for letter, delta in (("w", -width), ("s", width), ("a", -1), ("d", 1)):
            p.equal(key, ord(letter), lambda delta=delta: p.add(target, delta))
        p.nonzero(key, enter)
        p.set(8, 1)
        p.nonzero(key, lambda: p.clear(8))
        p.nonzero(8, lambda: p.set(playing, 2))
        p.clear(8)
        p.equal(playing, 2, lambda: p.clear(playing))
        p.equal(playing, 0, lambda: p.nonzero(key, lambda: (draw(), p.text("Ai iesit!\n"))))

    p.loop(playing, play)
    return p.source()


def lights():
    """Every press toggles a cell and its neighbours; levels are press patterns."""
    p = Program(temporaries=range(9, 16))
    playing, key, level, glyph, lit = range(16, 21)
    text = (22, 23, 24, 25)
    levels = ((4,), (0, 8), (1, 3, 5, 7), (0, 4, 5, 6), (0, 1, 2, 4, 6))

    def neighbours(cell):
        row, column = divmod(cell, 3)
        return [
            r * 3 + c
            for r, c in ((row, column), (row - 1, column), (row + 1, column))
            + ((row, column - 1), (row, column + 1))
            if 0 <= r < 3 and 0 <= c < 3
        ]

    def pattern(number):
        board = [0] * 9
        for press in levels[number]:
            for cell in neighbours(press):
                board[cell] ^= 1
        return [cell for cell in range(9) if board[cell]]

    def setup():
        for number in range(len(levels)):
            p.equal(
                level, number, lambda number=number: [p.set(cell, 1) for cell in pattern(number)]
            )

    def draw():
        p.set(glyph, 12)
        p.output(glyph)
        p.text("Nivel ", text)
        p.copy(level, glyph)
        p.add(glyph, ord("1"))
        p.output(glyph)
        p.text("\n", text)
        for cell in range(9):
            p.set(glyph, ord("."))
            p.nonzero(cell, lambda: p.set(glyph, ord("*")))
            p.output(glyph)
            p.set(glyph, 10 if cell % 3 == 2 else 32)
            p.output(glyph)
        p.clear(glyph)

    p.set(playing, 1)
    setup()

    def play():
        draw()
        p.read(key)
        p.equal(key, 0, lambda: p.clear(playing))
        for cell in range(9):
            p.equal(
                key,
                ord("1") + cell,
                lambda cell=cell: [p.toggle(other) for other in neighbours(cell)],
            )
        p.clear(lit)
        for cell in range(9):
            p.accumulate(cell, lit)

        def advance():
            p.add(level)
            p.equal(level, len(levels), lambda: p.clear(playing))
            p.nonzero(playing, setup)
            p.equal(playing, 0, lambda: p.text("\fToate stinse. Ai castigat!\n", text))

        p.equal(lit, 0, lambda: p.nonzero(playing, advance))

    p.loop(playing, play)
    return p.source()


def sticks():
    """Whoever takes the last stick wins; the program always aims for multiples of 4."""
    p = Program()
    pile, key, take, remainder, moved = range(30, 35)
    p.set(pile, 21)

    def draw():
        p.copy(pile, 5)
        p.set(6, ord("|"))
        p.loop(5, lambda: (p.output(6), p.add(5, -1)))
        p.clear(6)
        p.text("\nRamase: ")
        decimal(p, pile)
        for cell in range(9, 14):
            p.clear(cell)
        p.clear(0)
        p.text("\n")

    def subtract():
        p.loop(take, lambda: (p.add(take, -1), p.add(pile, -1)))

    def answer():
        p.copy(pile, 5)
        p.clear(remainder)

        def modulo():
            p.add(5, -1)
            p.add(remainder)
            p.equal(remainder, 4, lambda: p.clear(remainder))

        p.loop(5, modulo)
        p.equal(remainder, 0, lambda: p.set(remainder, 1))
        p.text("Brainfuck ia ")
        p.copy(remainder, take)
        p.copy(remainder, 6)
        p.add(6, ord("0"))
        p.output(6)
        p.clear(6)
        p.text("\n")
        subtract()
        p.equal(pile, 0, lambda: p.text("Brainfuck castiga\n"))

    frame(p)
    p.text("Ia 1, 2 sau 3 bete. Cine ia ultimul bat castiga.\n")
    draw()

    def play():
        p.read(key)
        p.clear(moved)

        def leave():
            p.clear(pile)

        for count in (1, 2, 3):

            def choose(count=count):
                p.set(5, count)
                p.greater_equal(pile, 5, 6)
                p.nonzero(6, lambda: (p.set(take, count), p.set(moved, 1)))
                p.clear(5)
                p.clear(6)

            p.equal(key, ord("0") + count, choose)

        def turn():
            frame(p)
            subtract()
            p.set(7, 1)
            p.nonzero(pile, lambda: (p.clear(7), answer(), p.nonzero(pile, draw)))
            p.nonzero(7, lambda: p.text("Ai castigat!\n"))
            p.clear(7)

        p.nonzero(moved, turn)
        p.equal(key, 0, leave)

    p.loop(pile, play)
    return p.source()


WORDS = ("POINTER", "MEMORIE", "BUCLA", "OCTET", "CELULA")


def hangman():
    p = Program(temporaries=range(16, 24))
    # 0-6 letters, 7-13 revealed flags.
    key, lives, hidden, hit, playing, glyph = range(24, 30)
    text = (30, 31, 32, 33)
    size = max(map(len, WORDS))
    p.set(playing, 1)
    p.set(lives, 6)
    p.text("\fAlege cuvantul: 1 2 3 4 5\n", text)
    p.read(key)
    for number, word in enumerate(WORDS):

        def load(word=word):
            for cell, letter in enumerate(word):
                p.set(cell, ord(letter))

        p.equal(key, ord("1") + number, load)
    p.equal(0, 0, lambda: p.clear(playing))

    def draw():
        p.text("\f", text)
        p.clear(hidden)
        for cell in range(size):

            def letter(cell=cell):
                p.set(glyph, ord("_"))
                p.nonzero(size + cell, lambda: p.copy(cell, glyph))
                p.equal(size + cell, 0, lambda: p.set(hidden, 1))
                p.output(glyph)
                p.set(glyph, 32)
                p.output(glyph)

            p.nonzero(cell, letter)
        p.text("\nVieti: ", text)
        p.copy(lives, glyph)
        p.add(glyph, ord("0"))
        p.output(glyph)
        p.clear(glyph)
        p.text("\n", text)

    def play():
        draw()
        p.equal(hidden, 0, lambda: (p.clear(playing), p.text("Ai ghicit!\n", text)))

        def guess():
            p.read(key)
            p.clear(hit)
            for cell in range(size):
                p.equal_cells(cell, key, lambda cell=cell: (p.set(size + cell, 1), p.set(hit, 1)))
            p.equal(hit, 0, lambda: p.add(lives, -1))
            p.equal(key, 0, lambda: p.clear(playing))

            def lost():
                p.clear(playing)
                p.text("\fAi pierdut. Era ", text)
                for cell in range(size):
                    p.nonzero(cell, lambda cell=cell: p.output(cell))
                p.text("\n", text)

            p.equal(lives, 0, lost)

        p.nonzero(playing, guess)

    p.loop(playing, play)
    return p.source()


BUILDERS = {
    "arcade-snake": snake,
    "arcade-xo": tic_tac_toe,
    "arcade-maze": maze,
    "arcade-lights": lights,
    "arcade-sticks": sticks,
    "arcade-hangman": hangman,
}

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "static/programs"
    for name, builder in BUILDERS.items():
        source = builder()
        if len(source) > 20000:
            raise SystemExit(f"{name} exceeds the source budget: {len(source)}")
        (root / (name + ".bf")).write_text(source)
        print(name, len(source.strip()))
