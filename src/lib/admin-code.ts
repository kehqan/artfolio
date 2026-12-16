// Admin needs a code from an authenticator app entered in the last 12 hours.
// Same rule as admin_mfa_fresh() in database/migrations/20261219_admin_2fa.sql.
export const ADMIN_CODE_HOURS = 12;

type Method = { method: string; timestamp: number } | string;

export function adminCodeAt(methods: Method[] | null | undefined): number | null {
  const totp = (methods || []).find((m): m is { method: string; timestamp: number } => typeof m === "object" && m.method === "totp");
  return totp ? totp.timestamp * 1000 : null;
}

export function adminCodeFresh(level: string | null | undefined, methods: Method[] | null | undefined, now = Date.now()) {
  const at = adminCodeAt(methods);
  return level === "aal2" && at !== null && now - at < ADMIN_CODE_HOURS * 3600_000;
}
