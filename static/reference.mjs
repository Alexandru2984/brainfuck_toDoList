import { colorize } from "./highlight.mjs";
for (const recipe of document.querySelectorAll(".recipe"))
  recipe.replaceChildren(colorize(recipe.textContent, -1));
