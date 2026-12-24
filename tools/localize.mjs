/** Finds and replaces the visible text of browser modules and templates. */
import { parsers } from "prettier/plugins/acorn.mjs";

const words = /\p{L}{2,}/u;
const romanian = /[ăâîșțĂÂÎȘȚ„”]/;
/** Text a person reads, as opposed to selectors, file names and identifiers. */
export function isProse(text) {
  if (romanian.test(text)) return true;
  if (!words.test(text) || /^[#.[\]/<>*:]/.test(text.trim())) return false;
  if (/[[\]{}=;]|=>|\.(bf|mjs|png|wav|mid|js)\b|^[a-z]+\/[a-z]/.test(text))
    return false;
  return /^\s*[A-Z]/.test(text) || /\p{L}{2,}[.,:!?]? \p{L}/u.test(text);
}
const placeholders = (text, parts) =>
  text.replace(/\{(\d)\}/g, (_, index) => parts[index]);

/**
 * translate(text) returns the replacement, or undefined to keep the original.
 * Template literals reach it with {0}, {1} in place of their expressions.
 */
export function localizeModule(source, translate) {
  const edits = [];
  /** The source between two offsets, with its outermost edits applied. */
  const text = (start, end) => {
    const inside = edits.filter((e) => e.start >= start && e.end <= end);
    const outermost = inside.filter(
      (e) =>
        !inside.some((o) => o !== e && o.start <= e.start && o.end >= e.end),
    );
    let out = "",
      at = start;
    for (const edit of outermost.sort((x, y) => x.start - y.start)) {
      out += source.slice(at, edit.start) + edit.text;
      at = edit.end;
    }
    return out + source.slice(at, end);
  };
  (function walk(node, parent, key) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, parent, key));
      return;
    }
    if (typeof node.type !== "string") return;
    const [start, end] = node.range ?? [node.start, node.end];
    if (node.type === "TemplateLiteral") {
      walk(node.expressions, node, "expressions");
      const id = node.quasis
        .map((q, i) => q.value.cooked + (q.tail ? "" : `{${i}}`))
        .join("");
      const next = translate(id, "template");
      const parts = node.expressions.map((e) => {
        const [a, b] = e.range ?? [e.start, e.end];
        return "${" + text(a, b) + "}";
      });
      const body = (next ?? id)
        .replaceAll("\\", "\\\\")
        .replaceAll("`", "\\`")
        .replaceAll("\n", "\\n");
      const inner = edits.some((e) => e.start >= start && e.end <= end);
      if (next !== undefined || inner)
        edits.push({ start, end, text: "`" + placeholders(body, parts) + "`" });
      return;
    }
    if (node.type === "Literal") {
      if (
        node.regex ||
        (typeof node.value === "string" && !(key === "key" && !parent.computed))
      ) {
        const next = translate(
          node.regex ? `/${node.regex.pattern}/` : node.value,
          node.regex ? "regex" : key === "source" ? "import" : "string",
        );
        if (next !== undefined)
          edits.push({
            start,
            end,
            text: node.regex ? next + node.regex.flags : JSON.stringify(next),
          });
      }
      return;
    }
    for (const [name, child] of Object.entries(node))
      if (name !== "range" && name !== "loc" && name !== "comments")
        walk(child, node, name);
  })(parsers.acorn.parse(source, {}));
  return text(0, source.length);
}

const attributes =
  /(\s(?:aria-label|placeholder|title|content|alt|value)=")([^"]*)(")/g;
export function localizeTemplate(source, translate) {
  // Jinja string literals: navigation labels, block defaults and messages.
  const jinja = (code) =>
    code.replace(/'([^'\n]*)'/g, (all, text) => {
      const next = translate(text, "jinja");
      return next === undefined ? all : `'${next.replaceAll("'", "’")}'`;
    });
  const run = (text) => {
    const parts = [];
    const id = text.replace(/\{\{.*?\}\}/gs, (code) => {
      parts.push(jinja(code));
      return `{${parts.length - 1}}`;
    });
    const [, before, body, after] = id.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const next = body && translate(body, "text");
    return placeholders(before + (next || body) + after, parts);
  };
  const tokens =
    /\{%.*?%\}|\{#.*?#\}|<!--.*?-->|<script[^>]*>[^<]*<\/script>|<(?:[^<>"]|"[^"]*")*>/gs;
  let out = "",
    at = 0;
  for (const match of source.matchAll(tokens)) {
    out += run(source.slice(at, match.index));
    const token = match[0];
    if (token.startsWith("{%")) out += jinja(token);
    else if (token.startsWith("<") && !token.startsWith("<!--"))
      out += token.replace(
        attributes,
        (_, open, value, close) => open + run(value) + close,
      );
    else out += token;
    at = match.index + token.length;
  }
  return out + run(source.slice(at));
}
