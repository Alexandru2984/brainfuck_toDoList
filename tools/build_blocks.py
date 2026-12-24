"""Assemble the falling blocks game. The board is a `Field`, as in build_boards.py.

A piece is four cell numbers. Every action, from a step to the left to a new piece,
only proposes four other numbers; one shared pass checks that the cells are free.
"""

from contextlib import contextmanager
from itertools import permutations
from pathlib import Path

from bf_builder import Program
from bf_english import write_programs
from build_boards import Field, carry_digits, frame, print_digits, shuffle

WIDTH, HIDDEN_ROWS, ROWS = 10, 2, 20
ACROSS = WIDTH + 1  # one solid cell after every row is also the wall of the next
CELLS = 1 + ACROSS * (HIDDEN_ROWS + ROWS + 1)
# Rows of each orientation inside its rotation box, clockwise: I O T S Z J L.
SHAPES = (
    ("....|####", ".. #|.. #|.. #|.. #".replace(" ", "")),
    (".##|.##",),
    (".#.|###", ".#.|.##|.#.", "...|###|.#.", ".#.|##.|.#."),
    (".##|##.", ".#.|.##|..#"),
    ("##.|.##", "..#|.##|.#."),
    ("#..|###", ".##|.#.|.#.", "...|###|..#", ".#.|.#.|##."),
    ("..#|###", ".#.|.#.|.##", "...|###|#..", "##.|.#.|.#."),
)
LEFT, RIGHT, TURN, DOWN, DROP, SPAWN = range(1, 7)


def cells(shape):
    return [
        ACROSS * y + x
        for y, row in enumerate(shape.split("|"))
        for x, square in enumerate(row)
        if square == "#"
    ]


def orientations():
    """For each piece: first cells, first state, and the change to the next state.

    Cells are listed in the order that makes the changes shortest.
    """
    pieces, turns = [], []
    for shapes in SHAPES:
        first = current = cells(shapes[0])
        # The flat I lies on the second row of its box; every piece starts on row 2.
        top = 1 if shapes[0].startswith("....") else 2
        pieces.append(([2 + ACROSS * top + 3 + cell for cell in first], len(turns)))
        for index in range(len(shapes)):
            if index + 1 == len(shapes):
                following = first
            else:
                following = min(
                    permutations(cells(shapes[index + 1])),
                    key=lambda order: sum(abs(b - a) for a, b in zip(current, order, strict=True)),
                )
            step = 1 if index + 1 < len(shapes) else -index
            turns.append(([b - a for a, b in zip(current, following, strict=True)], step))
            current = following
    return pieces, turns


