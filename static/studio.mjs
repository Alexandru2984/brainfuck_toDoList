/** Upgrades every Brainfuck source field on the studio pages. */
import { enhanceEditor } from "./editor.mjs";
for (const area of document.querySelectorAll(
  "textarea.studio-code:not([data-plain])",
))
  enhanceEditor(area);
