/** Pure music helpers. A Brainfuck program emits (MIDI note, sixteenths) pairs. */
export const tunes = [
  {
    id: "ode",
    name: "Oda bucuriei",
    file: "music-ode.bf",
    bpm: 116,
    description:
      "Beethoven, 1824. O celulă ține nota, alta durata. Notele vecine sunt apropiate, așa că programul abia trebuie să numere.",
  },
  {
    id: "minuet",
    name: "Menuet în sol major",
    file: "music-minuet.bf",
    bpm: 132,
    description:
      "Christian Petzold, în jur de 1725. Același truc cu două celule, dar cu salturi mai mari și cu fa diez.",
  },
  {
    id: "canon",
    name: "Canonul lui Pachelbel",
    file: "music-canon.bf",
    bpm: 92,
    description:
      "Opt acorduri, fiecare desfăcut în șase note. Durata nu se schimbă niciodată, deci celula ei rămâne neatinsă.",
  },
  {
    id: "scale",
    name: "Gamă în tonuri",
    file: "music-scale.bf",
    bpm: 120,
    description:
      "Două bucle: una urcă din doi în doi, cealaltă coboară. Schimbă un + și ascultă ce se întâmplă.",
  },
  {
    id: "drift",
    name: "Compozitorul automat",
    file: "music-drift.bf",
    bpm: 108,
    description:
      "Aici nu e scrisă nicio melodie. Programul amestecă un octet la fiecare pas și îl așază pe o gamă pentatonică.",
  },
];
const names = [
  "Do",
  "Do♯",
  "Re",
  "Re♯",
  "Mi",
  "Fa",
  "Fa♯",
  "Sol",
  "Sol♯",
  "La",
  "La♯",
  "Si",
];
export const noteName = (midi) =>
  midi ? names[midi % 12] + (Math.floor(midi / 12) - 1) : "Pauză";
export const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);
export function parseNotes(bytes) {
  if (!bytes.length) throw new Error("Programul nu a emis nicio notă.");
  if (bytes.length % 2)
    throw new Error(
      "Lipsește durata ultimei note. Fiecare notă are doi octeți.",
    );
  if (bytes.length > 1024) throw new Error("Sunt permise cel mult 512 note.");
  const notes = [];
  let at = 0;
  for (let i = 0; i < bytes.length; i += 2) {
    const midi = bytes[i],
      length = bytes[i + 1];
    if (midi && (midi < 21 || midi > 108))
      throw new Error(
        `Nota ${i / 2 + 1} are valoarea ${midi}. Folosește 0 pentru pauză sau 21–108.`,
      );
    if (length < 1 || length > 64)
      throw new Error(
        `Durata notei ${i / 2 + 1} este ${length}. Folosește 1–64 șaisprezecimi.`,
      );
    notes.push({ midi, length, at });
    at += length;
  }
  return { notes, total: at };
}
/** Seconds per sixteenth; four sixteenths make one beat. */
export const sixteenth = (bpm) => 15 / bpm;
export function wav(samples, rate) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const ascii = (at, text) =>
    [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((value, i) =>
    view.setInt16(
      44 + i * 2,
      Math.round(Math.max(-1, Math.min(1, value)) * 32767),
      true,
    ),
  );
  return new Uint8Array(view.buffer);
}
export function midiFile(notes, bpm) {
  const variable = (value) => {
    const bytes = [value & 127];
    while ((value >>= 7)) bytes.unshift((value & 127) | 128);
    return bytes;
  };
  const tempo = Math.round(60000000 / bpm);
  const track = [0, 255, 81, 3, tempo >> 16, (tempo >> 8) & 255, tempo & 255];
  let rest = 0;
  for (const { midi, length } of notes) {
    // 24 ticks per sixteenth at 96 ticks per beat.
    if (midi) {
      track.push(...variable(rest), 144, midi, 88);
      track.push(...variable(length * 24), 128, midi, 0);
      rest = 0;
    } else rest += length * 24;
  }
  track.push(...variable(rest), 255, 47, 0);
  const size = track.length;
  return Uint8Array.from([
    ...[77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 77, 84, 114, 107],
    ...[size >> 24, (size >> 16) & 255, (size >> 8) & 255, size & 255],
    ...track,
  ]);
}
