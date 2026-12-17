// A work's medium is saved as the words of the chip the artist tapped, in the
// language the app was in ("Olej na plátně" or "Oil on canvas"). Readers in
// the other language see the chip's words in theirs; typed-in media stay as
// written.
import { en } from "@/i18n/en";
import { cs } from "@/i18n/cs";

const KEYS = Object.keys(en).filter(k => k.startsWith("add.m_")) as (keyof typeof en)[];
const BY_TEXT = new Map<string, keyof typeof en>();
for (const k of KEYS) {
  BY_TEXT.set(String(en[k]).toLowerCase(), k);
  const c = (cs as Record<string, string>)[k];
  if (c) BY_TEXT.set(c.toLowerCase(), k);
}

export function mediumText(medium: string | null | undefined, locale: "cs" | "en"): string {
  const m = (medium || "").trim();
  if (!m) return "";
  const k = BY_TEXT.get(m.toLowerCase());
  if (!k) return m;
  return locale === "cs" ? ((cs as Record<string, string>)[k] || String(en[k])) : String(en[k]);
}

/** The chip a medium came from ("add.m_ceramics"), whatever language it was saved in. */
export function mediumKey(medium: string | null | undefined): keyof typeof en | null {
  return BY_TEXT.get((medium || "").trim().toLowerCase()) ?? null;
}
