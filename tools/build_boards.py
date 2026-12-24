"""Assemble the larger board games. As in build_arcade.py, every rule is Brainfuck.

These boards are walked by the tape pointer itself. A cell is `stride` slots wide
and slot 0 is never zero, so one loop visits the whole board and every neighbour
sits at a constant distance. That is far cheaper than indexed access.
"""

from pathlib import Path

from bf_builder import Program
from bf_english import write_programs
from build_terminal import decimal


class Field:
    def __init__(self, program, base, count, stride):
        self.program = program
        self.base = base
        self.count = count
        self.stride = stride

    def at(self, cell, slot):
        return self.base + cell * self.stride + slot

    def rider(self, slot):
        """Home of a slot that travels with the pointer, just before the board."""
        return self.at(-1, slot)

    def each(self, body, temporaries, riders=()):
        """Run `body` on every cell, with slots addressed relative to that cell.

        Riders leave their home, visit every cell in order and return.
        """
        p, stride = self.program, self.stride

        def carry(cell, distance):
            for slot in riders:
                cell.transfer(slot, slot + distance, replace=False)
            cell.move(distance)
            return cell.source().strip()

        visit = Program(temporaries=temporaries)
        body(visit)
        back = carry(Program(), -stride)
        for slot in riders:
            p.transfer(self.rider(slot), self.at(0, slot), replace=False)
        p.move(self.base)
        p.raw("[" + carry(visit, stride) + "]" + back + "[" + back + "]")
        p.ptr = self.base - stride


def pick(cell, countdown, body):
    """Run body where the travelling countdown reaches zero; it starts at index + 1."""
    cell.equal(countdown, 1, lambda: (cell.clear(countdown), body()))
    cell.nonzero(countdown, lambda: cell.add(countdown, -1))


def none(p, cells, body):
    """Run body when every listed cell is zero, holding a single register."""
    with p.temporary() as (clear,):
        p.set(clear, 1)
        for cell in cells:
            p.nonzero(cell, lambda: p.clear(clear))
        p.when(clear, body)


def shuffle(p, first, second):
    """first = 5 * first + 17 has period 256; second sums it, so repeats are rare."""
    with p.temporary() as (temp,):
        p.transfer(first, temp)
        p.loop(temp, lambda: (p.add(temp, -1), p.add(first, 5)))
    p.add(first, 17)
    p.accumulate(first, second)


def frame(p):
    p.set(1, 12)
    p.output(1)
    p.clear(1)


def number(p, value):
    decimal(p, value)
    for cell in (0, 9, 10, 11, 12, 13):
        p.clear(cell)


def print_digits(p, digits, scratch):
    """Decimal digits stored one per cell, most significant first."""
    seen, kept, temp = scratch

    def show(digit):
        p.add(digit, 48)
        p.output(digit)
        p.add(digit, -48)

    for digit in digits[:-1]:
        # `seen` sums the digits so far; it stays zero through leading zeros.
        p.loop(digit, lambda digit=digit: (p.add(digit, -1), p.add(seen), p.add(temp)))
        p.transfer(temp, digit, replace=False)
        p.loop(seen, lambda digit=digit: (show(digit), p.transfer(seen, kept, replace=False)))
        p.transfer(kept, seen, replace=False)
    show(digits[-1])
    p.clear(seen)


def carry_digits(p, digits):
    """Bring digits below 20 back to 0..9, least significant first."""
    for higher, digit in reversed(list(zip(digits, digits[1:], strict=False))):
        p.reaches(digit, 10, lambda higher=higher, digit=digit: (p.add(digit, -10), p.add(higher)))


