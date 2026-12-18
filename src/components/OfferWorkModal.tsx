"use client";
// Offer or request works, in one sheet.
//   offer:   an artist picks 1 to 6 of their works for a venue.
//   request: a venue picks 1 to 6 of an artist's available works.
// Either way it starts a deal (see lib/deals.ts) and adds the works to the
// two people's chat as cards and as plain lines with links. If deals
// aren't set up in the database yet, it still sends the message.
import { isOnlyMe } from "@/lib/visibility";
import { WallTerms } from "@/components/places/WallTerms";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ImageOff, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, ButtonLink, Field, NeverEmpty, Select, Sheet, Skeleton, Textarea, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { type PlaceArtwork, isSold, missingForWall, needText, wallReady, workLine } from "@/lib/places";
import { type Deal, type DealTerms, chatLine, dealLink, workLines } from "@/lib/deals";
import { useJourney } from "@/components/journey/JourneyProvider";
import { type Project, PROJECT_COLS, inviteNote, isCuratorRole, termsOf } from "@/lib/projects";
import { track } from "@/lib/analytics";
import { insertOnce, newId } from "@/lib/once";

// Up to 6 (the database allows 6): a set of bowls or a series of prints is
// more than 3 pieces (round 2 testers). Only 3 come pre-picked.
const MAX = 6;
const PREPICK = 3;

export type OfferTarget = {
  recipientId: string;
  name: string;
  avatar?: string | null;
  /** What they posted, if anything: shown with the message. */
  contextId?: string;
  contextTitle?: string;
  contextLabel?: string;
  /** offer (artist to venue, the default) or request (venue to artist). */
  mode?: "offer" | "request";
  /** The venue's wall post this is for, if any. */
  poolRequestId?: string | null;
  /** A curator's project this invitation is for (lib/projects). */
  projectId?: string | null;
  terms?: DealTerms | null;
};

type WallPost = { id: string; title: string; details?: DealTerms | null };

type Props = {
  open: boolean;
  onClose: () => void;
  target: OfferTarget | null;
  /** Works to tick when the sheet opens. */
  preselect?: string[];
  /** Opened from a place's sheet: take its place instead of sliding up again. */
  morph?: boolean;
};

