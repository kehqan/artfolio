"use client";
// Admin › second step. Admin opens only after a code from an authenticator
// app (Google Authenticator, 1Password, Authy…), at most 12 hours old.
// First time: scan the QR code and type the first code. After that: type the
// code. Middleware sends every /admin page here until it's done, and the
// database refuses admin powers without it (is_admin(), 20261219_admin_2fa.sql).
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Input } from "@/components/ui";
import { MangoMark } from "@/components/brand/MangoMark";
import { safePath } from "@/lib/next-path";
import { focusOnDesktop } from "@/lib/focus";
import { ADMIN_CODE_HOURS } from "@/lib/admin-code";

// supabase-js hands back "data:image/svg+xml;utf-8,<svg …>" with the SVG
// unencoded; a "#" in it (colours) cuts the data URL short and the QR code
// doesn't show. Encode the SVG part properly.
function qrSrc(raw: string) {
  const at = raw.indexOf("<svg");
  return at < 0 ? raw : "data:image/svg+xml;charset=utf-8," + encodeURIComponent(raw.slice(at));
}

type Mode =
  | { kind: "loading" }
  | { kind: "setup"; factorId: string; qr: string; secret: string }
  | { kind: "code"; factorId: string }
  | { kind: "error"; text: string };

function Verify() {
  const params = useSearchParams();
  const next = params.get("next") || "/admin/today";
  const [mode, setMode] = useState<Mode>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sb = createClient();
    (async () => {
      const { data, error } = await sb.auth.mfa.listFactors();
      if (error) { setMode({ kind: "error", text: "Couldn't check your sign-in. Sign in again and come back." }); return; }
      const ready = data.totp.find(f => f.status === "verified");
      if (ready) { setMode({ kind: "code", factorId: ready.id }); return; }
      // A setup that was started but never finished: start again cleanly.
      for (const f of data.all.filter(f => f.factor_type === "totp" && f.status !== "verified")) {
        await sb.auth.mfa.unenroll({ factorId: f.id });
      }
      const en = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Artomango admin" });
      if (en.error || !en.data) {
        setMode({ kind: "error", text: "Couldn't start the authenticator setup. Check that app codes (TOTP) are switched on in Supabase › Authentication › Multi-factor, then reload." });
        return;
      }
      setMode({ kind: "setup", factorId: en.data.id, qr: qrSrc(en.data.totp.qr_code), secret: en.data.totp.secret });
    })();
  }, []);

  useEffect(() => { if (mode.kind === "setup" || mode.kind === "code") focusOnDesktop(field.current); }, [mode.kind]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mode.kind !== "setup" && mode.kind !== "code") return;
    const clean = code.replace(/\D/g, "");
    if (clean.length !== 6) { setErr("The code has 6 digits."); return; }
    setBusy(true); setErr("");
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: mode.factorId, code: clean });
    if (error) { setBusy(false); setCode(""); setErr("That code didn't work. Wait for a new one and try again."); return; }
    // Full load so the middleware sees the new session.
    window.location.replace(safePath(next) && next.startsWith("/admin") ? next : "/admin/today");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4 py-10 font-ui text-fg [&_button]:font-ui">
      <div className="w-full max-w-[400px] rounded-card border-outline border-ink bg-surface p-6 shadow-hard-3">
        <div className="mb-5 flex items-center gap-2">
          <MangoMark size={22} />
          <span className="font-display text-[20px] font-extrabold leading-none">Admin</span>
        </div>
        {mode.kind === "loading" && <p className="text-body text-fg-3">Checking your sign-in…</p>}
        {mode.kind === "error" && <Alert tone="bad">{mode.text}</Alert>}
        {(mode.kind === "setup" || mode.kind === "code") && (
          <form onSubmit={submit} className="space-y-4">
            {mode.kind === "setup" ? (
              <>
                <h1 className="font-display text-[26px] font-extrabold leading-tight">Lock admin with your phone</h1>
                <p className="text-body text-fg-2">Scan this with an authenticator app (Google Authenticator, 1Password, Authy). From now on admin asks for its code.</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mode.qr} alt="QR code for your authenticator app" width={184} height={184} className="mx-auto rounded-md border-hair border-line bg-white p-2" />
                <details className="text-caption text-fg-3">
                  <summary className="cursor-pointer font-semibold">Can&rsquo;t scan? Type this key</summary>
                  <code className="mt-2 block select-all break-all rounded-md bg-page p-2 font-mono text-label text-fg">{mode.secret}</code>
                </details>
              </>
            ) : (
              <>
                <h1 className="font-display text-[26px] font-extrabold leading-tight">Code from your phone</h1>
                <p className="text-body text-fg-2">Open your authenticator app and type the 6 digits for Artomango. Admin asks again after {ADMIN_CODE_HOURS} hours.</p>
              </>
            )}
            <Input ref={field} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123 456"
              aria-label="6-digit code" value={code} onChange={e => setCode(e.target.value)}
              className="text-center font-mono text-[24px] tracking-[0.3em]" />
            {err && <Alert tone="bad">{err}</Alert>}
            <Button type="submit" variant="primary" className="w-full" disabled={busy}>
              <ShieldCheck size={16} aria-hidden /> {busy ? "Checking…" : mode.kind === "setup" ? "Turn it on" : "Open admin"}
            </Button>
          </form>
        )}
        <a href="/dashboard" className="mt-5 block text-center text-label font-semibold text-fg-3 hover:text-fg">Back to the app</a>
      </div>
    </main>
  );
}

export default function VerifyPage() {
  return <Suspense><Verify /></Suspense>;
}