def twenty_forty_eight():
    """Tiles hold exponents. Every direction becomes "left" by flipping the board."""
    p = Program(temporaries=range(25, 35))
    playing, key, first, second, vertical, back, valid, spawns, free, place, tile = range(14, 25)
    stride, value = 8, 1
    tiles = Field(p, 68, 16, stride)
    rows = Field(p, 68, 4, 4 * stride)
    line = [column * stride + value for column in range(4)]
    # Slots that travel between rows, and between tiles.
    changed, won = 2, 3
    digits = tuple(range(18, 24))
    scratch = (*range(10, 16), *range(26, 32))
    countdown, fresh = 2, 3
    for index in range(16):
        p.set(tiles.at(index, 0), 2 if index % 4 == 3 else 1)

    def swap(cells, a, b):
        cells.transfer(a, a + 1, replace=False)
        cells.transfer(b, a, replace=False)
        cells.transfer(a + 1, b, replace=False)

    def transpose():
        for row in range(4):
            for column in range(row):
                swap(p, tiles.at(4 * column + row, value), tiles.at(4 * row + column, value))

    def mirror():
        rows.each(
            lambda row: (swap(row, line[1], line[2]), swap(row, line[0], line[3])),
            (),
        )

    def slide(row):
        later, gain, passes = 4, 5, 6

        def close(left, right):
            row.nonzero(
                right, lambda: (row.set(changed, 1), row.transfer(right, left, replace=False))
            )

        def compact():
            for left, right in zip(line, line[1:], strict=False):
                row.equal(left, 0, lambda left=left, right=right: close(left, right))

        def merge(left, right, target):
            row.add(left)
            row.clear(right)
            row.set(changed, 1)
            row.copy(left, target)

        def combine():
            for left, right in zip(line, line[1:], strict=False):
                target = later if left == line[2] else gain
                row.nonzero(
                    left,
                    lambda left=left, right=right, target=target: row.same(
                        left, right, lambda: merge(left, right, target)
                    ),
                )

        row.set(passes, 4)

        def step():
            row.add(passes, -1)
            compact()
            row.equal(passes, 1, combine)

        row.loop(passes, step)

        # A row merges at most twice, and never on both of its first two pairs.
        def points(exponent):
            for cell, digit in zip(digits, f"{2**exponent:06d}", strict=True):
                if digit != "0":
                    row.add(cell, int(digit))
            if exponent == 11:
                row.set(won, 1)

        def reward():
            row.add(passes, -1)
            row.switch(
                gain,
                [lambda: None]
                + [lambda exponent=exponent: points(exponent) for exponent in range(1, 17)],
            )
            carry_digits(row, digits)
            row.transfer(later, gain)

        row.set(passes, 2)
        row.loop(passes, reward)
        row.clear(gain)

    def play_move():
        p.clear(valid)
        p.set(free, 2)

        def half():
            # Flip, slide, then undo the flips in reverse order.
            p.equal(free, 1, lambda: p.nonzero(back, mirror))
            p.nonzero(vertical, transpose)

            def forward():
                p.nonzero(back, mirror)
                rows.each(slide, scratch, (changed, won, *digits))

            p.equal(free, 2, forward)
            p.add(free, -1)

        p.loop(free, half)
        p.transfer(rows.rider(changed), spawns)

    def spawn():
        p.add(spawns, -1)
        shuffle(p, first, second)
        # About one new tile in ten is a 4.
        p.set(tile, 2)
        p.reaches(second, 26, lambda: p.add(tile, -1))
        p.transfer(tile, tiles.rider(fresh))
        shuffle(p, first, second)
        tiles.each(
            lambda cell: cell.equal(value, 0, lambda: cell.add(countdown)),
            range(4, 8),
            (countdown,),
        )
        p.transfer(tiles.rider(countdown), free)
        # Dividing by three first keeps the short cycles of the low bits out.
        p.copy(second, 5)
        p.set(6, 3)
        p.clear(place)

        def third():
            p.add(5, -1)
            p.add(6, -1)

            def whole():
                p.set(6, 3)
                p.add(place)
                p.equal_cells(place, free, lambda: p.clear(place))

            p.equal(6, 0, whole)

        p.loop(5, third)
        p.clear(6)
        p.add(place)
        p.transfer(place, tiles.rider(countdown))
        tiles.each(
            lambda cell: cell.equal(
                value, 0, lambda: pick(cell, countdown, lambda: cell.copy(fresh, value))
            ),
            (4, 5, 6, 7, 12, 13, 14, 15),
            (countdown, fresh),
        )
        p.clear(tiles.rider(fresh))

    def look_for_moves():
        def compare(cell):
            def found():
                cell.set(countdown, 1)

            cell.equal(value, 0, found)
            cell.equal(0, 1, lambda: cell.same(value, value + stride, found))
            # Below the last row there are only empty cells.
            cell.same(value, value + 4 * stride, found)

        tiles.each(compare, (3, 4, 5, 6, 7, 11, 12, 13), (countdown,))

    def draw():
        frame(p)

        def show(cell):
            glyph, space = 2, 3

            def tile_text(exponent):
                previous = 48
                for character in str(2**exponent).encode():
                    cell.add(glyph, character - previous)
                    cell.output(glyph)
                    previous = character

            cell.set(glyph, 48)
            cell.switch(
                value,
                [lambda: (cell.add(glyph, -2), cell.output(glyph))]
                + [lambda exponent=exponent: tile_text(exponent) for exponent in range(1, 17)],
            )
            cell.clear(glyph)
            cell.set(space, 32)
            cell.equal(0, 2, lambda: cell.set(space, 10))
            cell.output(space)
            cell.clear(space)

        tiles.each(show, range(4, 8))
        p.text("Scor: ")
        print_digits(p, [rows.rider(digit) for digit in digits], (60, 61, 53))
        p.text("\n")
        p.nonzero(rows.rider(won), lambda: p.text("Ai facut 2048!\n"))

    p.set(playing, 1)
    p.set(spawns, 2)
    p.text("\fAlege tabla: orice tasta\n")
    p.read(first)

    def play():
        p.loop(spawns, spawn)
        look_for_moves()
        draw()
        p.set(valid, 1)

        def turn():
            p.read(key)
            p.accumulate(key, first)
            p.clear(valid)
            p.clear(vertical)
            p.clear(back)
            p.equal(key, 0, lambda: p.clear(playing))
            for letter, across, reverse in (("a", 0, 0), ("d", 0, 1), ("w", 1, 0), ("s", 1, 1)):

                def aim(across=across, reverse=reverse):
                    p.add(vertical, across)
                    p.add(back, reverse)
                    p.add(valid)

                p.equal(key, ord(letter), aim)
            p.nonzero(valid, play_move)

        def stuck():
            p.clear(playing)
            p.text("Nu mai ai mutari\n")

        p.when(tiles.rider(countdown), turn)
        p.when(valid, stuck)

    p.loop(playing, play)
    return p.source()


