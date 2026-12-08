"use client";
// What a visitor can do on a piece page besides the buy bar: follow and
// open the passport. Following needs an
// Artomango account: people without one get a sign-in link by email, and
// the follow happens when they tap it.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Mail, Plus } from "lucide-react";
import { Alert, Button, Field, Input, Sheet } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { recordEvent } from "@/lib/labels";
import { MIN_AGE, TERMS_VERSION } from "@/lib/legal";
import { Captcha, captchaOptions, captchaWaiting } from "@/components/auth/Captcha";

const NEXT_KEY = "artomango.next";

// The database client loads after the page (its own file), so the piece page a
// QR scan opens has less JavaScript to download before it can be used.
const getSb = () => import("@/lib/supabase/client").then(m => m.createClient());

function useMe() {
  const [me, setMe] = useState<string | null | undefined>(undefined);
  // The local session is enough to pick the buttons; it needs no request.
  useEffect(() => { getSb().then(sb => sb.auth.getSession()).then(({ data }) => setMe(data.session?.user.id || null)); }, []);
  return me;
}

// ── Follow ──────────────────────────────────────────────────────────
export function FollowButton({ code, artistId, artistFirst }: { code: string; artistId: string; artistFirst: string }) {
  const { t } = useT();
  const me = useMe();
  const [following, setFollowing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  async function follow(uid: string) {
    const sb = await getSb();
    const { error: err } = await sb.from("followers").insert({ follower_id: uid, following_id: artistId });
    if (err && !String(err.code).startsWith("23")) { setError("That didn't work. Please try again."); return false; }
    setFollowing(true);
    if (!err) recordEvent(sb, code, "follow");
    return true;
  }

  useEffect(() => {
    if (!me || me === artistId) return;
    getSb().then(sb => sb.from("followers").select("id").eq("follower_id", me).eq("following_id", artistId).maybeSingle()).then(({ data }) => {
      if (data) { setFollowing(true); return; }
      // Back from the sign-in email: finish the follow they asked for.
      const q = new URLSearchParams(window.location.search);
      if (q.get("do") === "follow") {
        follow(me).then(() => window.history.replaceState(null, "", window.location.pathname));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, artistId]);

  async function sendLink() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError("Please check the email address."); return; }
    setBusy(true); setError("");
    try { localStorage.setItem(NEXT_KEY, `/l/${code}?do=follow`); } catch { /* the link still signs them in */ }
    const { error: err } = await (await getSb()).auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm`, data: { role: "curator", full_name: name.trim().slice(0, 100), adult_confirmed: true, terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() }, ...captchaOptions(captcha) },
    });
    setTries(t => t + 1);
    setBusy(false);
    if (err) { setError(err.message.includes("rate") ? "Too many tries. Please wait a minute and try again." : "We couldn't send the email. Please try again."); return; }
    setSent(true);
  }

  if (me === artistId) return null;
  if (following) return <span className="inline-flex shrink-0 items-center gap-1 font-ui text-label font-semibold text-fg-2"><Check size={14} aria-hidden /> {t("pub.following")}</span>;
  return (
    <>
      <Button variant="secondary" className="am-press shrink-0 rounded-pill" disabled={me === undefined}
        onClick={() => (me ? follow(me) : setAsking(true))}>
        <Plus size={14} aria-hidden /> {t("pub.follow")}
      </Button>
      {error && !asking && <span className="sr-only" role="alert">{error}</span>}
      <Sheet open={asking} onClose={() => { setAsking(false); setSent(false); setError(""); }}
        title={sent ? t("pub.check_email") : t("pub.follow_title", { first: artistFirst })}
        description={sent
          ? t("pub.follow_sent", { email: email.trim(), first: artistFirst })
          : t("pub.follow_desc", { first: artistFirst })}
        footer={sent ? <Button variant="primary" onClick={() => { setAsking(false); setSent(false); }}>{t("pub.done")}</Button> : (
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>{t("pub.not_now")}</Button>
            <Button variant="primary" disabled={busy || captchaWaiting(captcha)} onClick={sendLink}><Mail size={15} aria-hidden /> {busy ? t("pub.sending") : t("pub.send_link")}</Button>
          </>
        )}>
        {!sent && (
          <div className="flex flex-col gap-3">
            {error && <Alert tone="bad">{error}</Alert>}
            <Field label={t("pub.your_email")}>{p => <Input {...p} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && sendLink()} />}</Field>
            <Field label={t("pub.your_name")} hint={t("pub.name_hint")}>{p => <Input {...p} autoComplete="name" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && sendLink()} />}</Field>
            <p className="font-ui text-caption text-fg-3">{artistFirst} will see your name when you follow. Nothing else. Already on Artomango? This signs you in.</p>
            <p className="font-ui text-caption text-fg-3">By sending, you confirm you&rsquo;re {MIN_AGE} or older and agree to the <a href="/terms" target="_blank" className="underline underline-offset-2">terms</a> and <a href="/privacy" target="_blank" className="underline underline-offset-2">privacy policy</a>.</p>
            <Captcha onToken={setCaptcha} resetKey={tries} />
          </div>
        )}
      </Sheet>
    </>
  );
}

// ── Passport ────────────────────────────────────────────────────────
export function PassportLink({ code, href, count }: { code: string; href: string; count: number }) {
  const { t } = useT();
  return (
    <Link href={href} onClick={() => { getSb().then(sb => recordEvent(sb, code, "passport")); }}
      className="inline-flex items-center gap-1 self-start font-ui text-label font-semibold text-fg underline-offset-4 hover:underline">
      {count > 3 ? `${t("pub.passport_open")} (${count})` : t("pub.passport_open")} <ArrowRight size={14} aria-hidden />
    </Link>
  );
}
