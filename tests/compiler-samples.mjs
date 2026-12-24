/** Programs that every compiler target must reproduce byte for byte. */
import { readFileSync } from "node:fs";
import { TurboVM } from "../static/bf-turbo.mjs";
export const program = (name) =>
  readFileSync(
    new URL(`../static/programs/${name}.bf`, import.meta.url),
    "utf8",
  );
const LIMITS = { input: 200000, output: 4000000 };
export const run = (code, input = "") =>
  Buffer.from(new TurboVM(code, input, LIMITS).run());
export const samples = [
  ["hello", ""],
  ["fizzbuzz", ""],
  ["primes", "60"],
  ["sort-text", "brainfuck"],
  ["calculator", "7*8"],
  ["quine", ""],
  ["rot13", "Salut, lume!"],
  ["self-interpreter", ",.!A"],
];
// Wrapping cells, a circular tape and zero at the end of input.
export const edges = ["-.", "<+++.>.", "+,.,.", "[]+.", "+[-[]]+."];
