// Getting paid (handoff P7): the artist's own ways to be paid, and the
// Czech QR Platba (SPD) string a banking app reads. Artomango never holds
// the money and takes no cut.

export type PayKind = "bank_qr" | "revolut" | "paypal" | "stripe" | "bar" | "cash";
export const PAY_KINDS: PayKind[] = ["bank_qr", "revolut", "paypal", "stripe", "bar", "cash"];

export type PayOption = { kind: PayKind; position: number; display: Record<string, string | null>; price: number; currency: string; title: string; artist_name: string };

export type Reservation = {
  status: "pending" | "completed" | "cancelled" | string; method: PayKind; price: number; currency: string; vs: string | null;
  reserved_until: string | null; buyer_claimed_at: string | null; confirmed_at: string | null;
  work_id: string; title: string; image: string | null; artist_name: string | null; artist_username: string | null;
  display: Record<string, string | null> | null; certificate: string | null; label_code: string | null;
};

/** "19-2000145399/0800" or "2000145399/0800" -> CZ IBAN. Returns null if it can't be read. */
export function czIban(account: string, bank: string): string | null {
  const b = (bank || "").replace(/\D/g, "");
  const m = (account || "").replace(/\s/g, "").match(/^(?:(\d{1,6})-)?(\d{2,10})$/);
  if (!m || b.length !== 4) return null;
  const bban = b + (m[1] || "").padStart(6, "0") + m[2].padStart(10, "0");
  // C=12, Z=35, then "00"; check = 98 - (n mod 97)
  const n = BigInt(bban + "123500");
  const check = (BigInt(98) - (n % BigInt(97))).toString().padStart(2, "0");
  return `CZ${check}${bban}`;
}

export function cleanIban(iban: string): string | null {
  const v = (iban || "").replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v)) return null;
  // mod-97 check
  const r = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
  return BigInt(r) % BigInt(97) === BigInt(1) ? v : null;
}

/** IBAN for a bank_qr display: from {iban} or {account, bank_code}. */
export function ibanOf(d: Record<string, string | null | undefined> | null | undefined): string | null {
  if (!d) return null;
  if (d.iban) return cleanIban(d.iban);
  if (d.account && d.bank_code) return czIban(d.account, d.bank_code);
  return null;
}

/** "Account 2000145399/0800" for people who type it in by hand. */
export function accountLine(d: Record<string, string | null | undefined> | null | undefined): string {
  if (!d) return "";
  if (d.account && d.bank_code) return `${d.account}/${d.bank_code}`;
  return (d.iban || "").replace(/(.{4})/g, "$1 ").trim();
}

// Short Payment Descriptor (Czech banking standard, SPD 1.0).
const spdSafe = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\*/g, " ").replace(/[^\x20-\x7E]/g, "").slice(0, 60);
export function spd({ iban, amount, currency, vs, message, name }: { iban: string; amount: number; currency: string; vs?: string | null; message?: string; name?: string | null }) {
  const parts = ["SPD", "1.0", `ACC:${iban}`, `AM:${amount.toFixed(2)}`, `CC:${currency.toUpperCase()}`];
  if (vs) parts.push(`X-VS:${vs.replace(/\D/g, "").slice(-10)}`);
  if (message) parts.push(`MSG:${spdSafe(message)}`);
  if (name) parts.push(`RN:${spdSafe(name)}`);
  return parts.join("*");
}

/** PayPal.me with the amount filled in. */
export const paypalHref = (me: string, amount: number, currency: string) =>
  `https://www.paypal.me/${encodeURIComponent(me.replace(/^@/, "").replace(/^https?:\/\/(www\.)?paypal\.me\//i, ""))}/${Math.round(amount)}${currency.toUpperCase()}`;

/** Only https links go out of the page. */
export const safeUrl = (u?: string | null) => (u && /^https:\/\/[^\s]+$/i.test(u) ? u : null);
