"use client";
// Ask the artist about a work, or tell them you'd like to buy it. No account
// needed: a guest leaves a name and an email and the artist writes back.
// Used by the QR guest page (/l/<code>) and the public work page.
import { useEffect, useState } from "react";
import { Alert, Button, Field, Input, Sheet, Textarea } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { track } from "@/lib/analytics";

export const getSb = () => import("@/lib/supabase/client").then(m => m.createClient());

export function useMe() {
  const [me, setMe] = useState<string | null | undefined>(undefined);
  useEffect(() => { getSb().then(sb => sb.auth.getSession()).then(({ data }) => setMe(data.session?.user.id || null)); }, []);
  return me;
}

export type AskKind = "buy" | "ask";

export function AskSheet({ kind, onClose, artistId, artistFirst, workId, title, place, code, via, where }: {
  kind: AskKind | null; onClose: () => void;
  artistId: string; artistFirst: string; workId: string; title: string;
  /** Where the visitor saw it ("Kavárna Mlýnek, Praha"), for the message. */
  place?: string;
  /** The wall label's code, when asked from a QR page. */
  code?: string;
  /** The promotion link the visitor came through (/p/CODE), for the artist's Promote page. */
  via?: string;
  where: "label" | "site";
}) {
  const { t } = useT();
  const me = useMe();
  const [body, setBody] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!kind) return;
    const at = place ? t("pub.at", { place }) : "";
    setBody(t(kind === "buy" ? "pub.msg_buy" : "pub.msg_ask", { first: artistFirst, title, at }));
    setSent(false); setError("");
  }, [kind, place, artistFirst, title, t]);

  async function send() {
    if (!body.trim()) { setError(t("pub.err_write")); return; }
    if (!me && (!name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))) { setError(t("pub.err_contact")); return; }
    setBusy(true); setError("");
    const res = await fetch("/api/conversations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient_id: artistId, context_type: "artwork_inquiry", context_id: workId, context_title: title,
        context_meta: { label: code || null, place: place || null, buy: kind === "buy", work_id: workId, promo: via || null },
        initial_message: body.trim(),
        guest_name: me ? undefined : name.trim(), guest_email: me ? undefined : email.trim(),
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res || !res.ok || (json as { error?: string }).error) {
      setError((json as { error?: string }).error?.includes("Too many") ? t("pub.err_many") : t("pub.err_send"));
      return;
    }
    if (code) {
      const { recordEvent } = await import("@/lib/labels");
      getSb().then(sb => recordEvent(sb, code, kind === "buy" ? "buy" : "ask"));
    }
    if (kind === "buy") track("buy_message_sent", { where });
    setSent(true);
  }

  return (
    <Sheet open={!!kind} onClose={onClose}
      title={sent ? t("pub.sent") : kind === "buy" ? t("pub.opt_tell", { first: artistFirst }) : t("pub.ask_title", { first: artistFirst })}
      description={sent
        ? (me ? t("pub.sent_me", { first: artistFirst }) : t("pub.sent_guest", { first: artistFirst, email: email.trim() }))
        : t("pub.no_payment")}
      footer={sent ? <Button variant="primary" onClick={onClose}>{t("pub.done")}</Button> : (
        <>
          <Button variant="ghost" onClick={onClose}>{t("pub.cancel")}</Button>
          <Button variant="primary" disabled={busy} onClick={send}>{busy ? t("pub.sending") : t("pub.send")}</Button>
        </>
      )}>
      {!sent && (
        <div className="flex flex-col gap-3">
          {error && <Alert tone="bad">{error}</Alert>}
          <Field label={t("pub.message")}>{p => <Textarea {...p} rows={4} maxLength={2000} value={body} onChange={e => setBody(e.target.value)} />}</Field>
          {me === null && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("pub.your_name")}>{p => <Input {...p} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />}</Field>
              <Field label={t("pub.your_email")}>{p => <Input {...p} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} />}</Field>
            </div>
          )}
          <p className="font-ui text-caption text-fg-3">{t("pub.sees", { first: artistFirst })}</p>
        </div>
      )}
    </Sheet>
  );
}
