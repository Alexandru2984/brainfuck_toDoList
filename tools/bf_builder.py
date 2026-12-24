"""Small build-time assembler. Generated .bf files execute all algorithm logic.

Registers are physical BF cells. Structured helpers emit only the eight BF
instructions; they are never called by the web runtime.
"""

from contextlib import contextmanager

from bf_english import message


class Program:
    def __init__(self, temporaries=range(16, 30)):
        self.parts = []
        self.ptr = 0
        self.used = set()
        self.temporaries = temporaries

    def move(self, cell):
        delta = cell - self.ptr
        self.parts.append(">" * delta if delta >= 0 else "<" * -delta)
        self.ptr = cell

    def raw(self, code):
        self.parts.append(code)

    def add(self, cell, amount=1):
        self.move(cell)
        n = amount % 256
        self.raw("+" * n if n <= 128 else "-" * (256 - n))

    def clear(self, cell):
        self.move(cell)
        self.raw("[-]")

    def set(self, cell, value):
        self.clear(cell)
        self.add(cell, value)

    @contextmanager
    def temporary(self, count=1):
        cells = [i for i in self.temporaries if i not in self.used][:count]
        if len(cells) != count:
            raise RuntimeError("Temporary register budget exceeded")
        self.used.update(cells)
        try:
            yield cells
        finally:
            for cell in cells:
                self.clear(cell)
            self.used.difference_update(cells)

    def transfer(self, source, target, replace=True):
        if source == target:
            raise ValueError("Distinct registers required")
        if replace:
            self.clear(target)
        self.move(source)
        self.raw("[")
        self.add(source, -1)
        self.add(target)
        self.move(source)
        self.raw("]")

    def copy(self, source, target):
        if source == target:
            return
        with self.temporary() as (temp,):
            self.clear(target)
            self.clear(temp)
            self.move(source)
            self.raw("[")
            self.add(source, -1)
            self.add(target)
            self.add(temp)
            self.move(source)
            self.raw("]")
            self.transfer(temp, source, replace=False)

    def loop(self, cell, body):
        self.move(cell)
        self.raw("[")
        body()
        self.move(cell)
        self.raw("]")

    def equal(self, source, value, body):
        with self.temporary(2) as (check, flag):
            self.copy(source, check)
            self.add(check, -value)
            self.set(flag, 1)
            self.loop(check, lambda: (self.clear(check), self.clear(flag)))
            self.loop(flag, lambda: (self.clear(flag), body(), self.clear(flag)))

    def nonzero(self, source, body):
        with self.temporary() as (flag,):
            self.copy(source, flag)
            self.loop(flag, lambda: (self.clear(flag), body(), self.clear(flag)))

    def when(self, flag, body):
        """Run once and consume the flag; needs no temporary registers."""
        self.loop(flag, lambda: (self.clear(flag), body(), self.clear(flag)))

    def greater_equal(self, left, right, target):
        """Unsigned byte comparison; operands remain unchanged."""
        with self.temporary(2) as (a, b):
            self.copy(left, a)
            self.copy(right, b)
            self.set(target, 1)

            def compare():
                self.equal(a, 0, lambda: (self.clear(target), self.clear(b)))
                self.nonzero(a, lambda: (self.add(a, -1), self.add(b, -1)))

            self.loop(b, compare)

    def switch(self, source, bodies, otherwise=None):
        """Run bodies[source]; one nested test per case, so long tables stay short."""
        with self.temporary(2) as (rest, untouched):
            self.copy(source, rest)
            self.set(untouched, 1)

            def level(case):
                if case == len(bodies):
                    self.clear(rest)
                    self.clear(untouched)
                    if otherwise:
                        otherwise()
                    return
                self.loop(rest, lambda: (self.add(rest, -1), level(case + 1)))
                self.loop(untouched, lambda: (self.clear(untouched), bodies[case]()))

            level(0)

    def reaches(self, source, minimum, body):
        """Run body when source >= minimum; meant for small constants."""
        with self.temporary(2) as (rest, flag):
            self.copy(source, rest)
            self.move(rest)
            self.raw("[-" * minimum)
            self.add(flag)
            self.clear(rest)
            self.raw("]" * minimum)
            self.when(flag, body)

    def same(self, left, right, body):
        """Shorter equal_cells for boards: subtracts right in place and restores it."""
        with self.temporary(3) as (difference, spare, flag):
            self.copy(left, difference)

            def subtract():
                self.add(right, -1)
                self.add(difference, -1)
                self.add(spare)

            self.loop(right, subtract)
            self.transfer(spare, right, replace=False)
            self.set(flag, 1)
            self.loop(difference, lambda: (self.clear(difference), self.clear(flag)))
            self.when(flag, body)

    def equal_cells(self, left, right, body):
        with self.temporary(2) as (a, b):
            self.copy(left, a)
            self.copy(right, b)
            self.loop(b, lambda: (self.add(b, -1), self.add(a, -1)))
            self.equal(a, 0, body)

    def read(self, cell):
        self.move(cell)
        self.raw(",")

    def output(self, cell):
        self.move(cell)
        self.raw(".")

    def literal(self, text, cell=14):
        for byte in message(text).encode("utf-8"):
            self.set(cell, byte)
            self.output(cell)

    def accumulate(self, source, target):
        """target += source, restoring source through one temporary."""
        with self.temporary() as (temp,):
            self.clear(temp)
            self.loop(source, lambda: (self.add(source, -1), self.add(target), self.add(temp)))
            self.transfer(temp, source, replace=False)

    def toggle(self, cell):
        """Exchange 0 and 1."""
        with self.temporary() as (temp,):
            self.set(temp, 1)
            self.loop(cell, lambda: (self.add(cell, -1), self.add(temp, -1)))
            self.transfer(temp, cell, replace=False)

    def text(self, value, cells=(1, 2, 3, 4)):
        """Emit text from one relative cell or a small bank, whichever is shorter.

        The bank holds newline, punctuation, capitals and lower case, so most
        neighbouring characters are only a few increments apart.
        """
        data = message(value).encode("utf-8")

        def emit(program, values):
            for byte in data:
                cell = min(
                    values,
                    key=lambda c: abs(byte - values[c]) + abs(c - program.ptr),
                )
                program.add(cell, byte - values[cell])
                program.output(cell)
                values[cell] = byte

        def single(program):
            program.clear(cells[0])
            emit(program, {cells[0]: 0})
            program.clear(cells[0])

        def bank(program):
            for cell in cells:
                program.clear(cell)
            counter, low, upper, lower = cells
            program.add(counter, 8)

            def fill():
                program.add(low, 4)
                program.add(upper, 9)
                program.add(lower, 13)
                program.add(counter, -1)

            program.loop(counter, fill)
            emit(program, {counter: 0, low: 32, upper: 72, lower: 104})
            for cell in cells:
                program.clear(cell)

        candidates = []
        for build in (single, bank):
            trial = Program()
            trial.ptr = self.ptr
            build(trial)
            candidates.append(trial)
        best = min(candidates, key=lambda trial: len("".join(trial.parts)))
        self.parts.extend(best.parts)
        self.ptr = best.ptr

    def array(self, base, index, value, write=False):
        """Indexed access using BF counters, breadcrumbs and a carried byte.

        Slots: counter, value, breadcrumb, carrier. Cells base-2/base-1 must
        remain zero. The return walk drains its counters and breadcrumbs.
        """
        self.copy(index, base)
        if write:
            self.copy(value, base + 3)
        self.move(base)
        walk = "[-[->>>>+<<<<]>>+>[->>>>+<<<<]>]"
        access = ">[-]>>[-<<+>>]<<<" if write else ">[<+>>+<-]>[<+>-]<<"
        back = "<<[[-]>>[-<<<<+>>>>]<<<<<<]>>"
        self.raw(walk + access + back)
        self.ptr = base
        if not write:
            self.transfer(base, value)

    def source(self):
        # Adjacent pointer runs can cancel between build-time helpers.
        code = "".join(self.parts)
        while "><" in code or "<>" in code:
            code = code.replace("><", "").replace("<>", "")
        return code + "\n"
