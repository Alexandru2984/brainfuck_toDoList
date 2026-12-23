/**
 * Optimizing Brainfuck machine with the reference semantics of bf-vm.mjs:
 * circular tape, wrapping bytes, EOF = 0 and an exact count of source steps.
 * It trades history, breakpoints and profiling for speed.
 */
export const TURBO_LIMITS = Object.freeze({
  code: 200000,
  input: 4096,
  steps: 20000000000,
  output: 1048576,
  cells: 30000,
});
const ADD = 0, // a: amount
  MOVE = 1, // a: distance
  OUT = 2,
  IN = 3,
  OPEN = 4, // a: jump target
  CLOSE = 5, // a: jump target
  CLEAR = 6, // a: 1 for [-], 255 for [+]
  SCAN = 7, // a: stride
  MULTIPLY = 8; // a: index into plans

/** Compile to flat arrays. Each operation remembers its cost in source steps. */
export function compile(source) {
  const code = [],
    positions = [];
  for (let i = 0; i < source.length; i++)
    if ("><+-.,[]".includes(source[i])) {
      code.push(source[i]);
      positions.push(i);
    }
  const pairs = new Int32Array(code.length),
    stack = [];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "[") stack.push(i);
    else if (code[i] === "]") {
      if (!stack.length)
        throw new Error(
          `Paranteză ] fără pereche la caracterul ${positions[i] + 1}.`,
        );
      const start = stack.pop();
      pairs[start] = i;
      pairs[i] = start;
    }
  }
  if (stack.length)
    throw new Error(
      `Paranteză [ fără pereche la caracterul ${positions[stack.pop()] + 1}.`,
    );
  const op = [],
    arg = [],
    cost = [],
    origin = [],
    plans = [],
    opened = [];
  const emit = (kind, value, steps, at) => {
    op.push(kind);
    arg.push(value);
    cost.push(steps);
    origin.push(at);
  };
  for (let i = 0; i < code.length;) {
    const c = code[i];
    if (c === "+" || c === "-" || c === ">" || c === "<") {
      const [up, down] = c === "+" || c === "-" ? "+-" : "><";
      let total = 0,
        end = i;
      while (code[end] === up || code[end] === down)
        total += code[end++] === up ? 1 : -1;
      emit(up === "+" ? ADD : MOVE, total, end - i, i);
      i = end;
    } else if (c === ".") emit(OUT, 0, 1, i++);
    else if (c === ",") emit(IN, 0, 1, i++);
    else if (c === "[") {
      const simple = simplify(code, i, pairs[i]);
      if (simple) {
        if (simple.kind === MULTIPLY) {
          plans.push(simple.plan);
          emit(MULTIPLY, plans.length - 1, simple.steps, i);
        } else emit(simple.kind, simple.value, simple.steps, i);
        i = pairs[i] + 1;
      } else {
        opened.push(op.length);
        emit(OPEN, 0, 1, i++);
      }
    } else {
      const start = opened.pop();
      arg[start] = op.length;
      emit(CLOSE, start, 1, i++);
    }
  }
  return {
    op: Uint8Array.from(op),
    arg: Int32Array.from(arg),
    cost: Int32Array.from(cost),
    origin: Int32Array.from(origin),
    plans,
    positions,
    instructions: code.length,
  };
}
/** Recognize innermost loops whose effect depends only on the counter cell. */
function simplify(code, start, end) {
  const deltas = new Map();
  let offset = 0;
  for (let i = start + 1; i < end; i++) {
    if (code[i] === ">") offset++;
    else if (code[i] === "<") offset--;
    else if (code[i] === "+" || code[i] === "-")
      deltas.set(
        offset,
        (deltas.get(offset) || 0) + (code[i] === "+" ? 1 : -1),
      );
    else return null;
  }
  const steps = end - start; // body plus the closing bracket
  if (!deltas.size && offset) return { kind: SCAN, value: offset, steps };
  if (offset) return null;
  const counter = (deltas.get(0) || 0) & 255;
  if (counter !== 1 && counter !== 255) return null;
  deltas.delete(0);
  const targets = [...deltas].filter(([, amount]) => amount & 255);
  // Distances that could alias on the circular tape stay as ordinary loops.
  if (targets.some(([distance]) => Math.abs(distance) > 1000)) return null;
  if (!targets.length)
    return { kind: CLEAR, value: counter === 255 ? 1 : 255, steps };
  return {
    kind: MULTIPLY,
    steps,
    plan: {
      down: counter === 255,
      offsets: Int32Array.from(targets, ([distance]) => distance),
      factors: Int32Array.from(targets, ([, amount]) => amount),
    },
  };
}
export class TurboVM {
  constructor(source, input = "", limits = {}) {
    this.limits = { ...TURBO_LIMITS, ...limits };
    if (typeof source !== "string" || source.length > this.limits.code)
      throw new Error("Codul este prea mare.");
    this.interactive = limits.interactive === true;
    this.inputEnded = !this.interactive;
    this.input = new TextEncoder().encode(input);
    if (this.input.length > this.limits.input)
      throw new Error("Inputul este prea mare.");
    this.program = compile(source);
    this.tape = new Uint8Array(this.limits.cells);
    this.ptr = 0;
    this.pc = 0;
    this.steps = 0;
    this.inputPtr = 0;
    this.output = [];
    this.waiting = false;
  }
  get done() {
    return this.pc >= this.program.op.length;
  }
  feedInput(text = "", end = false) {
    if (!this.interactive || this.inputEnded)
      throw new Error("Fluxul de input este închis.");
    const bytes = new TextEncoder().encode(text);
    // Consumed bytes are dropped, so long sessions stay within a fixed buffer.
    const rest = this.input.subarray(
      Math.min(this.inputPtr, this.input.length),
    );
    if (rest.length + bytes.length > this.limits.input)
      throw new Error("Inputul este prea mare.");
    const next = new Uint8Array(rest.length + bytes.length);
    next.set(rest);
    next.set(bytes, rest.length);
    this.input = next;
    this.inputPtr = 0;
    this.inputEnded = end;
    this.waiting = false;
  }
  takeOutput() {
    const bytes = Uint8Array.from(this.output);
    this.output = [];
    return bytes;
  }
  /** Run at most `budget` compiled operations; false when finished or waiting. */
  slice(budget = 2000000) {
    const { op, arg, cost, plans } = this.program,
      { tape, input, output } = this,
      size = tape.length,
      last = op.length,
      stepLimit = this.limits.steps;
    let { pc, ptr, steps } = this;
    try {
      for (; budget > 0 && pc < last; budget--, pc++) {
        const value = arg[pc];
        switch (op[pc]) {
          case ADD:
            tape[ptr] += value;
            steps += cost[pc];
            break;
          case MOVE:
            ptr = (((ptr + value) % size) + size) % size;
            steps += cost[pc];
            break;
          case OPEN:
            steps++;
            if (tape[ptr] === 0) pc = value;
            break;
          case CLOSE:
            steps++;
            if (tape[ptr] !== 0) pc = value;
            break;
          case CLEAR:
            steps += 1 + ((tape[ptr] * value) & 255) * cost[pc];
            tape[ptr] = 0;
            break;
          case MULTIPLY: {
            const plan = plans[value],
              count = plan.down ? tape[ptr] : (256 - tape[ptr]) & 255;
            steps += 1 + count * cost[pc];
            if (count) {
              for (let i = 0; i < plan.offsets.length; i++) {
                const at = (((ptr + plan.offsets[i]) % size) + size) % size;
                tape[at] += count * plan.factors[i];
              }
              tape[ptr] = 0;
            }
            break;
          }
          case SCAN: {
            steps++;
            let visited = 0;
            while (tape[ptr] !== 0) {
              ptr = (((ptr + value) % size) + size) % size;
              steps += cost[pc];
              if (++visited > size)
                throw new Error("Căutarea pe bandă nu se poate opri.");
            }
            break;
          }
          case OUT:
            if (output.length >= this.limits.output)
              throw new Error("Limita de output a fost atinsă.");
            output.push(tape[ptr]);
            steps++;
            break;
          case IN:
            if (this.inputPtr < input.length)
              tape[ptr] = input[this.inputPtr++];
            else if (this.inputEnded) tape[ptr] = 0;
            else {
              this.waiting = true;
              return false;
            }
            steps++;
            break;
        }
        if (steps > stepLimit)
          throw new Error(
            `Limita de ${stepLimit.toLocaleString("ro-RO")} de pași a fost atinsă. Verifică buclele.`,
          );
      }
    } finally {
      this.pc = pc;
      this.ptr = ptr;
      this.steps = steps;
    }
    return pc < last;
  }
  run() {
    while (this.slice()) {
      /* bounded by the step and output limits */
    }
    return Uint8Array.from(this.output);
  }
  /** Same shape as the reference snapshot, without history or profiling. */
  snapshot() {
    const start = Math.max(0, Math.min(this.ptr - 7, this.tape.length - 16)),
      at = this.program.origin[this.pc] ?? this.program.instructions;
    return {
      pc: at,
      sourceIndex: this.program.positions[at] ?? -1,
      instructions: this.program.instructions,
      ptr: this.ptr,
      steps: this.steps,
      inputPtr: Math.min(this.inputPtr, this.input.length),
      inputBytes: this.input.length,
      inputEnded: this.inputEnded,
      waiting: this.waiting,
      output: this.output,
      done: this.done,
      cells: Array.from(this.tape.subarray(start, start + 16)),
      start,
      historyFloor: this.steps,
      historyCount: 0,
      furthestStep: 0,
      change: null,
    };
  }
}
