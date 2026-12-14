"use client";
// First 60 seconds (Main frames F2, F3 and X-EMAIL-CODE): one sheet to get
// in with Apple, Google or a 6-digit email code (no password), one question
// (what brings you here), name and link already filled in, then straight to
// the camera for an artist. Existing accounts go straight back to where
// they were. Apple and Google show only once they are switched on in
// Supabase (NEXT_PUBLIC_AUTH_PROVIDERS="apple,google").
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, FolderOpen, LayoutGrid, Mail, MonitorSmartphone } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Wordmark } from "@/components/brand/Wordmark";
import { Painting } from "@/components/brand/Painting";
import { HomeAside, HomePager, HomeFooter } from "@/components/auth/HomePages";
import { LangSwitch } from "@/components/public/BuyBar";
import { Captcha, captchaOptions, captchaWaiting } from "@/components/auth/Captcha";
import { cn } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { signInFromEmailLink } from "@/lib/supabase/email-link";
import { I18nProvider, useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { MIN_AGE, TERMS_VERSION } from "@/lib/legal";
import { normEmail } from "@/lib/email-address";
import { nextPath, rememberNext, takeRememberedNext } from "@/lib/next-path";
import { RESERVED } from "@/lib/usernames";
import { track } from "@/lib/analytics";
import { focusOnDesktop } from "@/lib/focus";

type Role = "artist" | "venue" | "curator";
type Step = "in" | "email" | "code" | "role" | "you" | "password";
// Forgiving about how the value was typed: "google", "Google", "apple, google", with quotes.
const PROVIDERS = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS || "").toLowerCase().replace(/["'\s]/g, "").split(/[,;]/).filter(Boolean) as ("apple" | "google")[];

// "Černý Holub" -> "cerny-holub": accents dropped, spaces become hyphens.
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 24);
const clean = (s: string) => slug(s).replace(/-+$/, "");

export type StartMode = "start" | "login" | "home";

export function StartFlow({ mode = "start" }: { mode?: StartMode }) {
  return <I18nProvider><Start mode={mode} /></I18nProvider>;
}

function Start({ mode }: { mode: StartMode }) {
  const { t } = useT();
  const router = useRouter();
  const [step, setStep] = useState<Step>("in");
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [free, setFree] = useState<boolean | null>(null);
  const [why, setWhy] = useState<MessageKey | "">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [wait, setWait] = useState(0);
  const [password, setPassword] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);

  // Signed in already, or back from Apple/Google/the email button.
  useEffect(() => {
    const sb = createClient();
    (async () => {
      await signInFromEmailLink(sb, "email");
      const { data: { user: u } } = await sb.auth.getUser();
      if (u) { if (mode === "home") router.replace("/dashboard"); else after(u); }
    })();
    const r = new URLSearchParams(window.location.search).get("role");
    if (r === "venue" || r === "artist" || r === "curator") setRole(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (wait <= 0) return; const id = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(id); }, [wait]);

  function after(u: User) {
    setUser(u);
    if (u.user_metadata?.role) { router.replace(takeRememberedNext(nextPath())); return; }
    const n = (u.user_metadata?.full_name || u.user_metadata?.name || "").trim();
    setName(n);
    // From the name only: a link made from an email address gives the email away.
    setHandle(clean(n));
    setStep("role");
  }

  // Is the link free? (RESERVED words and taken names are not.)
  useEffect(() => {
    if (step !== "you") return;
    const h = clean(handle);
    if (!h) { setFree(null); setWhy(""); return; }
    if (h.replace(/-/g, "").length < 3) { setFree(false); setWhy("st.short"); return; }
    if (RESERVED.has(h)) { setFree(false); setWhy("st.reserved"); return; }
    setWhy("st.taken");
    setFree(null);
    const id = setTimeout(async () => {
      const { data } = await createClient().from("profiles").select("id").eq("username", h).maybeSingle();
      setFree(!data || data.id === user?.id);
    }, 300);
    return () => clearTimeout(id);
  }, [handle, step, user]);

  async function oauth(p: "apple" | "google") {
    rememberNext();
    const { error } = await createClient().auth.signInWithOAuth({ provider: p, options: { redirectTo: `${window.location.origin}/start` } });
    if (error) setErr(t("st.provider_off"));
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    const em = normEmail(email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { setErr(t("st.bad_email")); return; }
    setBusy(true); setErr("");
    rememberNext();
    const { error } = await createClient().auth.signInWithOtp({ email: em, options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/start`, ...captchaOptions(captcha) } });
    setTries(x => x + 1); setBusy(false);
    if (error) { setErr(/rate|too many/i.test(error.message) ? t("st.too_many") : t("st.failed")); return; }
    setEmail(em); setCode(""); setWait(45); setStep("code");
    setTimeout(() => focusOnDesktop(codeRef.current), 350);
  }

  async function verify(v: string) {
    setBusy(true); setErr("");
    const { data, error } = await createClient().auth.verifyOtp({ email, token: v, type: "email" });
    setBusy(false);
    if (error || !data.user) { setErr(t("st.bad_code")); setCode(""); codeRef.current?.focus(); return; }
    after(data.user);
  }

  async function withPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const { data, error } = await createClient().auth.signInWithPassword({ email: normEmail(email), password, options: captchaOptions(captcha) });
    setTries(x => x + 1); setBusy(false);
    if (error || !data.user) {
      setErr(error?.message === "Invalid login credentials" ? t("st.pw_wrong") : /rate|too many/i.test(error?.message || "") ? t("st.too_many") : t("st.failed"));
      return;
    }
    after(data.user);
  }

  async function finish() {
    if (!user || !role || !name.trim() || !free) return;
    setBusy(true); setErr("");
    const sb = createClient();
    const full = name.trim().replace(/\s+/g, " ");
    // No email here: the sign-up trigger already copied it from the account, and
    // emails are column-protected (no SELECT), so an upsert that touches it is refused.
    const p: Record<string, unknown> = { id: user.id, full_name: full, role, username: clean(handle), onboarding_done: true };
    if (role === "venue") p.venue_name = full;
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) {
      const { data: inviter } = await sb.from("profiles").select("id").eq("username", ref.toLowerCase()).maybeSingle();
      if (inviter?.id && inviter.id !== user.id) p.referred_by = inviter.id;
    }
    const { error } = await sb.from("profiles").upsert(p);
    if (error) { setBusy(false); setErr(/username|duplicate|unique/i.test(error.message) ? t("st.taken") : t("st.failed")); return; }
    await sb.auth.updateUser({ data: { full_name: full, role, adult_confirmed: true, terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString(), welcome: "done" } });
    track("signed_up", { role, how: "start" });
    // An artist goes straight to the camera; Home is ready behind it.
    router.replace(role === "artist" ? "/dashboard/artworks/new?first=1" : "/dashboard");
  }

  const back = step === "email" || step === "password" ? "in" : step === "code" ? "email" : step === "you" ? "role" : null;
  const roles: { key: Role; Icon: typeof LayoutGrid }[] = [{ key: "artist", Icon: LayoutGrid }, { key: "venue", Icon: MonitorSmartphone }, { key: "curator", Icon: FolderOpen }];

  // The sign-in choices: the whole of /start and /login, and the last page of the home pager.
  const inBody = (
    <>
            <div>
              <h1 className="font-display text-[40px] font-extrabold leading-[0.95] tracking-[-0.01em] text-fg">{mode === "login" ? t("st.login_title") : mode === "home" ? t("st.start_title") : <><span className="lg:hidden">{t("st.hero")}</span><span className="hidden lg:inline">{t("st.start_title")}</span></>}</h1>
              <p className="pt-2 font-ui text-body text-fg-2">{t(mode === "login" ? "st.login_line" : "st.line")}</p>
            </div>
            <div className={cn("flex flex-col gap-3", mode === "home" && "max-lg:mt-auto")}>
              {PROVIDERS.includes("apple") && (
                <button type="button" onClick={() => oauth("apple")} className="am-press flex h-14 items-center justify-center gap-2 rounded-pill bg-ink font-ui text-label font-semibold text-on-inverse">
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="currentColor"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.1 2.5-1.8 3.1-.5 7.6 1.3 10.1.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.4-4.2zM14 5.3c.7-.8 1.1-1.9 1-3-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.2-.6 2.9-1.4z"/></svg>
                  {t("st.apple")}
                </button>
              )}
              {PROVIDERS.includes("google") && (
                <button type="button" onClick={() => oauth("google")} className="am-press flex h-14 items-center justify-center gap-3 rounded-pill border-outline border-ink bg-[#131314] pl-2 pr-6 font-ui text-label font-bold text-white shadow-[3px_3px_0_0_#FFD400]">
                  {/* Google's own dark button: white chip around the untouched logo */}
                  <span className="grid h-9 w-9 place-items-center rounded-pill bg-white"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7A14.6 14.6 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg></span>
                  {t("st.google")}
                </button>
              )}
              <button type="button" onClick={() => setStep("email")} className="am-press flex h-14 items-center justify-center gap-2 rounded-pill border-outline border-ink bg-surface font-ui text-label font-semibold text-fg">
                <Mail size={18} aria-hidden /> {t("st.email")}
              </button>
            </div>
            {mode === "login" && (
              <button type="button" onClick={() => setStep("password")} className="am-press h-12 font-ui text-label font-semibold text-fg-2 underline underline-offset-4 hover:text-fg">
                {t("st.use_password")}
              </button>
            )}
            {err && <p role="alert" className="font-ui text-body-sm font-semibold text-bad">{err}</p>}
            {mode !== "login" && (
              <p className="text-center font-ui text-caption text-fg-3">
                {t("st.agree", { age: MIN_AGE })} <Link href="/terms" className="underline">{t("settings.terms")}</Link> · <Link href="/privacy" className="underline">{t("settings.privacy")}</Link>
              </p>
            )}
            <p className={cn("mt-auto rounded-card border-hair border-line bg-surface px-4 py-3 text-center font-ui text-body-sm text-fg-2 lg:mt-2", mode === "home" && "max-lg:mt-0 max-lg:border-0 max-lg:bg-transparent max-lg:py-0")}>
              {mode === "login"
                ? <>{t("st.new_here")} <Link href="/start" className="font-semibold text-fg underline underline-offset-4">{t("st.start_free")}</Link></>
                : <>{t("st.have_account")} <Link href="/login" className="font-semibold text-fg underline underline-offset-4">{t("st.sign_in")}</Link></>}
            </p>
    </>
  );
  const pager = mode === "home" && step === "in";

  return (
    <div className={cn("grid min-h-screen grid-cols-1 overflow-x-hidden bg-page lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]", mode === "home" && "lg:h-screen lg:overflow-hidden")}>
      {pager && <HomePager signup={inBody} />}
      {/* Desktop: one painting on the same paper, the promise in its empty space.
          Start = sparrow on linden (rests below the words); Login = blossom (hangs from the top). */}
      {mode !== "login" ? <HomeAside /> : (
      <aside className={cn("relative hidden overflow-hidden border-r-hair border-line bg-sunken lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:p-14", mode === "login" ? "lg:justify-end" : "lg:justify-between")}>
        {mode === "login" && <Painting name="blossom" eager sizes="45vw" className="absolute -right-10 -top-6 h-auto w-[min(92%,760px)]" />}
        <div className="relative max-w-[30rem] am-tab-in">
          <p className="font-display text-[56px] font-extrabold leading-[0.92] tracking-[-0.01em] text-fg">{t("st.hero")}</p>
          <p className="max-w-[40ch] pt-4 font-ui text-body text-fg-2">{t("st.hero_line")}</p>
        </div>
      </aside>
      )}

      <div className={cn("min-h-screen min-w-0 flex-col overflow-x-hidden", pager ? "hidden lg:flex" : "flex", mode === "home" && "lg:h-screen lg:min-h-0")}>
      <header className="mx-auto flex h-16 w-full max-w-[460px] items-center justify-between px-4">
        {back ? (
          <button type="button" onClick={() => { setErr(""); setStep(back); }} className="am-press inline-flex items-center gap-1 font-ui text-label font-semibold text-fg-2 hover:text-fg">
            <ChevronLeft size={18} aria-hidden /> {t("common.back")}
          </button>
        ) : <Wordmark />}
        <LangSwitch />
      </header>

      <main key={step} className={cn("mx-auto flex w-full max-w-[460px] flex-1 flex-col gap-5 px-4 pb-10 pt-2 lg:justify-center lg:pt-0", step === "in" ? "am-tab-in" : "am-push-in")}>
        {step === "in" && (
          <>
            {/* Phone: the painting grows from the screen edge, behind nothing */}
            <div aria-hidden className="relative -mx-4 -mt-2 h-40 lg:hidden">
              {mode === "login"
                ? <Painting name="blossom" eager sizes="92vw" className="absolute -right-6 -top-2 h-auto w-[92%] max-w-[420px]" />
                : <Painting name="sparrow" eager sizes="200px" className="absolute -right-4 top-0 h-full w-auto" />}
            </div>
            {inBody}
          </>
        )}

        {step === "password" && (
          <form onSubmit={withPassword} className="flex flex-col gap-4">
            <h1 className="font-display text-h1 leading-tight text-fg">{t("st.pw_title")}</h1>
            <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} placeholder="jana@seznam.cz"
              className="h-14 rounded-control border-outline border-ink bg-surface px-4 font-ui text-body text-fg" />
            <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t("st.pw_placeholder")}
              className="h-14 rounded-control border-outline border-ink bg-surface px-4 font-ui text-body text-fg" />
            <Captcha onToken={setCaptcha} resetKey={tries} />
            {err && <p role="alert" className="font-ui text-body-sm font-semibold text-bad">{err}</p>}
            <button type="submit" disabled={busy || !email || !password || captchaWaiting(captcha)} className="am-press h-14 rounded-pill border-outline border-ink bg-mango font-ui text-label font-bold text-fg shadow-hard-1 disabled:opacity-50">
              {busy ? t("common.one_moment") : t("st.sign_in")}
            </button>
            <div className="flex justify-between font-ui text-body-sm">
              <Link href="/forgot-password" className="font-semibold text-fg-2 underline underline-offset-4 hover:text-fg">{t("st.pw_forgot")}</Link>
              <button type="button" onClick={() => setStep("email")} className="font-semibold text-fg underline underline-offset-4">{t("st.code_instead")}</button>
            </div>
          </form>
        )}

        {step === "email" && (
          <form onSubmit={sendCode} className="flex flex-col gap-4">
            <h1 className="font-display text-h1 leading-tight text-fg">{t("st.email_title")}</h1>
            <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} placeholder="jana@seznam.cz"
              className="h-14 rounded-control border-outline border-ink bg-surface px-4 font-ui text-body text-fg" />
            <Captcha onToken={setCaptcha} resetKey={tries} />
            {err && <p role="alert" className="font-ui text-body-sm font-semibold text-bad">{err}</p>}
            <button type="submit" disabled={busy || captchaWaiting(captcha)} className="am-press h-14 rounded-pill border-outline border-ink bg-mango font-ui text-label font-bold text-fg shadow-hard-1 disabled:opacity-60">
              {busy ? t("common.one_moment") : t("st.send_code")}
            </button>
            <p className="font-ui text-caption text-fg-3">{t("st.no_password")}</p>
          </form>
        )}

        {step === "code" && (
          <div className="flex flex-col gap-4">
            <div>
              <h1 className="font-display text-h1 leading-tight text-fg">{t("st.code_title")}</h1>
              <p className="pt-1 font-ui text-body text-fg-2">{t("st.code_line", { email })}</p>
            </div>
            <label className="relative block" onClick={() => codeRef.current?.focus()}>
              <span className="sr-only">{t("st.code_label")}</span>
              <input ref={codeRef} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={busy}
                onChange={e => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) verify(v); }}
                className="absolute inset-0 h-full w-full opacity-0" />
              <span className="grid grid-cols-6 gap-2" aria-hidden>
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className={cn("grid h-14 place-items-center rounded-control border-outline bg-surface font-display text-h2 font-extrabold tabular-nums text-fg",
                    i === code.length ? "border-ink shadow-hard-1" : "border-line-strong")}>{code[i] || ""}</span>
                ))}
              </span>
            </label>
            {err && <p role="alert" className="font-ui text-body-sm font-semibold text-bad">{err}</p>}
            <p className="font-ui text-body-sm text-fg-2">{t("st.code_help")}</p>
            <button type="button" disabled={wait > 0 || busy} onClick={() => sendCode()} className="w-fit font-ui text-label font-semibold text-fg underline disabled:text-fg-3 disabled:no-underline">
              {wait > 0 ? t("st.resend_in", { s: `0:${String(wait).padStart(2, "0")}` }) : t("st.resend")}
            </button>
          </div>
        )}

        {step === "role" && (
          <>
            <div>
              <h1 className="font-display text-h1 leading-tight text-fg">{name ? t("st.role_title_name", { name: name.split(" ")[0] }) : t("st.role_title")}</h1>
              <p className="pt-1 font-ui text-body text-fg-2">{t("st.role_line")}</p>
            </div>
            <ul className="am-stagger flex flex-col gap-3">
              {roles.map(({ key, Icon }) => (
                <li key={key}>
                  <button type="button" onClick={() => { setRole(key); setStep("you"); }}
                    className={cn("am-press flex w-full items-center gap-3 rounded-card border-outline border-ink bg-surface px-4 py-4 text-left shadow-hard-1", role === key && "bg-mango-soft")}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-control bg-mango-soft"><Icon size={20} aria-hidden /></span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-display text-h3 font-extrabold text-fg">{t(`st.r_${key}` as Parameters<typeof t>[0])}</span>
                      <span className="font-ui text-body-sm text-fg-2">{t(`st.r_${key}_sub` as Parameters<typeof t>[0])}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden className="text-fg-2" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {step === "you" && (
          <form onSubmit={e => { e.preventDefault(); finish(); }} className="flex flex-col gap-4">
            <h1 className="font-display text-h1 leading-tight text-fg">{t(role === "venue" ? "st.you_title_venue" : "st.you_title")}</h1>
            <label className="flex flex-col gap-1.5">
              <span className="font-ui text-label font-semibold text-fg">{t(role === "venue" ? "st.place_name" : "st.name")}</span>
              {role !== "venue" && <span className="font-ui text-caption text-fg-3">{t("st.name_hint")}</span>}
              <input value={name} onChange={e => { const v = e.target.value; if (clean(name) === clean(handle) || !handle) setHandle(clean(v)); setName(v); }}
                placeholder={role === "venue" ? "Kavárna Mlýnek" : t("st.name_ph")} className="h-14 rounded-control border-outline border-ink bg-surface px-4 font-ui text-body text-fg" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-ui text-label font-semibold text-fg">{t("st.link")}</span>
              <span className="flex h-14 items-center rounded-control border-outline border-ink bg-surface px-4">
                <span className="font-ui text-body text-fg-3">artomango.com/</span>
                <input value={handle} onChange={e => setHandle(slug(e.target.value))} autoCapitalize="none" className="min-w-0 flex-1 bg-transparent font-ui text-body font-semibold text-fg outline-none" />
              </span>
              <span className={cn("font-ui text-caption", free === false ? "text-bad" : "text-fg-3")}>
                {free === false ? t(why || "st.taken") : free ? t("st.free") : " "}
              </span>
            </label>
            {err && <p role="alert" className="font-ui text-body-sm font-semibold text-bad">{err}</p>}
            <button type="submit" disabled={busy || !name.trim() || !free} className="am-press h-14 rounded-pill border-outline border-ink bg-mango font-ui text-label font-bold text-fg shadow-hard-1 disabled:opacity-50">
              {busy ? t("common.one_moment") : t(role === "artist" ? "st.go_artist" : "st.go")}
            </button>
          </form>
        )}
      </main>
      {mode === "home" && <HomeFooter className="hidden lg:flex" />}
      </div>
    </div>
  );
}
