// Search that ignores háčky and čárky (round 2 testers, Dec 2026: "zizkov"
// found nothing, "Žižkov" did; nobody types accents on a phone in a hurry).
// fold("Žižkov Roofs") === "zizkov roofs".
export function fold(s: unknown): string {
  return String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** True when every word of the query appears in one of the fields, accents ignored. */
export function matches(query: string, ...fields: unknown[]): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fields.map(fold).join(" \u0001 ");
  return words.every(w => hay.includes(w));
}