def below(p, source, limit, body):
    """Run body when source < limit; anything smaller than the range start wraps high."""
    with p.temporary() as (inside,):
        p.set(inside, 1)
        p.reaches(source, limit, lambda: p.clear(inside))
        p.when(inside, body)


AROUND = tuple((dx, dy) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dx or dy)
EDGE, INSIDE, LINE_END = 1, 2, 3


def outline(p, field, width, height, top=EDGE, bottom=EDGE):
    """Mark a width x height board inside a one-cell border, for a fresh tape."""
    for row in range(height + 2):
        for column in range(width + 2):
            kind = EDGE
            if row == 0:
                kind = top
            elif row == height + 1:
                kind = bottom
            elif column == width + 1:
                kind = LINE_END
            elif column:
                kind = INSIDE
            p.add(field.at(row * (width + 2) + column, 0), kind)


def minesweeper():
    """Nine by nine, ten mines, placed after the first move and never next to it."""
    p = Program(temporaries=range(14, 24))
    playing, key, column, row, mode, first, second, mines, lost, dirty = range(24, 34)
    kind, mine, near, shown, flag, fresh, one, two, three = range(9)
    size, across = 9, 11
    stride = 11
    field = Field(p, 46, across * across, stride)
    around = [stride * (across * dy + dx) for dx, dy in AROUND]
    scratch = (9, 10, 20, 21, 31, 32, 42, 43)
    outline(p, field, size, size)

    def draw():
        frame(p)
        p.copy(lost, field.rider(two))

        def show(cell):
            glyph = 9

            def inside():
                cell.set(glyph, ord("#"))
                cell.nonzero(flag, lambda: cell.set(glyph, ord("F")))
                cell.nonzero(flag, lambda: cell.add(three))

                def number_or_dot():
                    cell.set(glyph, 48)
                    cell.accumulate(near, glyph)
                    cell.equal(near, 0, lambda: cell.set(glyph, ord(".")))

                cell.nonzero(shown, number_or_dot)
                none(cell, (shown, mine), lambda: cell.add(one))
                cell.nonzero(two, lambda: cell.nonzero(mine, lambda: cell.set(glyph, ord("*"))))
                cell.output(glyph)

            def newline():
                cell.set(glyph, 10)
                cell.output(glyph)

            cell.switch(kind, [lambda: None, lambda: None, inside, newline])
            cell.clear(glyph)

        field.each(show, (10, 20, 21, 31, 32, 42, 43), (one, two, three))
        p.clear(field.rider(two))
        p.text("Stegulete: ")
        p.transfer(field.rider(three), 8)
        number(p, 8)
        p.clear(8)
        p.text("\n")

    def choose():
        """Open, flag, or open the very first cell together with its neighbours."""

        def act(cell):
            def opened():
                cell.equal(flag, 0, lambda: cell.add(fresh))

            def flagged():
                cell.equal(shown, 0, lambda: cell.toggle(flag))

            def started():
                def spread():
                    cell.add(fresh)
                    for neighbour in around:
                        cell.add(neighbour + fresh)
                    cell.add(two)

                cell.equal(flag, 0, spread)

            pick(
                cell,
                one,
                lambda: cell.switch(two, [lambda: None, opened, flagged, started]),
            )

        p.transfer(mode, field.rider(two))
        field.each(act, scratch, (one, two))
        p.transfer(field.rider(two), mode)

    def place():
        """Only a hidden inner cell away from the first move accepts a mine."""
        shuffle(p, first, second)
        p.copy(second, field.rider(one))
        p.add(field.rider(one))

        def bury(cell):
            def candidate():
                def dig():
                    cell.set(mine, 1)
                    cell.set(two, 1)
                    for neighbour in around:
                        cell.add(neighbour + near)

                cell.equal(kind, INSIDE, lambda: none(cell, (mine, fresh), dig))

            pick(cell, one, candidate)

        field.each(bury, scratch, (one, two))
        p.clear(field.rider(one))
        p.when(field.rider(two), lambda: p.add(mines, -1))

    def spread():
        """Open marked cells; an empty one marks its neighbours for the next look."""

        def visit(cell):
            def reveal():
                def hidden():
                    cell.set(shown, 1)
                    cell.nonzero(mine, lambda: cell.set(two, 1))

                    def empty():
                        cell.set(one, 1)
                        for neighbour in around:
                            cell.add(neighbour + fresh)

                    none(cell, (near, mine), empty)

                cell.equal(kind, INSIDE, lambda: none(cell, (shown, flag), hidden))

            cell.when(fresh, reveal)

        field.each(visit, scratch, (one, two))
        p.transfer(field.rider(one), dirty)
        p.when(field.rider(two), lambda: p.set(lost, 1))

    p.add(playing)
    p.add(mines, 10)
    p.text("\fAlege campul: orice tasta\n")
    p.read(first)

    def play():
        draw()
        p.set(dirty, 1)

        def swept():
            p.clear(playing)
            p.text("Camp curatat!\n")

        def exploded():
            p.clear(playing)
            p.text("Ai calcat pe o mina\n")

        p.equal(field.rider(one), 0, swept)
        p.clear(field.rider(one))
        p.nonzero(lost, exploded)

        def turn():
            p.read(key)
            p.accumulate(key, first)
            p.equal(key, 0, lambda: p.clear(playing))
            p.clear(mode)
            # a..i opens and A..I flags; then the row, 1..9.
            p.transfer(key, column)
            p.add(column, -ord("A"))
            below(p, column, size, lambda: p.set(mode, 2))

            def lower():
                p.add(column, ord("A") - ord("a"))

                def opening():
                    p.set(mode, 1)
                    p.equal(mines, 10, lambda: p.set(mode, 3))

                below(p, column, size, opening)

            p.equal(mode, 0, lower)

            def target():
                p.read(row)
                p.accumulate(row, first)
                p.add(row, -ord("1"))

                def valid():
                    p.loop(row, lambda: (p.add(row, -1), p.add(column, across)))
                    p.add(column, across + 2)
                    p.transfer(column, field.rider(one))
                    choose()
                    p.equal(mode, 4, lambda: p.loop(mines, place))
                    p.set(dirty, 1)
                    p.loop(dirty, spread)

                below(p, row, size, valid)
                p.clear(row)

            p.nonzero(mode, target)

        p.nonzero(playing, turn)
        p.clear(dirty)

    p.loop(playing, play)
    return p.source()


