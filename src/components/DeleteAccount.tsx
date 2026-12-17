"use client";
// Delete my account, from Profile.
//
// Files go first (only Supabase Storage can remove them), then the account
// itself (database/migrations/20261127_edge_cases.sql, delete_my_account).
// Everything else follows from the account: works, posts, chats, deals,
// sales, planner. Agreements signed by both sides stay with the other person.
// If the connection drops halfway, doing it again picks up where it stopped.
import { useState } from "react";
import { Alert, Button, Field, Input, Modal } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";

export function DeleteAccount({ big = false }: { big?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { t } = useT();
  // The word to type is in the reader's language; the English one always works too.
  const WORD = t("da.word");
  const ok = (v: string) => [WORD, "DELETE"].includes(v.trim().toLocaleUpperCase("cs"));

  async function remove() {
    if (busy || !ok(typed)) return;
    setBusy(true); setError("");
    const sb = createClient();
    try {
      const { data: files, error: listErr } = await sb.rpc("my_storage_files");
      if (listErr && listErr.code === "PGRST202") throw new Error("not_ready");
      const byBucket = new Map<string, string[]>();
      for (const f of (files || []) as { bucket: string; path: string }[]) {
        byBucket.set(f.bucket, [...(byBucket.get(f.bucket) || []), f.path]);
      }
      for (const [bucket, paths] of Array.from(byBucket.entries())) {
        for (let i = 0; i < paths.length; i += 100) {
          await sb.storage.from(bucket).remove(paths.slice(i, i + 100));
        }
      }
      const { error: delErr } = await sb.rpc("delete_my_account");
      if (delErr) throw delErr;
      await sb.auth.signOut().catch(() => null);
      window.location.href = "/?account=deleted";
    } catch (e) {
      const msg = (e as { message?: string; code?: string })?.message || "";
      setBusy(false);
      setError(msg === "not_ready" || (e as { code?: string })?.code === "PGRST202"
        ? t("da.not_ready")
        : /admin/i.test(msg) ? msg
        : /fetch|network/i.test(msg) ? t("da.no_net")
        : t("da.failed"));
    }
  }

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setTyped(""); setError(""); }}
        className={big
          ? "am-press h-14 w-full rounded-control border-outline border-bad bg-bad-well font-ui text-control font-bold text-bad"
          : "self-start font-ui text-body-sm font-semibold text-bad underline decoration-transparent underline-offset-4 hover:decoration-current"}>
        {t("da.button")}
      </button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={t("da.title")}
        description={t("da.cant_undo")}
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>{t("da.keep")}</Button>
          <Button variant="danger" onClick={remove} disabled={busy || !ok(typed)}>
            {busy ? t("da.deleting") : t("da.delete")}
          </Button>
        </>}>
        <div className="flex flex-col gap-4">
          <p className="font-ui text-body-sm text-fg-2">
            {t("da.body")}
          </p>
          {error && <Alert tone="bad">{error}</Alert>}
          <Field label={t("da.type", { word: WORD })}>
            {(p) => <Input {...p} value={typed} onChange={e => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" />}
          </Field>
        </div>
      </Modal>
    </>
  );
}
