/** The site's own fonts, embedded so that a page without a server can use them. */
import { readFileSync } from "node:fs";
export const root = new URL("../static/", import.meta.url);
const face = (name, file, range = "") =>
  `@font-face{font-family:${name};font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(new URL("fonts/" + file, root)).toString("base64")});${range}}`;
const font = (name, file) =>
  face(name, file + "-latin.woff2") +
  face(
    name,
    file + "-ro.woff2",
    "unicode-range:U+0102-0103,U+0218-021B,U+015E-0163",
  );
export const base = `<style>
${font("Unbounded", "unbounded")}
${font("Mono", "jetbrains-mono")}
${font("Onest", "onest")}
*{box-sizing:border-box;margin:0}body{background:#ffb3c1;color:#2a0a15}`;
