import {
  frequency,
  midiFile,
  noteName,
  parseNotes,
  sixteenth,
  tunes,
  wav,
} from "./music.mjs";
import {
  $,
  codeUrl,
  download,
  message,
  node,
  runJob,
  sharedCode,
  source,
} from "./studio-common.mjs";
let score = null,
  context = null,
  playing = null,
  controller,
  revision = 0;
const bpm = () =>
  Math.max(40, Math.min(240, Number($("music-bpm").value) || 120));

function voice(audio, output, { midi, length, at }, start, unit, wave) {
  if (!midi) return;
  const from = start + at * unit,
    until = from + length * unit;
  const oscillator = audio.createOscillator(),
    gain = audio.createGain();
  oscillator.type = wave;
  oscillator.frequency.value = frequency(midi);
  const peak = wave === "square" ? 0.09 : 0.24;
  gain.gain.setValueAtTime(0, from);
  gain.gain.linearRampToValueAtTime(peak, from + 0.012);
  gain.gain.exponentialRampToValueAtTime(peak * 0.35, until);
  gain.gain.linearRampToValueAtTime(0, until + 0.05);
  oscillator.connect(gain).connect(output);
  oscillator.start(from);
  oscillator.stop(until + 0.06);
}
function draw() {
  const roll = $("music-roll");
  if (!score) {
    roll.replaceChildren(
      node("p", "Apasă Ascultă ca să vezi notele.", "studio-note"),
    );
    return;
  }
  const pitches = score.notes.map((n) => n.midi).filter(Boolean),
    low = Math.min(...pitches, 127),
    high = Math.max(...pitches, 0);
  const track = node("div", undefined, "roll-track");
  track.style.setProperty("--length", score.total);
  track.style.setProperty("--span", Math.max(1, high - low + 1));
  track.append(
    ...score.notes.map((note, i) => {
      const bar = node("i");
      bar.dataset.note = i;
      bar.title = `${noteName(note.midi)}, ${note.length}/16`;
      bar.hidden = !note.midi;
      bar.style.setProperty("--at", note.at);
      bar.style.setProperty("--for", note.length);
      bar.style.setProperty("--pitch", high - note.midi);
      return bar;
    }),
  );
  roll.replaceChildren(track);
}
function stop() {
  controller?.abort();
  if (!playing) return;
  cancelAnimationFrame(playing.frame);
  playing.master.gain.setTargetAtTime(0, context.currentTime, 0.015);
  const ending = playing.master;
  setTimeout(() => ending.disconnect(), 120);
  playing = null;
  $("music-play").textContent = "Ascultă";
  for (const bar of $("music-roll").querySelectorAll(".is-playing"))
    bar.classList.remove("is-playing");
}
function follow() {
  if (!playing) return;
  const at = (context.currentTime - playing.start) / playing.unit;
  const index = score.notes.findIndex(
    (note) => at >= note.at && at < note.at + note.length,
  );
  if (index !== playing.index) {
    const roll = $("music-roll");
    roll.querySelector(".is-playing")?.classList.remove("is-playing");
    const bar = roll.querySelector(`[data-note="${index}"]`);
    if (bar) {
      bar.classList.add("is-playing");
      const left = bar.offsetLeft - roll.clientWidth / 2;
      if (roll.scrollWidth > roll.clientWidth) roll.scrollLeft = left;
      $("music-now").textContent = noteName(score.notes[index].midi);
    }
    playing.index = index;
  }
  if (at >= score.total) {
    stop();
    $("music-now").textContent = "";
    return;
  }
  playing.frame = requestAnimationFrame(follow);
}
/** Always recompute from the source on screen, so edits are what you hear. */
async function compose() {
  controller?.abort();
  controller = new AbortController();
  const version = revision;
  message("music-status", "Programul Brainfuck compune…");
  const data = await runJob(
    { type: "run", code: $("music-code").value, turbo: true },
    { signal: controller.signal },
  );
  if (version !== revision) return false;
  score = parseNotes(data.output);
  draw();
  message(
    "music-status",
    `${score.notes.length} note din ${data.steps.toLocaleString("ro-RO")} pași Brainfuck, ${(score.total * sixteenth(bpm())).toFixed(1).replace(".", ",")} secunde.`,
  );
  return true;
}
const guarded = (action) => async () => {
  try {
    await action();
  } catch (error) {
    message("music-status", error.message, true);
  }
};
$("music-play").addEventListener(
  "click",
  guarded(async () => {
    if (playing) {
      stop();
      return;
    }
    // Created inside the click, as browsers require for audible playback.
    context ??= new AudioContext();
    const ready = context.resume();
    if (!(await compose())) return;
    await ready;
    const master = context.createGain();
    master.connect(context.destination);
    const unit = sixteenth(bpm()),
      start = context.currentTime + 0.08;
    for (const note of score.notes)
      voice(context, master, note, start, unit, $("music-wave").value);
    playing = { master, unit, start, index: -1, frame: 0 };
    $("music-play").textContent = "Oprește";
    follow();
  }),
);
$("music-wav").addEventListener(
  "click",
  guarded(async () => {
    if (!(await compose())) return;
    const unit = sixteenth(bpm()),
      seconds = score.total * unit + 0.2;
    if (seconds > 180)
      throw new Error(
        "Piesa depășește 3 minute. Crește tempoul sau scurteaz-o.",
      );
    const rate = 44100,
      offline = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
    for (const note of score.notes)
      voice(
        offline,
        offline.destination,
        note,
        0.02,
        unit,
        $("music-wave").value,
      );
    const buffer = await offline.startRendering();
    download("brainfuck.wav", wav(buffer.getChannelData(0), rate), "audio/wav");
    message("music-status", "Fișierul WAV este gata.");
  }),
);
$("music-midi").addEventListener(
  "click",
  guarded(async () => {
    if (!(await compose())) return;
    download("brainfuck.mid", midiFile(score.notes, bpm()), "audio/midi");
    message("music-status", "Fișierul MIDI este gata.");
  }),
);
$("music-share").addEventListener(
  "click",
  guarded(async () => {
    const url = codeUrl($("music-code").value, "/music?bpm=" + bpm());
    try {
      await navigator.clipboard.writeText(url);
      message("music-status", "Link copiat.");
    } catch {
      history.replaceState(null, "", url);
      message("music-status", "Linkul este acum în bara de adrese.");
    }
  }),
);
function changed() {
  revision++;
  stop();
  score = null;
  $("music-now").textContent = "";
  draw();
}
$("music-code").addEventListener("input", () => {
  changed();
  message("music-status", "Program modificat. Apasă Ascultă.");
});
$("music-bpm").addEventListener("change", () => {
  stop();
  $("music-bpm").value = bpm();
});
$("music-wave").addEventListener("change", stop);
async function select(tune, shared = null) {
  changed();
  const version = revision;
  $("music-description").textContent = tune.description;
  $("music-bpm").value = tune.bpm;
  try {
    const code = shared ?? (await source(tune.file));
    if (version !== revision) return;
    $("music-code").value = code.trim();
    message("music-status", "");
    // Computing is silent, so the notes can be shown before the first click.
    await compose();
  } catch (error) {
    if (version === revision) message("music-status", error.message, true);
  }
}
for (const tune of tunes) {
  const option = node("option", tune.name);
  option.value = tune.id;
  $("music-tune").append(option);
}
$("music-tune").addEventListener("change", () =>
  select(tunes.find((tune) => tune.id === $("music-tune").value)),
);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
window.addEventListener("pagehide", stop);
let shared = null;
try {
  shared = sharedCode();
} catch (error) {
  message("music-status", error.message, true);
}
if (shared === null) select(tunes[0]);
else {
  // A shared program is only shown; it runs after an explicit click.
  $("music-code").value = shared;
  $("music-description").textContent = "Program primit printr-un link.";
  $("music-bpm").value =
    Number(new URLSearchParams(location.search).get("bpm")) || 120;
  $("music-bpm").value = bpm();
  draw();
  message("music-status", "Program partajat încărcat. Apasă Ascultă.");
}
