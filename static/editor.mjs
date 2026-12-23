/** Adds colouring, bracket matching and a touch keypad to a source textarea. */
import { colorize, matchingBracket, FAMILY } from "./highlight.mjs";
const PAINT_LIMIT = 9000;
const names = {
  ">": "Pointer la dreapta",
  "<": "Pointer la stânga",
  "+": "Crește celula",
  "-": "Scade celula",
  ".": "Afișează octetul",
  ",": "Citește un octet",
  "[": "Deschide bucla",
  "]": "Închide bucla",
};
export function enhanceEditor(area, { keypad = true } = {}) {
  const stack = document.createElement("div"),
    paint = document.createElement("pre");
  stack.className = "editor-stack";
  paint.className = "editor-paint";
  paint.setAttribute("aria-hidden", "true");
  area.before(stack);
  stack.append(paint, area);
  let frame = 0,
    current = -1;
  const native = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  );
  function draw() {
    frame = 0;
    const source = native.get.call(area),
      plain = source.length > PAINT_LIMIT;
    stack.classList.toggle("is-plain", plain);
    if (plain) {
      paint.replaceChildren();
      return;
    }
    let pairs = [];
    if (
      document.activeElement === area &&
      area.selectionStart === area.selectionEnd
    ) {
      const at = [area.selectionStart, area.selectionStart - 1].find(
        (index) => source[index] === "[" || source[index] === "]",
      );
      const other = at === undefined ? -1 : matchingBracket(source, at);
      if (other >= 0) pairs = [at, other];
    }
    paint.replaceChildren(colorize(source, current, pairs), "\n");
    paint.scrollTop = area.scrollTop;
  }
  const schedule = () => (frame ||= requestAnimationFrame(draw));
  // Page scripts assign .value directly; keep the painted copy in step.
  Object.defineProperty(area, "value", {
    configurable: true,
    get() {
      return native.get.call(this);
    },
    set(value) {
      native.set.call(this, value);
      current = -1;
      schedule();
    },
  });
  area.addEventListener("input", () => {
    current = -1;
    schedule();
  });
  for (const type of ["keyup", "pointerup", "focus", "blur"])
    area.addEventListener(type, schedule);
  area.addEventListener("scroll", () => (paint.scrollTop = area.scrollTop));
  function insert(text) {
    if (area.readOnly || area.disabled) return;
    const { selectionStart: start, selectionEnd: end } = area;
    if (text) {
      if (native.get.call(area).length + text.length > area.maxLength) return;
      area.setRangeText(text, start, end, "end");
    } else
      area.setRangeText(
        "",
        start === end ? Math.max(0, start - 1) : start,
        end,
        "end",
      );
    area.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (keypad) {
    const pad = document.createElement("div");
    pad.className = "keypad";
    pad.setAttribute("role", "group");
    pad.setAttribute("aria-label", "Tastatură Brainfuck");
    for (const [op, family] of Object.entries(FAMILY)) {
      const key = document.createElement("button");
      key.type = "button";
      key.className = `key key-${family}`;
      key.textContent = op;
      key.setAttribute("aria-label", `${op} ${names[op]}`);
      key.addEventListener("click", () => insert(op));
      pad.append(key);
    }
    const erase = document.createElement("button");
    erase.type = "button";
    erase.className = "key key-erase";
    erase.textContent = "⌫";
    erase.setAttribute("aria-label", "Șterge înapoi");
    erase.addEventListener("click", () => insert(""));
    pad.append(erase);
    // Keep the caret in place and the system keyboard closed.
    pad.addEventListener("pointerdown", (event) => event.preventDefault());
    stack.after(pad);
  }
  draw();
  return {
    mark(index) {
      current = index;
      schedule();
    },
  };
}
