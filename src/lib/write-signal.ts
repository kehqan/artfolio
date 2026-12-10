// "Something was just saved." The Supabase browser client calls notifyWrite()
// after any successful insert, update, delete, upload or write function, and
// lib/kept listens: every kept screen then counts as out of date, so the next
// screen the person opens shows what it had and refreshes it in the
// background. A work added on one screen is never missing on the next.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onWrite(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function notifyWrite() {
  listeners.forEach(l => { try { l(); } catch { /* ignore */ } });
}

/** Database functions that only read: calling them changes nothing. */
const READ_RPC = /\/rpc\/(buy_links_for|contract_terms_hash|get_contract_for_signing|is_admin|label_page|label_stats|my_email_news|my_email_updates|my_storage_files|payment_options_for|public_journey|public_project|public_wall_history|reservation|verify_certificate|work_journey|works_seen)\b/;

/** Is this request one that changes data? */
export function isWrite(url: string, method: string) {
  const m = method.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return false;
  if (url.includes("/auth/v1/")) return false;
  if (READ_RPC.test(url)) return false;
  return true;
}
