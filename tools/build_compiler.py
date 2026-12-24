"""Assemble a Brainfuck to C compiler that is itself a Brainfuck program.

It reads source until EOF, joins runs of equal instructions and prints C with the
same rules as the lab: 30,000 circular cells of one byte, and EOF stored as zero.
"""

from pathlib import Path

from bf_builder import Program
from bf_english import write_programs
from build_boards import number

PLUS, MINUS, RIGHT, LEFT, OUTPUT, INPUT, OPEN, CLOSE, END = range(1, 10)
SYMBOLS = {
    "+": PLUS,
    "-": MINUS,
    ">": RIGHT,
    "<": LEFT,
    ".": OUTPUT,
    ",": INPUT,
    "[": OPEN,
    "]": CLOSE,
}
PROLOGUE = """#include <stdio.h>
static unsigned char t[30000];
int main(void) {
  int p = 0;
"""


def compiler():
    p = Program(temporaries=range(14, 24))
    byte, kind, last, count, depth, unmatched, running, flush = range(24, 32)

    def indent():
        p.copy(depth, 5)
        p.set(6, 32)
        p.output(6)
        p.output(6)
        p.loop(5, lambda: (p.add(5, -1), p.output(6), p.output(6)))
        p.clear(6)

    def statement(text):
        indent()
        p.text(text + "\n")

    def repeated(before, after):
        def emit():
            p.text(before)
            number(p, count)
            p.text(after + "\n")

        return emit

    def write_run():
        indent()
        p.switch(
            last,
            [
                lambda: None,
                repeated("t[p] += ", ";"),
                repeated("t[p] -= ", ";"),
                repeated("p = (p + ", ") % 30000;"),
                repeated("p = (p + 30000 - ", ") % 30000;"),
            ],
        )
        p.clear(last)
        p.clear(count)

    def extend():
        p.copy(kind, last)
        p.add(count)

    def close():
        p.set(6, 1)
        p.nonzero(depth, lambda: (p.clear(6), p.add(depth, -1)))
        p.when(6, lambda: p.set(unmatched, 1))
        statement("}")

    def finish():
        p.clear(running)
        p.nonzero(depth, lambda: p.set(unmatched, 1))
        p.clear(depth)
        p.nonzero(unmatched, lambda: p.text("#error Paranteze fara pereche\n"))
        p.text("  return 0;\n}\n")

    def instruction():
        # A run ends at a different instruction, or when its counter is full.
        p.copy(last, flush)
        p.equal_cells(kind, last, lambda: p.clear(flush))
        p.equal(count, 255, lambda: p.set(flush, 1))
        p.when(flush, write_run)
        p.switch(
            kind,
            [
                lambda: None,
                extend,
                extend,
                extend,
                extend,
                lambda: statement("putchar(t[p]);"),
                lambda: statement("{ int c = getchar(); t[p] = c < 0 ? 0 : c; }"),
                lambda: (statement("while (t[p]) {"), p.add(depth)),
                close,
                finish,
            ],
        )

    p.set(running, 1)
    p.text(PROLOGUE)

    def scan():
        p.read(byte)
        p.clear(kind)
        p.equal(byte, 0, lambda: p.set(kind, END))
        for symbol, value in SYMBOLS.items():
            p.equal(byte, ord(symbol), lambda value=value: p.set(kind, value))
        p.nonzero(kind, instruction)

    p.loop(running, scan)
    return p.source()


BUILDERS = {"bf-to-c": compiler}

if __name__ == "__main__":
    write_programs(BUILDERS, Path(__file__).resolve().parents[1] / "static/programs")