export function OfferWorkModal({ open, onClose, target, preselect = [], morph = false }: Props) {
  const [works, setWorks] = useState<PlaceArtwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  // One id for this offer: a retry after a dropped connection can't make two deals.
  const dealId = useRef(newId());
  const [error, setError] = useState("");
  const [me, setMe] = useState<{ id: string; name: string } | null>(null);
  const [posts, setPosts] = useState<WallPost[]>([]);
  const [postId, setPostId] = useState<string>("");
  const [autoPicked, setAutoPicked] = useState(false);
  // Curators invite artists into one of their projects.
  const [curator, setCurator] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>("");
  const [noteTouched, setNoteTouched] = useState(false);
  const request = target?.mode === "request";
  const { toast, celebrate } = useJourney();
  const { t, locale } = useT();

  useEffect(() => { if (open) dealId.current = newId(); }, [open, target?.recipientId]);

  // "this work" or "these works", following what is picked, until they edit the note.
  const noteFor = (n: number) => !target ? "" : t(
    request ? (n === 1 ? "offer.note_request_one" : "offer.note_request") : (n === 1 ? "offer.note_offer_one" : "offer.note_offer"),
    { name: request ? (target.name || "").trim().split(/\s+/)[0] || target.name : target.name });
  useEffect(() => {
    if (!open || !target || noteTouched || curator || target.projectId) return;
    setNote(noteFor(picked.length));
  }, [picked.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || !target) return;
    setError(""); setSending(false); setNoteTouched(false); setCurator(false); setProjects([]);
    setPostId(target.poolRequestId || "");
    setNote(noteFor(picked.length));
    setLoading(true);
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoading(false); return; }
      const { data: prof } = await sb.from("profiles").select("full_name, role").eq("id", user.id).single();
      setMe({ id: user.id, name: prof?.full_name || "" });
      let chosenProject: Project | null = null;
      if (request && isCuratorRole(prof?.role)) {
        setCurator(true);
        const { data: pj } = await sb.from("projects").select(PROJECT_COLS).eq("owner_id", user.id).eq("status", "active").order("created_at", { ascending: false });
        const list = (pj || []) as Project[];
        setProjects(list);
        chosenProject = list.find(x => x.id === target.projectId) || list[0] || null;
        setProjectId(chosenProject?.id || "");
      }
      // An artist offering works to a curator's project (open, or invited).
      if (!request && target.projectId) {
        const { data: pj } = await sb.from("projects").select(PROJECT_COLS).eq("id", target.projectId).maybeSingle();
        if (pj) {
          setProjects([pj as Project]); setProjectId(pj.id);
          const first = (target.name || "").trim().split(/\s+/)[0] || "there";
          setNote(`Hi ${first}, I'd love to be part of ${pj.title}. Here are a few works that could fit. Happy to send more photos.`);
        }
      }
      const owner = request ? target.recipientId : user.id;
      const { data } = await sb.from("artworks").select("*").eq("user_id", owner).order("created_at", { ascending: false });
      let list = ((data || []) as PlaceArtwork[]).filter(a => !isSold(a));
      // A venue only sees works with a photo, and ones open to a wall first.
      if (request) list = list.filter(a => a.images?.length && !isOnlyMe(a as { visibility_online?: string | null }));
      if (request && !isCuratorRole(prof?.role)) {
        const { data: mine } = await sb.from("pool_requests").select("id,title,details").eq("user_id", user.id)
          .eq("request_type", "walls").eq("status", "open").order("created_at", { ascending: false });
        setPosts((mine || []) as WallPost[]);
        if (!target.poolRequestId && mine?.length) setPostId(mine[0].id);
      }
      // Open to a wall first, then ready ones, then the rest.
      const rank = (a: PlaceArtwork) => (a.wall_terms ? 0 : 2) + (wallReady(a) ? 0 : 1);
      list.sort((a, b) => rank(a) - rank(b));
      setWorks(list);
      const ids = new Set(list.map(a => a.id));
      const chosen = preselect.filter(id => ids.has(id)).slice(0, MAX);
      // Nothing chosen yet: pick the works that are open to a wall and ready,
      // so most offers are one tap.
      const auto = !request && chosen.length === 0
        ? list.filter(a => a.wall_terms && wallReady(a)).slice(0, PREPICK).map(a => a.id)
        : [];
      setPicked(chosen.length ? chosen : auto);
      setAutoPicked(auto.length > 0);
      const firstPick = list.find(a => a.id === (chosen[0] || auto[0]));
      if (chosenProject) setNote(inviteNote(chosenProject, target.name, firstPick?.title, locale));
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target?.recipientId]);

  function pickProject(id: string) {
    setProjectId(id);
    const p = projects.find(x => x.id === id);
    if (p && !noteTouched && target) setNote(inviteNote(p, target.name, works.find(w => w.id === picked[0])?.title, locale));
  }

  function toggle(id: string) {
    setPicked(p => p.includes(id) ? p.filter(x => x !== id) : p.length >= MAX ? p : [...p, id]);
  }

  async function send() {
    if (!target || !me || sending) return;
    const chosen = picked.map(id => works.find(w => w.id === id)).filter(Boolean) as PlaceArtwork[];
    if (!chosen.length) { setError(t("offer.pick_one")); return; }
    setSending(true); setError("");
    const sb = createClient();
    const origin = window.location.origin;
    const post = posts.find(p => p.id === postId);
    const project = (curator || !request) && projectId ? projects.find(p => p.id === projectId) || null : null;
    const poolRequestId = request ? postId || null : target.poolRequestId || null;
    const title = project?.title || target.contextTitle || post?.title || (chosen.length === 1 ? t("offer.title_one") : t("offer.title_many", { n: chosen.length }));
    const meta = {
      title, label: project ? t("offer.label_project") : request ? t("offer.label_request") : t("offer.label_offer"),
      image: chosen[0].images?.[0] || null,
      subtitle: chosen.map(w => w.title).join(", "),
      works: chosen.map(w => ({ id: w.id, title: w.title, image: w.images?.[0] || null, line: workLine(w) })),
    };

    // 1. The deal.
    const { data: deal, error: dealErr } = await insertOnce<Deal>(sb, "deals", {
      id: dealId.current,
      artist_id: request ? target.recipientId : me.id,
      venue_id: request ? me.id : target.recipientId,
      started_by: me.id,
      pool_request_id: project ? null : poolRequestId,
      ...(project ? { project_id: project.id } : {}),
      artwork_ids: chosen.map(w => w.id),
      note: note.trim() || null,
      terms: (project ? termsOf(project) : request ? post?.details : target.terms) || null,
    });
    // Only fall back to a plain message when deals don't exist in the
    // database at all. A dropped connection or a refusal is shown, so the
    // person can try again with the same offer.
    const noDeals = dealErr && (dealErr.code === "42P01" || dealErr.code === "PGRST205");
    if (!deal && !noDeals) {
      setSending(false);
      setError(dealErr?.hint === "rate_limited" ? dealErr.message
        : dealErr?.hint === "blocked" ? t("offer.blocked")
        : t("add.err_offline"));
      return;
    }

    // 2. The message, with a link to the deal when there is one.
    const body = `${note.trim()}\n\n${workLines(chosen, origin)}${deal ? `\n\n${request ? t("offer.answer_here") : t("offer.see_offer")}: ${origin}${dealLink(deal.id)}` : ""}`;
    let convo: string | null = null;
    if (deal) {
      convo = await chatLine(sb, deal, me.id, body, { ...meta, deal_id: deal.id });
    } else {
      const res = await fetch("/api/conversations", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_id: target.recipientId, context_type: "collab", context_id: target.contextId || null, context_title: title, context_meta: meta, initial_message: body }),
      }).catch(() => null);
      const json = res && res.ok ? await res.json().catch(() => ({})) : null;
      convo = json?.conversation_id ?? null;
    }
    setSending(false);
    if (!deal && convo === null) { setError(t("common.send_failed")); return; }
    track("offer_sent", { kind: project ? "project" : request ? "request" : "offer", works: chosen.length });
    // Say what happens next, and celebrate the very first one.
    const n = chosen.length;
    const href = deal ? dealLink(deal.id) : convo ? `/dashboard/inbox?c=${convo}` : "/dashboard/inbox";
    const { count: started } = await sb.from("deals").select("id", { count: "exact", head: true }).eq("started_by", me.id);
    const shown = await celebrate(request ? "first_request" : "first_offer", request ? {
      title: t("offer.first_request"),
      body: t("offer.first_request_body", { name: target.name }),
      image: chosen[0].images?.[0] || null,
      primary: { label: t("offer.see_in_deals"), href },
    } : {
      title: t("offer.first_offer"),
      body: t("offer.first_offer_body", { name: target.name }),
      image: chosen[0].images?.[0] || null,
      primary: { label: t("offer.see_in_deals"), href },
    }, (started ?? 1) <= 1);
    if (shown) { onClose(); return; }
    toast({
      title: project ? t("offer.invited_to", { name: target.name, project: project.title }) : t("offer.sent_to", { name: target.name }),
      body: request ? t("offer.sent_body_request") : t("offer.sent_body"),
      action: { label: deal ? t("offer.see_in_deals") : t("offer.open_chat"), href },
    });
    onClose();
  }

  if (!target) return null;
  const name = target.name;
  const first = request ? (name || "").trim().split(/\s+/)[0] || name : name;
  const title = curator ? t("offer.invite_title", { name }) : !request && projects[0] ? t("offer.project_title", { title: projects[0].title })
    : request ? t("offer.request_title", { name }) : t("offer.title");
  const sub = curator || request ? (target.contextTitle ? t("offer.for", { title: target.contextTitle }) : undefined)
    : [t("offer.to", { name }), autoPicked && !loading ? t("offer.picked_for_you") : target.contextTitle ? t("offer.for", { title: target.contextTitle }) : ""].filter(Boolean).join(" · ");
  const pickedWorks = picked.map(id => works.find(w => w.id === id)).filter(Boolean) as PlaceArtwork[];
  const gaps = request ? [] : pickedWorks.map(w => ({ w, missing: missingForWall(w) })).filter(x => x.missing.length);

  return (
    <Sheet open={open} onClose={onClose} title={title} description={sub} enter={morph ? "morph" : "slide"}
      footer={works.length > 0 || loading ? (
        <Button variant="primary" onClick={send} disabled={sending || !picked.length || (curator && !projectId)}
          className="am-press h-14 w-full text-body shadow-hard-2">
          <Send size={18} aria-hidden />
          {sending ? t("offer.sending") : request ? t("offer.send_request") : curator ? t("offer.send_invite") : t("offer.send")}
          {picked.length > 1 && <span className="tabular-nums opacity-70">· {picked.length}</span>}
        </Button>
      ) : undefined}>
      <div className="flex flex-col gap-5">
        {error && <Alert tone="bad">{error}</Alert>}

        {loading ? (
          <div className="flex gap-3 overflow-hidden">{[0, 1, 2].map(i => <Skeleton key={i} className="aspect-[4/5] w-[132px] shrink-0 rounded-card" />)}</div>
        ) : works.length === 0 ? (
          request ? (
            <NeverEmpty title={t("offer.none_request", { name })} body={t("offer.none_request_body")}
              action={<ButtonLink variant="secondary" href="/dashboard/inbox">{t("offer.write_instead")}</ButtonLink>} />
          ) : (
            <NeverEmpty title={t("offer.none")} body={t("offer.none_body")}
              action={<ButtonLink variant="primary" href="/dashboard/artworks/new">{t("offer.add_work")}</ButtonLink>} />
          )
        ) : (
          <div className="flex flex-col gap-2">
            {/* One row of works you swipe through: the sheet stays short and the button stays in reach. */}
            <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 pt-1 [scrollbar-width:none] lg:-mx-6 lg:px-6 [&::-webkit-scrollbar]:hidden">
              {works.map(w => {
                const on = picked.includes(w.id);
                return (
                  <li key={w.id} className="shrink-0 snap-start">
                    <button type="button" onClick={() => toggle(w.id)} aria-pressed={on} aria-label={w.title}
                      disabled={!on && picked.length >= MAX}
                      className={cn(
                        "am-press relative flex w-[132px] flex-col overflow-hidden rounded-card border-outline bg-surface text-left transition-shadow duration-fast disabled:opacity-40",
                        on ? "border-ink shadow-hard-2" : "border-line",
                      )}>
                      <span className="relative block aspect-square bg-sunken">
                        {w.images?.[0]
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img loading="lazy" decoding="async" src={w.images[0]} alt="" className="absolute inset-0 h-full w-full object-contain" />
                          : <ImageOff size={22} aria-hidden className="absolute inset-0 m-auto text-fg-3" />}
                        {on && (
                          <span aria-hidden className="am-pop absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-pill border-outline border-ink bg-mango text-on-mango">
                            <Check size={14} strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <span className="truncate border-t-outline border-ink px-2.5 py-2 font-ui text-body-sm font-semibold text-fg">{w.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <span className="font-ui text-caption tabular-nums text-fg-3">
              {t("offer.count", { n: picked.length, max: MAX })}
              {gaps.length > 0 && <> · {gaps.map(g => t("offer.needs", { title: g.w.title, what: needText(g.missing, t, locale) })).join(" · ")}</>}
            </span>
          </div>
        )}

        {curator && projects.length === 0 && !loading && (
          <Alert tone="info">{t("offer.start_project")} <Link href="/dashboard/projects?sheet=new" className="font-semibold underline underline-offset-2">{t("offer.start_project_link")}</Link></Alert>
        )}
        {curator && projects.length > 0 && (
          <Field label={t("offer.which_project")}>
            {p => (
              <Select {...p} value={projectId} onChange={e => pickProject(e.target.value)}>
                {projects.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
              </Select>
            )}
          </Field>
        )}

        {request && !curator && posts.length > 0 && (
          <Field label={t("offer.which_wall")}>
            {p => (
              <Select {...p} value={postId} onChange={e => setPostId(e.target.value)}>
                {posts.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
                <option value="">{t("offer.no_post")}</option>
              </Select>
            )}
          </Field>
        )}

        {(works.length > 0 || loading) && (
          <Field label={t("offer.note")}>
            {p => <Textarea {...p} rows={3} value={note} onChange={e => { setNote(e.target.value); setNoteTouched(true); }} />}
          </Field>
        )}
        {(works.length > 0 || loading) && <p className="-mt-2 font-ui text-caption text-fg-3">{t("offer.sees", { name: first })}</p>}
        {/* An artist offering to a wall: the plain terms, folded (Dec 2026 tester fixes). */}
        {!request && !curator && (target.poolRequestId || target.terms) && works.length > 0 && <WallTerms terms={target.terms} />}
      </div>
    </Sheet>
  );
}
