"use client";
// New project (handoff CU-NEW): one sheet, four answers, then straight into
// picking artists. Name is the only thing that's needed; everything else can
// wait and be added on the project page.
import { LocalDateInput } from "@/components/ui/LocalDateInput";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Sheet, cn } from "@/components/ui";
import { type ProjectKind } from "@/lib/projects";
import { useT } from "@/lib/i18n";
import { focusOnDesktop } from "@/lib/focus";

type Pick = { key: "exhibition" | "collection" | "event" | "cafe"; kind: ProjectKind };
const PICKS: Pick[] = [
  { key: "exhibition", kind: "exhibition" },
  { key: "collection", kind: "collection" },
  { key: "event", kind: "event" },
  { key: "cafe", kind: "exhibition" },
];

const base = "h-14 w-full rounded-control bg-surface px-4 font-ui text-body text-fg outline-none transition-colors focus:border-ink";
const field = base + " border-hair border-line";

export function NewProjectSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [pick, setPick] = useState<Pick>(PICKS[0]);
  const [place, setPlace] = useState("");
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError("");
    const id = setTimeout(() => focusOnDesktop(nameRef.current), 380);
    return () => clearTimeout(id);
  }, [open]);

  async function create() {
    if (!title.trim() || busy) { nameRef.current?.focus(); return; }
    setBusy(true); setError("");
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setBusy(false); return; }
    const { data, error: e } = await sb.from("projects").insert({
      owner_id: user.id, kind: pick.kind, title: title.trim(),
      place: place.trim() || null,
      starts_on: starts || null,
      ends_on: ends && (!starts || ends >= starts) ? ends : null,
      looking_for: pick.key === "cafe" ? { format: "cafe" } : {},
    }).select("id").single();
    if (e || !data) { setBusy(false); setError(t("pj.new_error")); return; }
    router.push(`/dashboard/artists?project=${data.id}`);
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("pj.new_title")}
      footer={
        <div className="flex w-full flex-col gap-3">
          <button type="button" onClick={create} disabled={busy}
            className="am-press inline-flex h-14 w-full items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-control font-bold text-on-mango shadow-hard-1 disabled:opacity-60">
            <Plus size={18} aria-hidden /> {busy ? t("pj.new_busy") : t("pj.new_cta")}
          </button>
          <p className="text-center font-ui text-body-sm text-fg-3">{t("pj.new_later")}</p>
        </div>
      }>
      <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); create(); }}>
        <label className="flex flex-col gap-1.5">
          <span className="px-1 font-ui text-label font-semibold text-fg-2">{t("pj.name")}</span>
          <input ref={nameRef} value={title} onChange={e => setTitle(e.target.value)} placeholder={t("pw.example_title")} maxLength={120}
            className={cn(base, "border-outline border-ink")} />
        </label>
        <div role="radiogroup" aria-label={t("pj.kind")} className="flex flex-wrap gap-2">
          {PICKS.map(k => (
            <button key={k.key} type="button" role="radio" aria-checked={pick.key === k.key} onClick={() => setPick(k)}
              className={cn("am-press h-11 rounded-pill border-hair px-4 font-ui text-body-sm font-semibold transition-colors",
                pick.key === k.key ? "border-ink bg-ink text-on-inverse" : "border-line bg-surface text-fg hover:border-ink")}>
              {t(`cu.kind.${k.key}` as Parameters<typeof t>[0])}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="px-1 font-ui text-label font-semibold text-fg-2">{t("pj.where")}</span>
          <input value={place} onChange={e => setPlace(e.target.value)} placeholder={t("pj.where_ph")} className={field} />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="px-1 font-ui text-label font-semibold text-fg-2">{t("pj.when")}</span>
          <div className="grid grid-cols-2 gap-2">
            <label className="relative">
              <span className="sr-only">{t("pj.opens")}</span>
              <LocalDateInput type="date" value={starts} onChange={e => setStarts(e.target.value)} aria-label={t("pj.opens")} className={field} />
            </label>
            <label className="relative">
              <span className="sr-only">{t("pj.closes")}</span>
              <LocalDateInput type="date" value={ends} min={starts || undefined} onChange={e => setEnds(e.target.value)} aria-label={t("pj.closes")} className={field} />
            </label>
          </div>
        </div>
        {error && <p role="alert" className="font-ui text-body-sm text-warn">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