def blocks():
    # Two register banks, each with its own temporaries: digits and text on the
    # left, the piece on the right next to the board. Long walks cost source.
    p = Program(temporaries=range(37, 44))
    score, lines, near_digits = tuple(range(5, 11)), tuple(range(11, 14)), range(14, 20)
    seen, kept, spill = range(20, 23)
    playing, first, second = range(23, 26)
    bag, left = range(26, 33), 33
    candidate, search, deals = range(34, 37)
    key, todo, following, incoming, attempt, colour, state = range(44, 51)
    squares, trial, turned = range(51, 55), range(55, 59), 59
    spare, count, valid = range(60, 63)
    kind, value, mark, proposed, one, two = range(6)
    stride = 6
    field = Field(p, 69, CELLS, stride)
    scratch = (10, 11, 16, 17, 22, 23, 28, 29)
    below = ACROSS * stride
    pieces, turns = orientations()

    def prepare():
        """Cell kinds: 1 is never printed, 2 is the board and 3 ends a line."""
        solid = [0] + [ACROSS * row + ACROSS for row in range(HIDDEN_ROWS)]
        floor = range(CELLS - ACROSS, CELLS)
        for cell in range(1 + ACROSS * HIDDEN_ROWS):
            p.add(field.at(cell, kind))
            if cell in solid:
                p.add(field.at(cell, value), 8)
        row = Program()
        row.ptr = one
        row.add(one, -1)
        for column in range(WIDTH):
            row.add(column * stride + kind, 2)
        row.add(WIDTH * stride + kind, 3)
        row.add(WIDTH * stride + value, 8)
        row.transfer(one, below + one, replace=False)
        row.move(below + one)
        p.add(field.at(1 + ACROSS * HIDDEN_ROWS, one), ROWS)
        p.raw("[" + row.source().strip() + "]")
        p.ptr = field.at(floor[0], one)
        for cell in floor:
            p.add(field.at(cell, kind))
            p.add(field.at(cell, value), 8)

    @contextmanager
    def digits_nearby():
        usual, p.temporaries = p.temporaries, near_digits
        yield
        p.temporaries = usual

    def deal():
        """Deal all seven pieces before any of them returns."""
        p.add(deals, -1)
        p.transfer(following, incoming)
        shuffle(p, first, second)
        p.copy(second, spare)

        def count_up():
            p.add(candidate)
            p.equal(candidate, 7, lambda: p.clear(candidate))

        p.loop(spare, lambda: (p.add(spare, -1), count_up()))
        p.set(search, 1)

        def look():
            p.switch(
                candidate,
                [lambda flag=flag: p.when(flag, lambda: p.clear(search)) for flag in bag],
            )
            p.nonzero(search, count_up)

        p.loop(search, look)
        p.copy(candidate, following)
        p.add(left, -1)

        def refill():
            p.add(left, 7)
            for flag in bag:
                p.add(flag)

        p.equal(left, 0, refill)

    def propose():
        for source, target in zip((*squares, state), (*trial, turned), strict=True):
            p.copy(source, target)

        def shift(amount):
            for cell in trial:
                p.add(cell, amount)

        def turn():
            def change(distances, step):
                for cell, distance in zip(trial, distances, strict=True):
                    p.add(cell, distance)
                p.add(turned, step)

            p.switch(state, [lambda turn=turn: change(*turn) for turn in turns])
            # Next to a wall or a block, try to turn one or two columns away.
            p.switch(
                attempt,
                [lambda: None, *(lambda n=n: shift(n) for n in (1, -1, 2, -2))],
            )

        def spawn():
            for cell in (*trial, turned):
                p.clear(cell)

            def place(index, positions, start):
                p.set(colour, index + 1)
                for cell, position in zip(trial, positions, strict=True):
                    p.add(cell, position - 28)
                p.add(turned, start)

            p.switch(
                incoming,
                [lambda i=i, piece=piece: place(i, *piece) for i, piece in enumerate(pieces)],
            )
            shift(28)

        p.switch(
            todo,
            [
                lambda: None,
                lambda: shift(-1),
                lambda: shift(1),
                turn,
                lambda: shift(ACROSS),
                lambda: shift(ACROSS),
                spawn,
            ],
        )

    def check():
        """Mark the proposed squares; the move is valid when all four are free."""

        def visit(cell):
            def landed():
                cell.clear(one)
                cell.equal(value, 0, lambda: (cell.add(proposed), cell.add(two)))

            cell.equal(one, 1, landed)
            cell.nonzero(one, lambda: cell.add(one, -1))

        def square():
            p.add(count, -1)
            head = field.rider(one)
            p.loop(trial[0], lambda: (p.add(trial[0], -1), p.add(spare), p.add(head)))
            for earlier, later in zip(trial, trial[1:], strict=False):
                p.transfer(later, earlier, replace=False)
            p.transfer(spare, trial[-1], replace=False)
            field.each(visit, scratch, (one, two))

        p.set(count, 4)
        p.loop(count, square)

        def accept():
            p.set(valid, 1)
            p.copy(colour, field.rider(one))
            for source, target in zip((*trial, turned), (*squares, state), strict=True):
                p.transfer(source, target)

        p.clear(valid)
        p.equal(field.rider(two), 4, accept)
        p.clear(field.rider(two))

        def redraw(cell):
            def paint():
                cell.clear(mark)
                cell.when(proposed, lambda: cell.copy(one, mark))

            cell.nonzero(one, paint)
            cell.clear(proposed)

        field.each(redraw, scratch, (one,))
        p.clear(field.rider(one))

    def settle():
        def scan(cell):
            def full():
                cell.add(two)
                for column in range(1, WIDTH + 1):
                    cell.clear(value - column * stride)
                    cell.add(proposed - column * stride)

            def line_end():
                cell.equal(one, WIDTH, full)
                cell.clear(one)

            cell.transfer(mark, value, replace=False)
            cell.switch(
                kind,
                [
                    lambda: None,
                    lambda: None,
                    lambda: cell.nonzero(value, lambda: cell.add(one)),
                    line_end,
                ],
            )

        field.each(scan, scratch, (one, two))
        p.transfer(field.rider(two), count)

        def reward():
            p.transfer(count, kept)
            with digits_nearby():
                p.accumulate(kept, lines[-1])
                carry_digits(p, lines)
                # 100, 300, 500 or 800 points for one to four rows.
                p.add(kept, -1)
                p.add(score[-3])
                p.reaches(kept, 3, lambda: p.add(score[-3]))
                p.loop(kept, lambda: (p.add(kept, -1), p.add(score[-3], 2)))
                carry_digits(p, score)
            p.set(count, 1)

        def fall():
            """A removed row is a gap; every row above a gap moves into it."""
            p.clear(count)

            def visit(cell):
                def move():
                    cell.transfer(value, below + value, replace=False)
                    cell.clear(below + proposed)
                    cell.add(proposed)
                    cell.set(one, 1)

                cell.equal(proposed, 0, lambda: cell.nonzero(below + proposed, move))

            field.each(visit, scratch, (one,))
            p.transfer(field.rider(one), count)

        p.nonzero(count, reward)
        p.loop(count, fall)
        field.each(lambda cell: cell.clear(proposed), ())
        p.set(todo, SPAWN)
        p.set(deals, 1)

    def draw():
        frame(p)

        def show(cell):
            def square():
                cell.accumulate(value, one)
                cell.accumulate(mark, one)
                cell.set(two, ord("."))
                cell.nonzero(one, lambda: cell.set(two, 64))
                cell.transfer(one, two, replace=False)
                cell.output(two)

            def newline():
                cell.set(two, 10)
                cell.output(two)

            cell.switch(kind, [lambda: None, lambda: None, square, newline])
            cell.clear(two)

        field.each(show, scratch)
        p.text("Urmeaza: ")
        p.set(spare, 65)
        p.accumulate(following, spare)
        p.output(spare)
        p.clear(spare)
        p.text("\nScor: ")
        print_digits(p, score, (seen, kept, spill))
        p.text("\nLinii: ")
        print_digits(p, lines, (seen, kept, spill))
        p.text("\n")

    def step():
        p.loop(deals, deal)
        propose()
        check()
        p.set(search, 1)

        def accepted():
            # A dropped piece keeps falling until it is refused.
            p.equal(todo, DROP, lambda: p.clear(search))
            p.when(search, lambda: p.clear(todo))

        def refused():
            def next_attempt():
                p.add(attempt)
                p.equal(attempt, 5, lambda: p.clear(todo))

                def only_long():
                    p.set(search, 1)
                    p.equal(colour, 1, lambda: p.clear(search))
                    p.when(search, lambda: p.clear(todo))

                # Only the long piece may jump two columns.
                p.equal(attempt, 3, only_long)

            p.equal(todo, DROP, lambda: p.set(todo, DOWN))
            p.switch(
                todo,
                [
                    lambda: None,
                    lambda: p.clear(todo),
                    lambda: p.clear(todo),
                    next_attempt,
                    settle,
                ],
                # There is no room for the new piece.
                lambda: (p.clear(todo), p.clear(playing)),
            )

        p.when(valid, accepted)
        p.when(search, refused)

    prepare()
    p.add(playing)
    for flag in bag:
        p.add(flag)
    p.add(left, 7)
    p.text("\fAlege piesele: orice tasta\n")
    p.read(first)
    p.add(deals, 2)
    p.add(todo, SPAWN)

    def play():
        p.clear(attempt)
        p.loop(todo, step)
        draw()

        def turn():
            p.read(key)
            p.accumulate(key, first)
            p.equal(key, 0, lambda: p.clear(playing))
            passed = 0
            for symbol, action in (
                (" ", DROP),
                (".", DOWN),
                ("a", LEFT),
                ("d", RIGHT),
                ("s", DOWN),
                ("w", TURN),
            ):
                p.add(key, passed - ord(symbol))
                passed = ord(symbol)
                p.equal(key, 0, lambda action=action: p.set(todo, action))

        p.nonzero(playing, turn)

    p.loop(playing, play)
    p.text("Sfarsit de joc\n")
    return p.source()


BUILDERS = {"arcade-blocks": blocks}

if __name__ == "__main__":
    write_programs(BUILDERS, Path(__file__).resolve().parents[1] / "static/programs")
