"use client";
// Adding and changing an open call. Used on Open calls (for admins) and in
// Admin › Open calls. The database checks that only admins can save.
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Chip, Field, Input, Modal, Select, Switch, Textarea } from "@/components/ui";
import { type CallDraft, type OpenCall, KINDS, REGIONS, draftOf, emptyDraft, rowOf } from "@/lib/open-calls";

// ── Adding and changing (admins only; the database checks too) ─────
export function CallEditor({ call, onClose, onSaved }: { call: OpenCall | null; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<CallDraft>(call ? draftOf(call) : emptyDraft());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CallDraft>(k: K, v: CallDraft[K]) => setD(x => ({ ...x, [k]: v }));

  async function save() {
    const r = rowOf(d);
    if ("error" in r) { setError(r.error); return; }
    setBusy(true); setError("");
    const sb = createClient();
    const res = call ? await sb.from("open_calls").update(r.row).eq("id", call.id) : await sb.from("open_calls").insert(r.row);
    setBusy(false);
    if (res.error) { setError(res.error.code === "42501" ? "Only the Artomango team can add open calls." : "That didn't save. Please check the fields and try again."); return; }
    onSaved();
  }
  async function remove() {
    if (!call) return;
    setBusy(true);
    await createClient().from("open_calls").delete().eq("id", call.id);
    setBusy(false);
    onSaved();
  }

  return (
    <Modal open onClose={onClose} size="lg" title={call ? "Change this open call" : "Add an open call"}
      description="Artists see it straight away, soonest deadline first. Keep it short; the link has the details."
      footer={
        <>
          {call && <Button variant="ghost" className="mr-auto text-bad" disabled={busy} onClick={remove}>Remove</Button>}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : call ? "Save" : "Add it"}</Button>
        </>
      }>
      <div className="flex flex-col gap-4">
        {error && <Alert tone="bad">{error}</Alert>}
        <Field label="Link to the call" hint="Where artists read the rules and apply.">{p => <Input {...p} type="url" inputMode="url" value={d.url} onChange={e => set("url", e.target.value)} placeholder="https://" />}</Field>
        <Field label="Title">{p => <Input {...p} maxLength={140} value={d.title} onChange={e => set("title", e.target.value)} placeholder="Young painters' prize 2027" />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Who runs it">{p => <Input {...p} maxLength={120} value={d.organizer} onChange={e => set("organizer", e.target.value)} placeholder="Gallery, foundation or city" />}</Field>
          <Field label="Deadline">{p => <Input {...p} type="date" value={d.deadline} onChange={e => set("deadline", e.target.value)} />}</Field>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-ui text-label font-semibold text-fg">What it is</legend>
          <div className="flex flex-wrap gap-2">{KINDS.map(k => <Chip key={k.key} selected={d.kind === k.key} onClick={() => set("kind", k.key)}>{k.name}</Chip>)}</div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Where" hint="Prague and Czechia show under the near-you filter.">
            {p => <Select {...p} value={d.region} onChange={e => set("region", e.target.value as CallDraft["region"])}>{REGIONS.map(r => <option key={r.key} value={r.key}>{r.name}</option>)}</Select>}
          </Field>
          <Field label="Place" hint="Optional. A city or venue.">{p => <Input {...p} maxLength={120} value={d.place} onChange={e => set("place", e.target.value)} placeholder="Brno, DOX, Vienna" />}</Field>
        </div>
        <Field label="In a few lines" hint="Who can apply and what they get.">{p => <Textarea {...p} rows={3} maxLength={600} value={d.summary} onChange={e => set("summary", e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What artists get" hint="Optional.">{p => <Input {...p} maxLength={80} value={d.award} onChange={e => set("award", e.target.value)} placeholder="€5,000 and a solo show" />}</Field>
          <Field label="Fee" hint="Optional.">{p => <Input {...p} maxLength={60} value={d.fee} onChange={e => set("fee", e.target.value)} placeholder="Free to apply" />}</Field>
        </div>
        <div className="flex items-center justify-between gap-4 border-t-hair border-line pt-4">
          <span className="flex flex-col">
            <span className="font-ui text-label font-semibold text-fg">Show to artists</span>
            <span className="font-ui text-caption text-fg-3">Switch off to keep it as a draft.</span>
          </span>
          <Switch checked={d.published} onChange={v => set("published", v)} label="Show to artists" />
        </div>
      </div>
    </Modal>
  );
}