def connect_four():
    """The program tries every column: win, block, avoid gifts, prefer the centre.

    Trial pieces fall on the real board, a pass looks for four, and they are removed.
    """
    p = Program(temporaries=range(24, 34))
    playing, key, column, phase, attempt, choice, under, side, keep, placed, won, moves = range(
        12, 24
    )
    result, drops = 34, 35
    kind, value, solid, fall, trial, latest = range(6)
    runs = range(6, 10)
    one, two, three = 10, 11, 12
    stride, across, high = 15, 8, 6
    field = Field(p, 52, across * (high + 1), stride)
    scratch = (13, 14, 28, 29, 43, 44, 58, 59)
    # Seven columns and a border on the right; the floor row is solid.
    for cell in range(across * (high + 1)):
        floor = cell >= across * high
        p.add(field.at(cell, kind), 1 if floor else LINE_END if cell % across == 7 else INSIDE)
        if floor:
            p.add(field.at(cell, solid))

    def draw():
        frame(p)

        def show(cell):
            glyph = 13

            def inside():
                cell.switch(
                    value,
                    [
                        lambda symbol=symbol: cell.add(glyph, ord(symbol) - 64)
                        for symbol in (".", "X", "O")
                    ],
                )
                cell.nonzero(latest, lambda: cell.add(glyph, 32))
                cell.output(glyph)

            def newline():
                cell.set(glyph, 10)
                cell.output(glyph)

            cell.set(glyph, 64)
            cell.switch(kind, [lambda: None, lambda: None, inside, newline])
            cell.clear(glyph)

        field.each(show, scratch[1:])

    def drop():
        """A piece appears in the top row and falls while the cell below is free."""
        p.copy(column, field.rider(one))
        p.add(field.rider(one))
        p.set(field.rider(two), 2)
        p.equal(drops, 1, lambda: p.copy(side, field.rider(two)))

        def move(cell):
            pick(
                cell,
                one,
                lambda: cell.equal(solid, 0, lambda: cell.copy(two, fall)),
            )

            def falling():
                def land():
                    cell.transfer(fall, value)
                    cell.set(solid, 1)
                    cell.set(trial, 1)
                    cell.add(three)

                cell.equal(
                    across * stride + solid,
                    0,
                    lambda: cell.transfer(fall, across * stride + fall),
                )
                cell.nonzero(fall, land)

            cell.nonzero(fall, falling)

        field.each(move, scratch, (one, two, three))
        p.clear(field.rider(two))
        p.transfer(field.rider(three), placed, replace=False)
        p.add(drops, -1)

    def look():
        """Each piece passes its run length on in four directions."""
        p.copy(side, field.rider(one))

        def visit(cell):
            def extend():
                for slot, distance in zip(runs, (1, 7, 8, 9), strict=True):
                    cell.equal(slot, 3, lambda: cell.set(two, 1))
                    cell.add(slot)
                    cell.transfer(slot, distance * stride + slot, replace=False)

            cell.same(value, one, extend)
            for slot in runs:
                cell.clear(slot)

        field.each(visit, scratch, (one, two))
        p.clear(field.rider(one))
        p.transfer(field.rider(two), won)

    def settle(cell):
        cell.clear(latest)
        cell.transfer(trial, latest)

    def undo(cell):
        cell.when(trial, lambda: (cell.clear(value), cell.clear(solid)))

    def consider():
        p.switch(
            attempt,
            [lambda index=index: p.set(column, index) for index in (3, 2, 4, 1, 5, 0, 6)],
            lambda: p.copy(choice, column),
        )
        p.set(side, 1)
        p.clear(keep)
        p.set(drops, 1)
        p.switch(
            phase,
            [
                lambda: None,
                lambda: (p.add(side), p.add(keep)),
                lambda: p.add(drops),
                lambda: None,
                lambda: p.add(side),
                lambda: p.add(keep),
            ],
        )
        p.clear(placed)
        p.loop(drops, drop)
        look()
        p.set(under, 1)

        def commit():
            p.clear(under)
            field.each(settle, ())
            p.add(moves)

        p.nonzero(keep, lambda: p.nonzero(placed, commit))
        p.when(under, lambda: field.each(undo, ()))
        p.switch(phase, [lambda: None, answered, safe, search, search, moved])

    def decided():
        p.copy(column, choice)
        p.set(phase, 1)
        p.set(attempt, 7)

    def next_column():
        p.add(attempt)

        def next_phase():
            p.add(phase, -1)
            p.clear(attempt)
            p.equal(phase, 1, lambda: p.set(attempt, 7))

        p.equal(attempt, 7, next_phase)

    def search():
        p.set(under, 1)
        p.when(won, lambda: (p.clear(under), decided()))
        p.when(under, next_column)

    def safe():
        """A column is refused when the player could win on top of it."""
        p.set(under, 1)

        def legal():
            p.copy(column, choice)
            p.equal(won, 0, lambda: (p.clear(under), decided()))

        p.nonzero(placed, legal)
        p.when(under, next_column)

    def answered():
        p.clear(phase)
        p.equal(moves, 42, lambda: p.set(result, 3))
        p.when(won, lambda: p.set(result, 2))

    def moved():
        p.clear(phase)

        def legal():
            p.set(phase, 4)
            p.clear(attempt)
            p.when(won, lambda: (p.clear(phase), p.set(result, 1)))

        p.nonzero(placed, legal)

    p.add(playing)

    def play():
        draw()
        p.nonzero(result, lambda: p.clear(playing))

        def turn():
            p.text("Muta: ")
            p.read(key)
            p.equal(key, 0, lambda: p.clear(playing))
            p.transfer(key, choice)
            p.add(choice, -ord("1"))
            below(p, choice, 7, lambda: (p.set(phase, 5), p.set(attempt, 7)))
            p.loop(phase, consider)

        p.nonzero(playing, turn)

    p.loop(playing, play)
    p.switch(
        result,
        [
            lambda: None,
            lambda: p.text("Ai castigat!\n"),
            lambda: p.text("Brainfuck castiga\n"),
            lambda: p.text("Remiza\n"),
        ],
    )
    return p.source()


