// Translation check, no server needed: node scripts/check-i18n.mjs
// 1. Every French text written directly in a t("…") or tn(n, "…", "…") call of public/app.js
//    has an entry in both EN and TR (public/i18n.js).
// 2. EN and TR have the same keys, and each translation keeps the placeholders, the HTML tags
//    and the edge spaces of its French key, and is not empty.
// Not seen: text that reaches t() through a variable (RSVP_LABELS, CARDS, …). Those are only
// covered by rule 2, so add them to both maps by hand.
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const { EN, TR } = await import(new URL("public/i18n.js", root));
const source = readFileSync(new URL("public/app.js", root), "utf8");

// Translations that differ from their French key on purpose: "key" -> why.
const ALLOWED = {
  'edge spaces: " : « {text} »"': "French puts a space before the colon, English and Turkish don't",
};

const problems = [];
const problem = (kind, key, detail = "") => {
  if (!ALLOWED[`${kind}: ${JSON.stringify(key)}`]) problems.push(`${kind}: ${JSON.stringify(key)}${detail}`);
};

// ---------- 1. French texts used in app.js ----------
// Reads the string literal that starts at `i` (after spaces). Returns {text, end}, or null when
// what is there isn't a plain string (a variable, a template with ${…}).
function literalAt(i) {
  while (/\s/.test(source[i])) i++;
  const quote = source[i];
  if (!`"'\``.includes(quote)) return null;
  let j = i + 1;
  while (j < source.length && source[j] !== quote) {
    if (source[j] === "\\") j++;
    else if (quote === "`" && source[j] === "$" && source[j + 1] === "{") return null;
    j++;
  }
  // Our own source file, so evaluating the literal is the simplest way to undo its escapes.
  return { text: new Function(`return ${source.slice(i, j + 1)}`)(), end: j + 1 };
}
// The index right after the next comma that is outside any bracket or string, from `i`.
function afterNextComma(i) {
  let depth = 0;
  for (; i < source.length; i++) {
    const ch = source[i];
    if (`"'\``.includes(ch)) {
      for (i++; source[i] !== ch; i++) if (source[i] === "\\") i++;
    } else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) {
      if (depth-- === 0) return -1;
    } else if (ch === "," && depth === 0) return i + 1;
  }
  return -1;
}
const lineOf = (i) => source.slice(0, i).split("\n").length;
const isComment = (i) => source.slice(source.lastIndexOf("\n", i) + 1, i).includes("//");

const used = new Map(); // French text -> first line
let dynamic = 0;
for (const m of source.matchAll(/(?<![\w.$])(tn?)\(/g)) {
  if (isComment(m.index) || /function\s+$/.test(source.slice(0, m.index))) continue;
  let at = m.index + m[0].length;
  const texts = [];
  if (m[1] === "t") texts.push(literalAt(at));
  else {
    // tn(count, "one", "many"): skip the count
    at = afterNextComma(at);
    const one = at < 0 ? null : literalAt(at);
    texts.push(one, one ? literalAt(afterNextComma(one.end)) : null);
  }
  for (const lit of texts) {
    if (!lit) dynamic++;
    else if (!used.has(lit.text)) used.set(lit.text, lineOf(m.index));
  }
}
if (used.size < 100) problems.push(`only ${used.size} texts found in public/app.js: the scan is broken`);
for (const [fr, line] of used) {
  if (!Object.hasOwn(EN, fr)) problem("missing in EN", fr, ` (app.js:${line})`);
  if (!Object.hasOwn(TR, fr)) problem("missing in TR", fr, ` (app.js:${line})`);
}

// ---------- 2. the two maps against each other and against the French ----------
for (const k of Object.keys(EN)) if (!Object.hasOwn(TR, k)) problem("in EN but not in TR", k);
for (const k of Object.keys(TR)) if (!Object.hasOwn(EN, k)) problem("in TR but not in EN", k);
const placeholders = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(",");
const tags = (s) => [...s.matchAll(/<[^>]+>|&\w+;/g)].map((m) => m[0]).filter((x) => x !== "&nbsp;").sort().join(" ");
for (const [name, map] of [["EN", EN], ["TR", TR]]) {
  for (const [k, v] of Object.entries(map)) {
    if (typeof v !== "string" || !v.trim()) {
      problem(`empty in ${name}`, k);
      continue;
    }
    if (placeholders(k) !== placeholders(v)) problem(`placeholders differ in ${name}`, k, ` -> ${JSON.stringify(v)}`);
    if (tags(k) !== tags(v)) problem(`html differs in ${name}`, k, ` -> ${JSON.stringify(v)}`);
    if (/^\s/.test(k) !== /^\s/.test(v) || /\s$/.test(k) !== /\s$/.test(v)) problem("edge spaces", k, ` -> ${name} ${JSON.stringify(v)}`);
  }
}

console.log(`${used.size} French texts in t()/tn() calls of app.js (${dynamic} more calls take a variable), EN keys: ${Object.keys(EN).length}, TR keys: ${Object.keys(TR).length}`);
console.log(problems.length ? `${problems.join("\n")}\n\n${problems.length} translation problem(s)` : "All translation checks passed");
process.exit(problems.length ? 1 : 0);
