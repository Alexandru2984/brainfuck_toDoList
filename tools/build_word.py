"""Assemble the word of the day: guess five letters in at most six tries.

The program holds 256 answers. Similar words follow each other, and only the
difference between neighbours is written, inside loops nested once per word.
"""

from pathlib import Path

from bf_builder import Program
from bf_english import translated, write_programs
from words import ENGLISH, ROMANIAN, words

LENGTH, TRIES = 5, 6
ABSENT, PRESENT, EXACT = range(3)


def distance(left, right):
    return sum(abs(ord(a) - ord(b)) for a, b in zip(left, right, strict=True))


def shortest_path(answers):
    """Order the words so that neighbours differ little: nearest first, then 2-opt."""
    rest = sorted(answers)
    path = [rest.pop(0)]
    while rest:
        path.append(min(rest, key=lambda word: (distance(path[-1], word), word)))
        rest.remove(path[-1])
    improved = True
    while improved:
        improved = False
        for i in range(1, len(path) - 2):
            for j in range(i + 1, len(path) - 1):
                before = distance(path[i - 1], path[i]) + distance(path[j], path[j + 1])
                after = distance(path[i - 1], path[j]) + distance(path[i], path[j + 1])
                if after < before:
                    path[i : j + 1] = reversed(path[i : j + 1])
                    improved = True
    return path


def word_of_the_day():
    p = Program(temporaries=range(33, 39))
    index, day, hits, tries, playing = 9, 10, 11, 12, 13
    # Three rotating queues; `work` is the copy whose letters get used up.
    target, work, guess, marks = (range(start, start + LENGTH) for start in (14, 21, 27, 40))
    spare, count, inner = 32, 39, 20

    def times(counter, amount, body):
        p.set(counter, amount)
        p.loop(counter, lambda: (p.add(counter, -1), body()))

    def rotate(*queues):
        for queue in queues:
            p.transfer(queue[0], spare, replace=False)
            for earlier, later in zip(queue, queue[1:], strict=False):
                p.transfer(later, earlier, replace=False)
            p.transfer(spare, queue[-1], replace=False)

    def choose_word():
        """day = 16 * high + low; 77 * day + 13 visits all 256 words in a mixed order."""
        for weight in (16, 1):
            p.read(spare)
            p.add(spare, -ord("a"))
            p.loop(spare, lambda weight=weight: (p.add(spare, -1), p.add(day, weight)))
        p.add(index, 13)
        p.loop(day, lambda: (p.add(day, -1), p.add(index, 77)))
        path = shortest_path(words(translated(ROMANIAN, ENGLISH)))

        def change(previous, following):
            for cell, a, b in zip(target, previous, following, strict=True):
                if a != b:
                    p.add(cell, ord(b) - ord(a))

        change("\0" * LENGTH, path[0])
        for previous, following in zip(path, path[1:], strict=False):
            p.move(index)
            p.raw("[-")
            change(previous, following)
        p.move(index)
        p.raw("]" * (len(path) - 1))

    def compare():
        for source, copy in zip(target, work, strict=True):
            p.copy(source, copy)

        def exact():
            def match():
                p.add(marks[0], EXACT)
                p.clear(work[0])
                p.add(hits)

            p.same(guess[0], work[0], match)
            rotate(work, guess, marks)

        def elsewhere():
            def try_letter():
                def match():
                    p.add(marks[0], PRESENT)
                    p.clear(work[0])

                p.equal(marks[0], 0, lambda: p.same(guess[0], work[0], match))
                rotate(work)

            times(inner, LENGTH, try_letter)
            rotate(guess, marks)

        def show():
            p.output(guess[0])
            p.set(spare, ord("-"))
            p.equal(marks[0], PRESENT, lambda: p.set(spare, ord("+")))
            p.equal(marks[0], EXACT, lambda: p.set(spare, ord("=")))
            p.output(spare)
            p.clear(spare)
            p.clear(marks[0])
            rotate(guess, marks)

        times(count, LENGTH, exact)
        times(count, LENGTH, elsewhere)
        times(count, LENGTH, show)
        p.text("\n")

    def turn():
        p.clear(hits)
        p.read(guess[0])
        p.set(inner, 1)
        p.equal(guess[0], 0, lambda: (p.clear(playing), p.clear(inner)))

        def guessed():
            for cell in guess[1:]:
                p.read(cell)
            compare()
            p.add(tries, -1)

            def last():
                p.clear(playing)

                def reveal():
                    p.text("Ai pierdut. Era ")
                    for cell in target:
                        p.output(cell)
                    p.text("\n")

                p.set(spare, 1)
                p.equal(hits, LENGTH, lambda: p.clear(spare))
                p.when(spare, reveal)

            p.equal(tries, 0, last)
            p.equal(hits, LENGTH, lambda: (p.clear(playing), p.text("Ai ghicit!\n")))

        p.when(inner, guessed)

    p.add(playing)
    p.add(tries, TRIES)
    p.text("\fZiua: doua litere a..p\n")
    choose_word()
    p.text("\f")
    p.loop(playing, turn)
    return p.source()


BUILDERS = {"arcade-word": word_of_the_day}

if __name__ == "__main__":
    write_programs(BUILDERS, Path(__file__).resolve().parents[1] / "static/programs")
