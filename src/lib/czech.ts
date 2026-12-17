// Small Czech grammar helpers. Czech addresses people in the vocative
// ("Dobré ráno, Leno") and changes place names after prepositions
// ("v Kavárně Liberál"). These cover the common, regular cases and leave
// anything unsure exactly as written, which always reads correctly.

/** Women's names that end in a consonant and so never change. */
const SAME_FEMALE = new Set([
  "ingrid", "miriam", "ester", "karin", "doris", "edit", "ruth", "dagmar", "carmen", "gudrun", "astrid", "sigrid",
  "ivet", "nikol", "beatrix", "agnes", "ines", "kim", "lin", "jasmin", "rachel", "isabel", "mabel", "ellen", "helen",
  "karen", "mia", "noemi",
]);

/** The vocative of a first name: Lena → Leno, Marek → Marku, Tomáš → Tomáši. Unsure names stay as they are. */
export function vocative(name: string): string {
  const full = name.trim();
  if (!full) return full;
  // Only the first word is a first name; "Lena Nováková" → "Leno".
  const first = full.split(/\s+/)[0];
  const w = first.toLowerCase();
  if (!/^[a-záčďéěíňóřšťúůýž]+$/.test(w) || w.length < 2) return first;
  const keep = (tail: string, cut = 0) => first.slice(0, first.length - cut) + tail;
  if (SAME_FEMALE.has(w)) return first;
  if (/[eěiíyýou]$/.test(w)) return first;                  // Marie, Jiří, Andy, Hugo: unchanged
  if (w.endsWith("a")) return keep("o", 1);                  // Lena, Radka, Nikola
  const soft = /([dtn])ěk$/.exec(w);                         // Zdeněk → Zdeňku
  if (soft) return keep(({ d: "ď", t: "ť", n: "ň" } as Record<string, string>)[soft[1]] + "ku", 3);
  if (/ek$/.test(w)) return keep("ku", 2);                   // Marek, Radek
  if (/el$/.test(w) && w.length > 3 && !/[aeiouyáéíóúůý]el$/.test(w.slice(-3))) return keep("le", 2); // Pavel → Pavle
  if (/(ch|h|k|g)$/.test(w)) return keep("u");               // Vojtěch → Vojtěchu, Oleg → Olegu
  if (/[šžčřcjť]$/.test(w)) return keep("i");                // Tomáš, Ondřej, Lukáš
  if (/[^aeiouyáéíóúůý]r$/.test(w)) return keep("ře", 1);    // Petr → Petře
  if (/[bdflmnprstvz]$/.test(w)) return keep("e");           // Jakub, Martin, David, Jan
  return first;
}

/** "Morning" until noon, "afternoon" until six, "evening" until eleven, then "still up". */
export function greetingKey(hour: number): "home.morning" | "home.afternoon" | "home.evening" | "home.late" {
  if (hour >= 5 && hour < 12) return "home.morning";
  if (hour >= 12 && hour < 18) return "home.afternoon";
  if (hour >= 18 && hour < 23) return "home.evening";
  return "home.late";
}

/** The Home greeting line: Czech uses the vocative ("Dobré ráno, Leno."); no name drops ", name" cleanly. */
export function greetLine(
  t: (key: "home.morning" | "home.afternoon" | "home.evening" | "home.late", vars: { name: string }) => string,
  locale: string,
  hour: number,
  name?: string | null,
  isPerson = true,
): string {
  const n = (name || "").trim();
  const shown = n ? (locale === "cs" && isPerson ? vocative(n) : n) : "\u2063";
  const line = t(greetingKey(hour), { name: shown });
  return n ? line : line.replace(/,?\s*\u2063/, "");
}