# Offsets (row, column) from the top left corner of the 14 x 12 board.
SEEDS = (
    ((1, 2), (2, 3), (3, 1), (3, 2), (3, 3)),
    ((5, 1), (5, 4), (6, 5), (7, 1), (7, 5), (8, 2), (8, 3), (8, 4), (8, 5)),
    ((4, 6), (4, 7), (5, 5), (5, 6), (6, 6)),
    ((4, 4), (5, 6), (6, 3), (6, 4), (6, 7), (6, 8), (6, 9)),
    ((5, 4), (5, 5), (5, 6), (5, 7), (5, 8), (5, 9), (5, 10)),
)


def life():
    """Conway's rules on a torus: what leaves on one side returns on the other."""
    width, height = 14, 12
    across, stride = width + 2, 5
    top, bottom = 4, 5
    p = Program(temporaries=range(15, 25))
    playing, key, column, row, wanted = 25, 26, 27, 28, 29
    age = tuple(range(30, 34))
    queue = tuple(range(35, 44))
    kind, alive, near, one, spare = range(stride)
    scratch = (spare, stride + one, stride + spare, 2 * stride + one, 2 * stride + spare)
    field = Field(p, 56, across * (height + 2), stride)
    rows = Field(p, 56, height + 2, across * stride)
    outline(p, field, width, height, top, bottom)

    def draw():
        frame(p)

        def show(cell):
            def inside():
                cell.set(spare, ord("."))
                cell.nonzero(alive, lambda: (cell.set(spare, ord("o")), cell.add(one)))
                cell.output(spare)

            def newline():
                cell.set(spare, 10)
                cell.output(spare)

            cell.switch(kind, [lambda: None, lambda: None, inside, newline])
            cell.clear(spare)

        field.each(show, (stride + spare, stride + near, *scratch[3:], 12), (one,))
        p.text("Generatia: ")
        print_digits(p, age, (34, 44, 45))
        p.text("  Celule: ")
        p.transfer(field.rider(one), 8)
        number(p, 8)
        p.clear(8)
        p.text("\n")

    def step():
        def announce(cell):
            def tell():
                cell.add(alive, -1)
                for dx, dy in AROUND:
                    cell.add(stride * (across * dy + dx) + near)
                cell.add(spare)

            cell.loop(alive, tell)
            cell.transfer(spare, alive, replace=False)

        def wrap_columns(line):
            last = width * stride + near
            line.transfer(near, last, replace=False)
            line.transfer(last + stride, stride + near, replace=False)

        def wrap_rows(cell):
            distance = height * across * stride
            for border, target in ((top, distance), (bottom, -distance)):
                cell.equal(
                    kind,
                    border,
                    lambda target=target: cell.transfer(near, target + near, replace=False),
                )

        def decide(cell):
            # 2 * neighbours + alive is 5, 6 or 7 exactly when the cell lives on.
            cell.loop(near, lambda: (cell.add(near, -1), cell.add(one, 2)))
            cell.loop(alive, lambda: (cell.add(alive, -1), cell.add(one)))
            cell.reaches(one, 5, lambda: cell.set(alive, 1))
            cell.reaches(one, 8, lambda: cell.clear(alive))
            cell.clear(one)

        field.each(announce, ())
        rows.each(wrap_columns, ())
        field.each(wrap_rows, scratch)
        field.each(decide, scratch)
        p.add(age[-1])
        carry_digits(p, age)
        p.reaches(age[0], 10, lambda: p.clear(age[0]))

    def toggle():
        p.transfer(queue[0], field.rider(one))
        field.each(lambda cell: pick(cell, one, lambda: cell.toggle(alive)), scratch, (one,))
        for earlier, later in zip(queue, queue[1:], strict=False):
            p.transfer(later, earlier, replace=False)

    def seed(cells):
        p.set(wanted, across)

        def spread():
            p.add(wanted, -1)
            for slot, (y, _) in zip(queue, cells, strict=False):
                p.add(slot, y + 1)

        p.loop(wanted, spread)
        for slot, (_, x) in zip(queue, cells, strict=False):
            p.add(slot, x + 2)

    def restart(cells):
        for digit in age:
            p.clear(digit)
        seed(cells)

    p.add(playing)
    seed(SEEDS[0])

    def play():
        p.loop(queue[0], toggle)
        draw()
        p.read(key)
        p.equal(key, 0, lambda: p.clear(playing))
        p.equal(key, 32, step)
        p.transfer(key, column)
        p.add(column, -48)

        def digits():
            field.each(lambda cell: cell.clear(alive), ())
            p.switch(
                column,
                [lambda: restart(())] + [lambda cells=cells: restart(cells) for cells in SEEDS],
            )
            p.set(column, 255)

        below(p, column, 1 + len(SEEDS), digits)
        p.add(column, 48 - 97)

        def letters():
            p.read(row)
            p.add(row, -97)

            def valid():
                p.loop(row, lambda: (p.add(row, -1), p.add(column, across)))
                p.add(column, across + 2)
                p.transfer(column, queue[0])

            below(p, row, height, valid)
            p.clear(row)

        below(p, column, width, letters)

    p.loop(playing, play)
    return p.source()


BUILDERS = {
    "arcade-2048": twenty_forty_eight,
    "arcade-mines": minesweeper,
    "arcade-four": connect_four,
    "arcade-life": life,
}

if __name__ == "__main__":
    write_programs(BUILDERS, Path(__file__).resolve().parents[1] / "static/programs")
