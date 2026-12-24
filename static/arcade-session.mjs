import { TurboVM } from "./bf-turbo.mjs";
/**
 * One long-lived game. Steps are unbounded over the whole session, but every
 * move has its own compute budget, so a modified program cannot run away.
 */
export class ArcadeSession {
  constructor(code, { clock = () => performance.now(), moveMs = 5000 } = {}) {
    this.vm = new TurboVM(code, "", {
      code: 20000,
      interactive: true,
      steps: Number.MAX_SAFE_INTEGER,
      output: 65536,
    });
    this.clock = clock;
    this.moveMs = moveMs;
  }
  advance() {
    const started = this.clock(),
      before = this.vm.steps;
    while (this.vm.slice(400000))
      if (this.clock() - started > this.moveMs)
        throw new Error("Mutarea a durat prea mult. Pornește jocul din nou.");
    return {
      text: new TextDecoder().decode(this.vm.takeOutput()),
      steps: this.vm.steps - before,
      total: this.vm.steps,
      ms: this.clock() - started,
      done: this.vm.done,
    };
  }
  /** One key, a column and a row, or a whole five-letter word. */
  send(key) {
    if (!/^[\x01-\x7f]{1,5}$/.test(key)) throw new Error("Tastă invalidă.");
    this.vm.feedInput(key);
    return this.advance();
  }
}
