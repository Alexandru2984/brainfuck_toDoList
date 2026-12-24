/** Local progress as data: totals, achievements and a strict import format. */
import { games } from "./arcade-data.mjs";
import { challenges } from "./catalog.mjs";
import { lessons } from "./curriculum.mjs";
import { utcDay } from "./daily.mjs";
export const KEYS = {
  lessons: "bf-academy-v1",
  challenges: "bf-lab-solved-v1",
  daily: "bf-daily-records-v1",
  arcade: "bf-arcade-v1",
};
const whole = (value, max) =>
  Number.isInteger(value) && value >= 0 && value <= max;
const object = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};
const known = (value, items) => {
  const ids = Array.isArray(value) ? value : [];
  return items.map((item) => item.id).filter((id) => ids.includes(id));
};
/** Keep only fields this version understands; everything else is dropped. */
export function clean(raw) {
  const data = object(raw),
    daily = {},
    arcade = {};
  for (const [date, record] of Object.entries(object(data.daily))
    .sort()
    .slice(-365)) {
    try {
      utcDay(date);
    } catch {
      continue;
    }
    const { length, steps, cells } = object(record);
    if ([length, steps, cells].every((value) => whole(value, 4000000)))
      daily[date] = { length, steps, cells };
  }
  for (const { id } of games) {
    const { played, won, best } = object(object(data.arcade)[id]);
    if (
      [played, won, best].every((value) => whole(value, 1e6)) &&
      won <= played
    )
      arcade[id] = { played, won, best };
  }
  return {
    lessons: known(data.lessons, lessons),
    challenges: known(data.challenges, challenges),
    daily,
    arcade,
  };
}
/** Consecutive UTC days, still alive if today is not solved yet. */
export function streaks(dates, today) {
  const days = [...new Set(dates.map(utcDay))].sort((a, b) => a - b),
    now = utcDay(today);
  let longest = 0,
    run = 0,
    previous = null;
  for (const day of days) {
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const current = previous === now || previous === now - 1 ? run : 0;
  return { current, longest };
}
export function summary(data, today) {
  const dates = Object.keys(data.daily),
    { current, longest } = streaks(dates, today),
    wins = Object.values(data.arcade).reduce((sum, game) => sum + game.won, 0),
    arcade = (id) => data.arcade[id] ?? { won: 0, best: 0 },
    snake = arcade("snake").best;
  const steps = [
    ["Primul octet", "Rezolvă prima lecție.", data.lessons.length, 1],
    ["La jumătate", "Rezolvă șase lecții.", data.lessons.length, 6],
    [
      "Absolvent",
      "Rezolvă toate lecțiile.",
      data.lessons.length,
      lessons.length,
    ],
    [
      "Încălzire",
      "Rezolvă trei provocări din laborator.",
      data.challenges.length,
      3,
    ],
    [
      "Gândești în bucle",
      "Rezolvă zece provocări.",
      data.challenges.length,
      10,
    ],
    [
      "Fără frică",
      "Rezolvă toate provocările.",
      data.challenges.length,
      challenges.length,
    ],
    ["Obicei", "Rezolvă provocarea zilei trei zile la rând.", longest, 3],
    ["O săptămână întreagă", "Șapte zile la rând.", longest, 7],
    ["Mai deștept ca bucla", "Câștigă un joc.", wins, 1],
    [
      "Cunoscător",
      "Câștigă în patru jocuri diferite.",
      Object.values(data.arcade).filter((game) => game.won).length,
      4,
    ],
    ["Puterea lui doi", "Ajungi la 2048.", arcade("2048").won, 1],
    ["Genist", "Curăță un câmp minat.", arcade("mines").won, 1],
    ["Patru la patru", "Câștigă la Patru în linie.", arcade("four").won, 1],
    ["Cuvânt potrivit", "Ghicește cuvântul zilei.", arcade("word").won, 1],
    [
      "Vorbă multă",
      "Ghicește cuvântul zilei cinci zile la rând.",
      arcade("word").best,
      5,
    ],
    ["Zidar", "Fă 1.000 de puncte la Blocuri.", arcade("blocks").best, 1000],
    ["Șarpe hrănit", "Fă 10 puncte la Snake.", snake, 10],
    ["Șarpe lung", "Fă 30 de puncte la Snake.", snake, 30],
  ];
  return {
    current,
    longest,
    solvedDays: dates.length,
    wins,
    achievements: steps.map(([name, how, value, goal]) => ({
      name,
      how,
      value: Math.min(value, goal),
      goal,
      done: value >= goal,
    })),
  };
}
export const exportText = (data) =>
  JSON.stringify(
    { format: "brainfuck-lab-progress", version: 1, ...data },
    null,
    2,
  );
export function importText(text) {
  if (text.length > 200000) throw new Error("Fișierul este prea mare.");
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Fișierul nu este JSON valid.");
  }
  if (raw?.format !== "brainfuck-lab-progress" || raw.version !== 1)
    throw new Error("Fișierul nu este un export de progres Brainfuck Lab.");
  return clean(raw);
}
/** Imports only ever add: the better value of both sides wins. */
export function merge(a, b) {
  const daily = { ...a.daily };
  for (const [date, record] of Object.entries(b.daily))
    daily[date] = daily[date]
      ? Object.fromEntries(
          Object.entries(record).map(([key, value]) => [
            key,
            Math.min(value, daily[date][key]),
          ]),
        )
      : record;
  const arcade = { ...a.arcade };
  for (const [id, record] of Object.entries(b.arcade))
    arcade[id] = arcade[id]
      ? Object.fromEntries(
          Object.entries(record).map(([key, value]) => [
            key,
            Math.max(value, arcade[id][key]),
          ]),
        )
      : record;
  return clean({
    lessons: [...a.lessons, ...b.lessons],
    challenges: [...a.challenges, ...b.challenges],
    daily,
    arcade,
  });
}
