import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  frequency,
  midiFile,
  noteName,
  parseNotes,
  tunes,
  wav,
} from "../static/music.mjs";
import { TurboVM } from "../static/bf-turbo.mjs";
const compose = (tune) =>
  parseNotes(
    new TurboVM(
      readFileSync(
        new URL("../static/programs/" + tune.file, import.meta.url),
        "utf8",
      ),
    ).run(),
  );
test("every tune is a playable sequence computed by Brainfuck", () => {
  for (const tune of tunes) {
    const { notes, total } = compose(tune);
    assert.ok(notes.length >= 13 && total >= 32, tune.id);
    assert.equal(
      total,
      notes.reduce((sum, note) => sum + note.length, 0),
    );
  }
  const ode = compose(tunes[0]).notes.slice(0, 8);
  assert.deepEqual(
    ode.map((note) => noteName(note.midi)),
    ["Mi4", "Mi4", "Fa4", "Sol4", "Sol4", "Fa4", "Mi4", "Re4"],
  );
  // Both melodies are written in whole bars: 4/4 and 3/4.
  assert.equal(compose(tunes[0]).total % 16, 0);
  assert.equal(compose(tunes[1]).total % 12, 0);
});
test("invalid note streams are explained", () => {
  for (const [bytes, reason] of [
    [[], /nicio notă/],
    [[60], /durata/],
    [[5, 4], /valoarea 5/],
    [[60, 0], /Durata/],
    [[60, 65], /Durata/],
    [new Array(1026).fill(60), /512/],
  ])
    assert.throws(() => parseNotes(bytes), reason);
  assert.equal(parseNotes([0, 4, 60, 4]).total, 8);
  assert.equal(frequency(69), 440);
});
test("WAV and MIDI exports have valid headers and lengths", () => {
  const sound = wav(Float32Array.from([0, 1, -1, 2]), 44100),
    view = new DataView(sound.buffer);
  assert.equal(new TextDecoder().decode(sound.slice(0, 4)), "RIFF");
  assert.equal(view.getUint32(4, true), sound.length - 8);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual(
    [44, 46, 48, 50].map((at) => view.getInt16(at, true)),
    [0, 32767, -32767, 32767],
  );
  const file = midiFile(parseNotes([60, 4, 0, 64, 62, 4]).notes, 120);
  const track = file.slice(22);
  assert.equal(new DataView(file.buffer).getUint32(18), track.length);
  assert.deepEqual(
    [...track],
    [
      ...[0, 255, 81, 3, 7, 161, 32],
      ...[0, 144, 60, 88, 96, 128, 60, 0],
      ...[140, 0, 144, 62, 88, 96, 128, 62, 0],
      ...[0, 255, 47, 0],
    ],
  );
});
