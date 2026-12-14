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
/** Czech account numbers carry a mod-11 check (weights from the ČNB rule),
 *  so a typo is caught before a buyer sends money to nowhere. */
export function czAccountOk(account: string): boolean {
  const m = (account || "").replace(/\s/g, "").match(/^(?:(\d{1,6})-)?(\d{2,10})$/);
  if (!m) return false;
  const W = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1];
  const sum = (digits: string, w: number[]) => digits.padStart(w.length, "0").split("").reduce((s, d, i) => s + Number(d) * w[i], 0);
  return sum(m[1] || "", W.slice(4)) % 11 === 0 && sum(m[2], W) % 11 === 0;
}

/** The banks Czech artists actually use, by their 4-digit code. */
export const CZ_BANKS: Record<string, string> = {
  "0100": "Komerční banka", "0300": "ČSOB", "0600": "MONETA Money Bank", "0710": "Česká národní banka",
  "0800": "Česká spořitelna", "2010": "Fio banka", "2060": "Citfin", "2070": "TRINITY BANK", "2250": "Banka CREDITAS",
  "2700": "UniCredit Bank", "3030": "Air Bank", "3050": "BNP Paribas", "3060": "PKO BP", "3500": "ING Bank",
  "4000": "Max banka", "5500": "Raiffeisenbank", "5800": "J&T Banka", "6000": "PPF banka", "6100": "Raiffeisenbank (Equa)",
  "6210": "mBank", "6363": "Partners Banka", "6700": "Všeobecná úverová banka", "6800": "Sberbank", "7910": "Deutsche Bank",
  "7950": "Raiffeisen stavební spořitelna", "8250": "Bank of China", "8255": "Bank of Communications", "8265": "ICBC",
  "3700": "Revolut", "8090": "Česká exportní banka", "2600": "Citibank", "2020": "MUFG Bank", "5400": "ABN AMRO",
};

export function revtagOk(tag: string): boolean {
  return /^@?[a-z0-9._]{3,32}$/i.test((tag || "").trim());
}

export function czIban(account: string, bank: string): string | null {
  const b = (bank || "").replace(/\D/g, "");
  const m = (account || "").replace(/\s/g, "").match(/^(?:(\d{1,6})-)?(\d{2,10})$/);
  if (!m || b.length !== 4 || !czAccountOk(account)) return null;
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
