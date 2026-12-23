/** Shared Brainfuck colouring. Builds text nodes only, never markup from source. */
export const FAMILY = {
  ">": "move",
  "<": "move",
  "+": "math",
  "-": "math",
  ".": "io",
  ",": "io",
  "[": "loop",
  "]": "loop",
};
export function colorize(source, mark = -1, pairs = []) {
  const fragment = document.createDocumentFragment();
  const special = new Set(pairs);
  let run = "",
    family = null;
  const flush = () => {
    if (!run) return;
    if (family) {
      const span = document.createElement("span");
      span.className = "op-" + family;
      span.textContent = run;
      fragment.append(span);
    } else fragment.append(run);
    run = "";
  };
  for (let i = 0; i < source.length; i++) {
    const next = FAMILY[source[i]] || null;
    if (i === mark || special.has(i)) {
      flush();
      const element = document.createElement("mark");
      element.className = i === mark ? "op-now" : "op-pair";
      element.textContent = source[i];
      fragment.append(element);
      family = null;
      continue;
    }
    if (next !== family) flush();
    family = next;
    run += source[i];
  }
  flush();
  return fragment;
}
/** Index of the bracket matching the one at `index`, or -1. */
export function matchingBracket(source, index) {
  const step = source[index] === "[" ? 1 : source[index] === "]" ? -1 : 0;
  if (!step) return -1;
  for (let i = index, depth = 0; i >= 0 && i < source.length; i += step) {
    if (source[i] === "[") depth++;
    if (source[i] === "]") depth--;
    if (!depth) return i;
  }
  return -1;
}
