"""Assemble Brainfuck compilers that are themselves Brainfuck programs.

Each reads source until EOF, joins runs of equal instructions and prints C, Python
or JavaScript with the same rules as the lab: 30,000 circular cells of one byte,
and EOF stored as zero.
"""

from dataclasses import dataclass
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


@dataclass(frozen=True)
class Language:
    prologue: str
    add: tuple[str, str]
    subtract: tuple[str, str]
    right: tuple[str, str]
    left: tuple[str, str]
    write: str
    read: str
    open: str
    close: str
    # An unmatched bracket replaces the end of the file, so nothing can run.
    end: str
    error: str
    tab: int = 2
    # Python needs a statement in every block and allows 20 nested loops.
    empty: str = ""
    too_deep: str = ""


C = Language(
    prologue="""#include <stdio.h>
static unsigned char t[30000];
int main(void) {
  int p = 0;
""",
    add=("t[p] += ", ";"),
    subtract=("t[p] -= ", ";"),
    right=("p = (p + ", ") % 30000;"),
    left=("p = (p + 30000 - ", ") % 30000;"),
    write="putchar(t[p]);",
    read="{ int c = getchar(); t[p] = c < 0 ? 0 : c; }",
    open="while (t[p]) {",
    close="}",
    end="  return 0;\n}\n",
    error="#error Paranteze fara pereche\n",
)
PYTHON = Language(
    prologue="""import sys


def read():
    sys.stdout.flush()
    return (sys.stdin.buffer.read(1) or b"\\0")[0]


def main():
    t, p, write = bytearray(30000), 0, sys.stdout.buffer.write
""",
    add=("t[p] = (t[p] + ", ") % 256"),
    subtract=("t[p] = (t[p] - ", ") % 256"),
    right=("p = (p + ", ") % 30000"),
    left=("p = (p - ", ") % 30000"),
    write="write(t[p:p + 1])",
    read="t[p] = read()",
    open="while t[p]:",
    close="",
    end="\n\nmain()\n",
    error='\n\nraise SystemExit("Paranteze fara pereche")\n',
    tab=4,
    empty="pass",
    too_deep="# Python accepta cel mult 20 de bucle una in alta\n",
)
JAVASCRIPT = Language(
    prologue="""const fs = require("node:fs");
const t = new Uint8Array(30000);
function read() {
  const byte = new Uint8Array(1);
  return fs.readSync(0, byte) ? byte[0] : 0;
}
function main() {
  let p = 0;
""",
    add=("t[p] += ", ";"),
    subtract=("t[p] -= ", ";"),
    right=("p = (p + ", ") % 30000;"),
    left=("p = (p + 30000 - ", ") % 30000;"),
    write="fs.writeSync(1, t, p, 1);",
    read="t[p] = read();",
    open="while (t[p]) {",
    close="}",
    end="}\nmain();\n",
    error='}\nthrow new Error("Paranteze fara pereche");\n',
)


def compiler(language):
    p = Program(temporaries=range(14, 24))
    byte, kind, last, count, depth, unmatched, running, flush, opened = range(24, 33)

    def indent():
        p.copy(depth, 5)
        p.set(6, ord(" "))
        p.raw("." * language.tab)
        p.loop(5, lambda: (p.add(5, -1), p.move(6), p.raw("." * language.tab)))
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
        moves = (language.add, language.subtract, language.right, language.left)
        p.switch(last, [lambda: None, *(repeated(*move) for move in moves)])
        p.clear(last)
        p.clear(count)

    def extend():
        p.copy(kind, last)
        p.add(count)

    def begin():
        if language.too_deep:
            p.equal(depth, 20, lambda: p.text(language.too_deep))
        statement(language.open)
        p.add(depth)

    def close():
        if language.empty:
            p.nonzero(opened, lambda: statement(language.empty))
        p.set(6, 1)
        p.nonzero(depth, lambda: (p.clear(6), p.add(depth, -1)))
        p.when(6, lambda: p.set(unmatched, 1))
        if language.close:
            statement(language.close)

    def finish():
        p.clear(running)
        p.nonzero(depth, lambda: p.set(unmatched, 1))
        p.clear(depth)
        p.set(6, 1)
        p.nonzero(unmatched, lambda: (p.clear(6), p.text(language.error)))
        p.when(6, lambda: p.text(language.end))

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
                lambda: statement(language.write),
                lambda: statement(language.read),
                begin,
                close,
                finish,
            ],
        )
        if language.empty:
            p.clear(opened)
            p.equal(kind, OPEN, lambda: p.add(opened))

    p.set(running, 1)
    p.text(language.prologue)

    def scan():
        p.read(byte)
        p.clear(kind)
        p.equal(byte, 0, lambda: p.set(kind, END))
        for symbol, value in SYMBOLS.items():
            p.equal(byte, ord(symbol), lambda value=value: p.set(kind, value))
        p.nonzero(kind, instruction)

    p.loop(running, scan)
    return p.source()


BUILDERS = {
    "bf-to-c": lambda: compiler(C),
    "bf-to-python": lambda: compiler(PYTHON),
    "bf-to-js": lambda: compiler(JAVASCRIPT),
}

if __name__ == "__main__":
    write_programs(BUILDERS, Path(__file__).resolve().parents[1] / "static/programs")
