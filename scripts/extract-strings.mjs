// Collects every t("...") sentence in the app into src/locales/<lang>.json
// Usage: node scripts/extract-strings.mjs hi
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const lang = process.argv[2];
if (!lang) {
  console.error("Usage: node scripts/extract-strings.mjs <language-code>   e.g. hi, te, es, ar");
  process.exit(1);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(p);
  }
  return out;
}

const found = new Set();
const re = /\bt\(\s*"((?:[^"\\]|\\.)*)"/g;
for (const file of walk("src")) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(re)) found.add(JSON.parse(`"${m[1]}"`));
}

const target = join("src", "locales", `${lang}.json`);
const existing = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : {};
const result = {};
for (const key of [...found].sort()) result[key] = existing[key] ?? "";
writeFileSync(target, JSON.stringify(result, null, 2) + "\n");
const done = Object.values(result).filter(Boolean).length;
console.log(`${target}: ${found.size} sentences (${done} translated). Empty ones show in English.`);
