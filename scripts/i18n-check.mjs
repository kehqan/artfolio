// Finds Czech words that are still the English ones (copied, not translated).
// TypeScript already makes sure every key exists in both dictionaries.
//   node scripts/i18n-check.mjs
import { readFileSync } from "node:fs";

const read = f => {
  const out = new Map();
  for (const m of readFileSync(new URL(`../src/i18n/${f}`, import.meta.url), "utf8").matchAll(/^\s*"([^"]+)":\s*("(?:[^"\\]|\\.)*")/gm)) out.set(m[1], JSON.parse(m[2]));
  return out;
};
const en = read("en.ts"), cs = read("cs.ts");
// Same in both on purpose: names, codes, short labels.
const SAME_OK = /^(\{[a-z]+\}|[A-Z][\w.]*|[\d\s:–./×·+%-]+|Artomango.*|Instagram|Behance|LinkedIn|Revolut.*|PayPal.*|Stripe.*|OK|QR.*|Kavárna Mlýnek)$/;
const SAME_KEYS = new Set(["lang.both", "msg.name_ph", "suggest.name_ph"]);
const left = [...en].filter(([k, v]) => cs.get(k) === v && v.split(/\s+/).length > 1 && !SAME_OK.test(v) && !SAME_KEYS.has(k));
for (const [k, v] of left) console.log(`${k}: ${v}`);
console.log(left.length ? `\n${left.length} Czech entries are still English.` : "Every Czech entry is translated.");
process.exit(left.length ? 1 : 0);
