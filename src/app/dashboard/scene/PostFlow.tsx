"use client";
// Posting to the Scene, one question at a time.
//
// Artists and venues want different things, so each sees only their own
// four choices. Every choice says in one line what it's for, asks one
// question per screen, fills in what we already know (city, venue
// address, how works are offered), writes the title for you, and ends
// on a preview of the card exactly as it will look in the feed, with
// one line on who will see it.
//
// Saving uses the tables that already hold each kind of post, so the
// feed, map, Looking for art and Find artists pick it up as they are.
// Editing an existing post still uses the one-screen Composer.
import { parseDecimal, typedDecimal } from "@/lib/format";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Brush, CalendarDays, Coins, Frame, Handshake, ImagePlus, Megaphone, Store, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useJourney } from "@/components/journey/JourneyProvider";
import PlacesAutocomplete from "@/components/PlacesAutocomplete";
import { Alert, Button, Chip, Input, Modal, Switch, Textarea, cn } from "@/components/ui";
import { type FeedItem, type Kind, SHOW_TYPES, isVenueRole, wallTermsLine } from "./feed";
import { SceneCard } from "./SceneCard";
import { type PlaceArtwork, type WallTerms, cityOf, isSold } from "@/lib/places";
import { IMAGE_CACHE_SECONDS, prepareImage } from "@/lib/image";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

export type PostKind = "show" | "place" | "collab" | "commission" | "walls" | "opencall" | "buying";

type ChoiceDef = { key: PostKind; title: MessageKey; desc: MessageKey; icon: typeof Store };

const ARTIST_CHOICES: ChoiceDef[] = [
  { key: "show", title: "pfl.a_show", desc: "pfl.a_show_d", icon: CalendarDays },
  { key: "place", title: "pfl.a_place", desc: "pfl.a_place_d", icon: Frame },
  { key: "collab", title: "pfl.a_collab", desc: "pfl.a_collab_d", icon: Handshake },
  { key: "commission", title: "pfl.a_comm", desc: "pfl.a_comm_d", icon: Brush },
];
const VENUE_CHOICES: ChoiceDef[] = [
  { key: "walls", title: "pfl.v_walls", desc: "pfl.v_walls_d", icon: Store },
  { key: "show", title: "pfl.v_show", desc: "pfl.v_show_d", icon: CalendarDays },
  { key: "opencall", title: "pfl.v_call", desc: "pfl.v_call_d", icon: Megaphone },
  { key: "buying", title: "pfl.v_buy", desc: "pfl.v_buy_d", icon: Coins },
];

const KIND_OF: Record<PostKind, Kind> = {
  show: "show", place: "collab", collab: "collab", commission: "collab", walls: "opportunity", opencall: "opportunity", buying: "opportunity",
};
const LABEL_OF: Record<PostKind, MessageKey> = {
  show: "pfl.l_show", place: "pfl.l_place", collab: "pfl.l_collab", commission: "pfl.l_commission",
  walls: "pfl.l_walls", opencall: "pfl.l_opencall", buying: "pfl.l_buying",
};

type Step =
  | "showType" | "title" | "when" | "where" | "image" | "note"
  | "works" | "terms"
  | "partner" | "idea"
  | "makes" | "priceFrom"
  | "space" | "wall" | "duration" | "selling"
  | "callFor" | "applyBy" | "howMany" | "howApply"
  | "buyWhat" | "budget"
  | "preview";

const STEPS: Record<PostKind, Step[]> = {
  show: ["showType", "title", "when", "where", "image", "note", "preview"],
  place: ["works", "where", "terms", "note", "preview"],
  collab: ["partner", "idea", "where", "image", "preview"],
  commission: ["makes", "priceFrom", "image", "preview"],
  walls: ["space", "where", "wall", "duration", "selling", "note", "preview"],
  opencall: ["callFor", "applyBy", "howMany", "howApply", "image", "note", "preview"],
  buying: ["buyWhat", "budget", "note", "preview"],
};

const PARTNERS: MessageKey[] = ["pfl.p_painter", "pfl.p_photo", "pfl.p_music", "pfl.p_writer", "pfl.p_designer", "pfl.p_print", "pfl.p_any"];
const CALL_FOR: MessageKey[] = ["pfl.c_group", "pfl.c_solo", "pfl.c_res", "pfl.c_event"];
const DURATIONS: MessageKey[] = ["pfl.d_1", "pfl.d_2", "pfl.d_3", "pfl.d_on"];
const BUY_WHAT: MessageKey[] = ["pfl.b_paint", "pfl.b_prints", "pfl.b_photo", "pfl.b_small", "pfl.b_sculpt"];

type Answers = {
  title: string; titleTouched: boolean;
  showType: string; start: string; end: string;
  where: string; lat: number | null; lng: number | null; online: boolean; link: string;
  images: string[]; note: string;
  works: string[]; terms: WallTerms;
  partner: string; idea: string;
  makes: string; priceFrom: string;
  wall: string; duration: string; sells: boolean; commission: string;
  callFor: string; applyBy: string; howMany: string; applyLink: string;
  buyWhat: string; budget: string;
};

const EMPTY: Answers = {
  title: "", titleTouched: false, showType: "exhibition", start: "", end: "",
  where: "", lat: null, lng: null, online: false, link: "", images: [], note: "",
  works: [], terms: "either", partner: "", idea: "", makes: "", priceFrom: "",
  wall: "", duration: "", sells: true, commission: "", callFor: "", applyBy: "", howMany: "", applyLink: "",
  buyWhat: "", budget: "",
};

type Me = { id: string; full_name?: string; avatar_url?: string; role?: string; location?: string; username?: string };

type Props = {
  open: boolean;
  onClose: () => void;
  onPosted: () => void;
  /** Open straight on one kind, e.g. "walls" from Find artists. */
  start?: PostKind | null;
};

export function PostFlow({ open, onClose, onPosted, start }: Props) {
  const { toast, celebrate } = useJourney();
  const { t, locale } = useT();
  const partners = PARTNERS.map(k => t(k)), callFor = CALL_FOR.map(k => t(k)), durations = DURATIONS.map(k => t(k)), buyWhat = BUY_WHAT.map(k => t(k));
  const showTypes = SHOW_TYPES.map(s => ({ key: s.key, label: t(`st.${s.key}` as MessageKey) }));
  const [me, setMe] = useState<Me | null>(null);
  const [works, setWorks] = useState<PlaceArtwork[]>([]);
  const [kind, setKind] = useState<PostKind | null>(null);
  const [at, setAt] = useState(0);
  const [a, setA] = useState<Answers>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const venue = isVenueRole(me?.role);
  const name = me?.full_name || (venue ? t("pfl.our_venue") : t("pfl.me"));
  const first = (me?.full_name || "").split(" ")[0] || t("pfl.an_artist");
  const city = cityOf(me?.location);

  useEffect(() => {
    if (!open) return;
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const [{ data: prof }, { data: ws }] = await Promise.all([
        sb.from("profiles").select("id, full_name, avatar_url, role, location, username").eq("id", user.id).single(),
        sb.from("artworks").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      ]);
      setMe(prof ? { ...prof, id: user.id } : { id: user.id });
      setWorks(((ws || []) as PlaceArtwork[]).filter(w => !isSold(w) && w.status !== "archived" && w.images?.length));
    });
  }, [open]);

  // Fresh start every time the sheet opens; venue's own address is the default place.
  useEffect(() => {
    if (!open) return;
    setKind(start || null); setAt(0); setError(""); setSaving(false);
    setA(EMPTY);
  }, [open, start]);

  useEffect(() => {
    if (!open || !me) return;
    setA(p => (p.where ? p : { ...p, where: venue ? me.location || "" : city }));
  }, [open, me, venue, city]);

  // Works open to a wall come first and are ticked; their terms set the default.
  useEffect(() => {
    if (kind !== "place" || !works.length) return;
    const open_ = works.filter(w => w.wall_terms);
    setA(p => p.works.length ? p : {
      ...p,
      works: open_.slice(0, 6).map(w => w.id),
      terms: (open_[0]?.wall_terms as WallTerms) || "either",
    });
  }, [kind, works]);

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA(p => ({ ...p, [k]: v }));
  const steps = kind ? STEPS[kind] : [];
  const step = steps[at];
  const sortedWorks = useMemo(() => [...works].sort((x, y) => Number(!!y.wall_terms) - Number(!!x.wall_terms)), [works]);

  // ── The title we write for you ──
  const autoTitle = useMemo(() => {
    const where = cityOf(a.where) || city;
    switch (kind) {
      case "show": return "";
      case "place": return t("pfl.t_place", { name: first, where: where ? t("pfl.t_in", { city: where }) : "" });
      case "collab": return a.partner ? t("pfl.t_collab", { who: a.partner.toLowerCase() }) : t("pfl.t_collab_any");
      case "commission": return a.makes ? t("pfl.t_comm", { what: a.makes }) : t("pfl.t_comm_any");
      case "walls": return t("pfl.t_walls", { name });
      case "opencall": return t("pfl.t_call", { what: (a.callFor || t("pfl.t_call_any")).toLowerCase(), name });
      case "buying": return t("pfl.t_buy", { name, what: (a.buyWhat || t("pfl.t_buy_any")).toLowerCase() });
      default: return "";
    }
  }, [kind, a.where, a.partner, a.makes, a.callFor, a.buyWhat, city, first, name, t]);
  const title = a.titleTouched || kind === "show" ? a.title : autoTitle;

  // ── Navigation ──
  const canNext = (): boolean => {
    switch (step) {
      case "title": return !!a.title.trim();
      case "when": return !!a.start && (!a.end || a.end >= a.start);
      case "works": return a.works.length > 0;
      case "partner": return !!a.partner.trim();
      case "idea": return !!a.idea.trim();
      case "makes": return !!a.makes.trim();
      case "callFor": return !!a.callFor.trim();
      case "buyWhat": return !!a.buyWhat.trim();
      case "preview": return !!title.trim();
      default: return true;
    }
  };
  const OPTIONAL: Step[] = ["image", "note", "priceFrom", "space", "wall", "duration", "howMany", "budget", "applyBy"];
  const next = () => { setError(""); setAt(i => Math.min(i + 1, steps.length - 1)); };
  const back = () => { setError(""); if (at === 0) { if (!start) setKind(null); } else setAt(i => i - 1); };

  // ── Images ──
  async function upload(files: FileList | null) {
    if (!files?.length || !me) return;
    setUploading(true); setError("");
    const sb = createClient();
    const added: string[] = [];
    const picked = Array.from(files).slice(0, 6 - a.images.length);
    for (let i = 0; i < picked.length; i++) {
      const f = await prepareImage(picked[i]);
      const path = `${me.id}/scene/${Date.now()}-${i}.${f.name.split(".").pop() || "jpg"}`;
      const { error: e } = await sb.storage.from("artworks").upload(path, f, { upsert: true, contentType: f.type, cacheControl: IMAGE_CACHE_SECONDS });
      if (e) { setError(t("pfl.upload_failed")); continue; }
      added.push(sb.storage.from("artworks").getPublicUrl(path).data.publicUrl);
    }
    setA(p => ({ ...p, images: [...p.images, ...added].slice(0, 6) }));
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  // ── Build the post (used for the preview and for saving) ──
  const chosenWorks = works.filter(w => a.works.includes(w.id));
  const images = kind === "place" ? chosenWorks.map(w => w.images![0]) : a.images;
  const details = kind === "walls"
    ? { wall: a.wall.trim() || undefined, duration: a.duration.trim() || undefined, sells: a.sells, commission: a.sells && a.commission ? parseDecimal(a.commission) : null }
    : kind === "place" ? { works: a.works, terms: a.terms } : null;
  const description = (() => {
    switch (kind) {
      case "collab": return a.idea.trim();
      case "commission": return [a.note.trim()].filter(Boolean).join("\n\n") || null;
      case "opencall": return [a.note.trim(), a.applyLink.trim() ? "" : t("pfl.apply_msg")].filter(Boolean).join("\n\n");
      case "buying": return [a.budget.trim() ? t("pfl.budget", { b: a.budget.trim() }) : "", a.note.trim()].filter(Boolean).join("\n\n") || null;
      case "place": return [chosenWorks.length ? t("pfl.works_list", { list: chosenWorks.map(w => w.title).join(", ") }) : "", a.note.trim()].filter(Boolean).join("\n\n");
      default: return a.note.trim() || null;
    }
  })();
  const where = a.online ? null : a.where.trim() || null;

  const previewItem: FeedItem | null = kind && me ? {
    key: "preview", source: kind === "show" ? "show" : ["place", "walls", "buying"].includes(kind) ? "pool" : "scene",
    id: "preview", userId: me.id, kind: KIND_OF[kind],
    typeLabel: kind === "show" ? showTypes.find(s => s.key === a.showType)?.label || t("st.exhibition") : t(LABEL_OF[kind]),
    title: title || t("pfl.untitled"), description, images, where, online: a.online, link: a.link || a.applyLink || null,
    start: a.start || null, end: a.end || null, deadline: a.applyBy || null,
    price: kind === "commission" ? a.priceFrom.trim() || null : null, lat: a.lat, lng: a.lng,
    createdAt: new Date().toISOString(), poster: me, raw: { request_type: kind, details, is_public: true, status: "open" },
  } : null;

  const whoSees = (() => {
    const c = cityOf(a.where) || city;
    const w = c ? t("pfl.w_in", { city: c }) : "";
    switch (kind) {
      case "show": return a.online ? t("pfl.w_show_online") : t("pfl.w_show");
      case "place": return t("pfl.w_place", { where: w });
      case "collab": case "commission": return t("pfl.w_show_online");
      case "walls": return t("pfl.w_walls", { where: w });
      case "opencall": return t("pfl.w_call");
      case "buying": return t("pfl.w_buy", { where: w });
      default: return "";
    }
  })();

  async function post() {
    if (!kind || !me) return;
    setSaving(true); setError("");
    const sb = createClient();
    const now = new Date().toISOString();
    const tt = title.trim();
    let res: { error: unknown };

    if (kind === "show") {
      const today = now.slice(0, 10);
      const status = a.end && a.end < today ? "past" : a.start && a.start <= today ? "current" : "upcoming";
      res = await sb.from("exhibitions").insert({
        user_id: me.id, title: tt, description, event_type: a.showType, start_date: a.start || null, end_date: a.end || null,
        venue: where, location_name: where, lat: a.online ? null : a.lat, lng: a.online ? null : a.lng,
        is_online: a.online, online_url: a.online ? a.link.trim() || null : null,
        cover_image: a.images[0] || null, is_public: true, status, updated_at: now,
      });
    } else if (kind === "place" || kind === "walls" || kind === "buying") {
      const requestType = kind === "walls" ? "walls" : kind === "buying" ? "buying" : a.terms === "loan" ? "lend" : "showcase";
      res = await sb.from("pool_requests").insert({
        user_id: me.id, title: tt, description, request_type: requestType,
        poster_type: venue ? "venue" : "artist", poster_role: venue ? "venue" : "artist",
        location: where, location_name: where, lat: a.lat, lng: a.lng, deadline: null,
        cover_image: images[0] || null, images, details, status: "open", updated_at: now,
      });
    } else {
      const postType = kind === "opencall" ? "opencall" : kind;
      res = await sb.from("scene_posts").insert({
        user_id: me.id, post_type: postType, title: tt, description, location: where, is_online: a.online,
        start_date: null, end_date: null, deadline: kind === "opencall" ? a.applyBy || null : null,
        cover_image: a.images[0] || null, images: a.images,
        price_from: kind === "commission" ? a.priceFrom.trim() || null : null,
        num_artists: kind === "opencall" && a.howMany ? parseInt(a.howMany, 10) || null : null,
        submission_link: a.applyLink.trim() || a.link.trim() || null,
        is_public: true, status: "active", from_calendar: false, updated_at: now,
      });
    }

    setSaving(false);
    if (res.error) { setError(t("pfl.post_failed")); return; }
    track("posted", { kind });
    if (kind === "walls") track("wall_request_posted");
    onPosted();
    onClose();
    // Say who sees it, and celebrate a venue's first walls.
    let shown = false;
    if (kind === "walls") {
      const { count } = await sb.from("pool_requests").select("id", { count: "exact", head: true }).eq("user_id", me.id).eq("request_type", "walls");
      shown = await celebrate("first_post", {
        title: t("pfl.walls_posted"),
        body: t("pfl.walls_body", { who: whoSees }),
        primary: { label: t("pfl.browse"), href: "/dashboard/artists" },
      }, (count ?? 1) <= 1);
    }
    if (!shown) toast({ title: t("pfl.posted"), body: whoSees });
  }

  // ── Screens ──
  const choices = venue ? VENUE_CHOICES : ARTIST_CHOICES;
  const def = kind ? (venue ? VENUE_CHOICES : ARTIST_CHOICES).find(c => c.key === kind) || [...ARTIST_CHOICES, ...VENUE_CHOICES].find(c => c.key === kind) : null;

  let q = ""; let hint = ""; let body: React.ReactNode = null;
  const photoPicker = (label: string) => (
    <div className="flex flex-wrap gap-2">
      {a.images.map(src => (
        <div key={src} className="relative h-24 w-24 overflow-hidden rounded-control border-hair border-line bg-sunken">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="h-full w-full object-cover" />
          <button type="button" aria-label={t("pfl.remove_photo")} onClick={() => set("images", a.images.filter(s => s !== src))}
            className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-pill border-outline border-ink bg-surface hover:bg-sunken">
            <X size={12} aria-hidden />
          </button>
        </div>
      ))}
      {a.images.length < 6 && (
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
          className={cn("flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-control border-hair border-dashed border-line-strong font-ui text-caption text-fg-3 hover:border-ink hover:text-fg", uploading && "opacity-60")}>
          <ImagePlus size={20} aria-hidden /> {uploading ? t("pfl.uploading") : label}
        </button>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => upload(e.target.files)} />
    </div>
  );
  const chips = (list: string[], value: string, onPick: (v: string) => void) => (
    <div className="flex flex-wrap gap-2">{list.map(v => <Chip key={v} selected={value === v} onClick={() => onPick(v)}>{v}</Chip>)}</div>
  );
  const placeField = (
    <div className="flex flex-col gap-3">
      {kind !== "walls" && kind !== "place" && (
        <div className="flex items-center justify-between gap-4">
          <span className="font-ui text-body-sm font-semibold text-fg">{t("pfl.online_q")}</span>
          <Switch checked={a.online} onChange={v => set("online", v)} label={t("pfl.online_q")} />
        </div>
      )}
      {a.online ? (
        <Input value={a.link} type="url" placeholder={t("pfl.link_ph")} onChange={e => set("link", e.target.value)} aria-label={t("pfl.link_aria")} />
      ) : (
        <PlacesAutocomplete value={a.where} placeholder={kind === "place" ? t("pfl.city_ph") : t("pfl.venue_ph")}
          onChange={(r, raw) => setA(p => ({ ...p, where: r?.name || raw, lat: r?.lat ?? null, lng: r?.lng ?? null }))} />
      )}
    </div>
  );

  switch (step) {
    case "showType": q = t("pfl.q_type"); body = chips(showTypes.map(s => s.label), showTypes.find(s => s.key === a.showType)?.label || "", v => set("showType", showTypes.find(s => s.label === v)!.key)); break;
    case "title": q = t("pfl.q_title"); hint = t("pfl.h_title"); body = <Input value={a.title} maxLength={120} onChange={e => setA(p => ({ ...p, title: e.target.value, titleTouched: true }))} placeholder={t("pfl.title_ph")} aria-label={t("pfl.name_aria")} className="h-12 text-body" />; break;
    case "when": q = t("pfl.q_when"); hint = t("pfl.h_when");
      body = (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5"><span className="font-ui text-label font-semibold text-fg">{t("pfl.starts")}</span><Input type="date" value={a.start} onChange={e => set("start", e.target.value)} className="h-12" /></label>
          <label className="flex flex-col gap-1.5"><span className="font-ui text-label font-semibold text-fg">{t("pfl.ends")}</span><Input type="date" value={a.end} min={a.start || undefined} onChange={e => set("end", e.target.value)} className="h-12" /></label>
        </div>
      ); break;
    case "where": q = kind === "place" ? t("pfl.q_where_place") : kind === "walls" ? t("pfl.q_where_walls") : t("pfl.q_where");
      hint = kind === "place" ? t("pfl.h_where_place") : kind === "walls" ? t("pfl.h_where_walls") : "";
      body = placeField; break;
    case "image": q = kind === "commission" ? t("pfl.q_examples") : t("pfl.q_photo"); hint = kind === "commission" ? t("pfl.h_examples") : t("pfl.h_photo");
      body = photoPicker(t("pfl.add")); break;
    case "note": q = kind === "place" ? t("pfl.q_note_place") : kind === "walls" ? t("pfl.q_note_walls") : t("pfl.q_note");
      hint = kind === "walls" ? t("pfl.h_note_walls") : kind === "place" ? t("pfl.h_note_place") : t("pfl.h_note");
      body = <Textarea rows={4} value={a.note} onChange={e => set("note", e.target.value)} aria-label={t("pfl.note")} />; break;
    case "works": q = t("pfl.q_works"); hint = t("pfl.h_works");
      body = sortedWorks.length === 0 ? (
        <p className="font-ui text-body-sm text-fg-2">{t("pfl.no_works")} <a href="/dashboard/artworks/new" className="font-semibold text-fg underline underline-offset-2">{t("pfl.add_work")}</a></p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {sortedWorks.map(w => {
            const on = a.works.includes(w.id);
            return (
              <li key={w.id}>
                <button type="button" aria-pressed={on} disabled={!on && a.works.length >= 6}
                  onClick={() => set("works", on ? a.works.filter(x => x !== w.id) : [...a.works, w.id])}
                  className={cn("relative block w-full overflow-hidden rounded-control border-hair bg-surface text-left transition disabled:opacity-40", on ? "border-ink shadow-hard-1" : "border-line hover:border-ink")}>
                  <span className="relative block aspect-square bg-sunken">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src={w.images![0]} alt="" className="absolute inset-0 h-full w-full object-contain p-1.5" />
                  </span>
                  <span className="block truncate px-2 py-1.5 font-ui text-caption font-semibold text-fg">{w.title}</span>
                  {on && <span aria-hidden className="absolute right-1.5 top-1.5 h-5 w-5 rounded-pill border-outline border-ink bg-mango" />}
                </button>
              </li>
            );
          })}
        </ul>
      ); break;
    case "terms": q = t("pfl.q_terms"); hint = t("pfl.h_terms");
      body = (
        <div className="flex flex-col gap-2">
          {([["either", t("pfl.either")], ["sale", t("pfl.sell")], ["loan", t("pfl.lend")]] as [WallTerms, string][]).map(([k, l]) => (
            <Option key={k} label={l} on={a.terms === k} onPick={() => set("terms", k)} />
          ))}
        </div>
      ); break;
    case "partner": q = t("pfl.q_partner"); body = <>{chips(partners, a.partner, v => set("partner", v))}<Input value={partners.includes(a.partner) ? "" : a.partner} onChange={e => set("partner", e.target.value)} placeholder={t("pfl.partner_ph")} aria-label={t("pfl.who")} /></>; break;
    case "idea": q = t("pfl.q_idea"); hint = t("pfl.h_idea");
      body = <Textarea rows={4} value={a.idea} onChange={e => set("idea", e.target.value)} placeholder={t("pfl.idea_ph")} aria-label={t("pfl.idea")} />; break;
    case "makes": q = t("pfl.q_makes"); body = <Input value={a.makes} maxLength={80} onChange={e => set("makes", e.target.value)} placeholder={t("pfl.makes_ph")} aria-label={t("pfl.makes")} className="h-12 text-body" />; break;
    case "priceFrom": q = t("pfl.q_price"); hint = t("pfl.h_price");
      body = <Input value={a.priceFrom} maxLength={30} onChange={e => set("priceFrom", e.target.value)} placeholder={t("pfl.price_ph")} aria-label={t("pfl.price")} className="h-12 max-w-[220px] text-body" />; break;
    case "space": q = t("pfl.q_space"); hint = t("pfl.h_space"); body = photoPicker(t("pfl.add_photo")); break;
    case "wall": q = t("pfl.q_wall"); hint = t("pfl.h_wall");
      body = <Input value={a.wall} maxLength={80} onChange={e => set("wall", e.target.value)} placeholder={t("pfl.wall_ph")} aria-label={t("pfl.wall")} className="h-12 text-body" />; break;
    case "duration": q = t("pfl.q_dur"); body = <>{chips(durations, a.duration, v => set("duration", v))}<Input value={durations.includes(a.duration) ? "" : a.duration} onChange={e => set("duration", e.target.value)} placeholder={t("pfl.dur_ph")} aria-label={t("pfl.dur")} /></>; break;
    case "selling": q = t("pfl.q_sell");
      body = (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <Option label={t("pfl.sell_yes")} on={a.sells} onPick={() => set("sells", true)} />
            <Option label={t("pfl.sell_no")} on={!a.sells} onPick={() => set("sells", false)} />
          </div>
          {a.sells && (
            <label className="flex flex-col gap-1.5">
              <span className="font-ui text-label font-semibold text-fg">{t("pfl.your_comm")} <span className="font-normal text-fg-3">{t("pfl.comm_opt")}</span></span>
              <span className="relative max-w-[160px]">
                <Input inputMode="decimal" value={a.commission} onChange={e => set("commission", typedDecimal(e.target.value, locale))} placeholder="15" className="h-12 pr-8 text-body" />
                <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-ui text-body-sm text-fg-3">%</span>
              </span>
            </label>
          )}
        </div>
      ); break;
    case "callFor": q = t("pfl.q_call"); body = <>{chips(callFor, a.callFor, v => set("callFor", v))}<Input value={callFor.includes(a.callFor) ? "" : a.callFor} onChange={e => set("callFor", e.target.value)} placeholder={t("pfl.or_write")} aria-label={t("pfl.for")} /></>; break;
    case "applyBy": q = t("pfl.q_apply_by"); hint = t("pfl.h_apply_by"); body = <Input type="date" value={a.applyBy} onChange={e => set("applyBy", e.target.value)} className="h-12 max-w-[240px]" aria-label={t("pfl.apply_by")} />; break;
    case "howMany": q = t("pfl.q_many"); body = <Input inputMode="numeric" value={a.howMany} onChange={e => set("howMany", e.target.value.replace(/\D/g, ""))} placeholder="12" className="h-12 max-w-[160px] text-body" aria-label={t("pfl.many")} />; break;
    case "howApply": q = t("pfl.q_how");
      body = (
        <div className="flex flex-col gap-3">
          <Option label={t("pfl.how_msg")} on={!a.applyLink} onPick={() => set("applyLink", "")} />
          <Input type="url" value={a.applyLink} onChange={e => set("applyLink", e.target.value)} placeholder={t("pfl.how_link")} aria-label={t("pfl.app_link")} />
        </div>
      ); break;
    case "buyWhat": q = t("pfl.q_buy"); body = <>{chips(buyWhat, a.buyWhat, v => set("buyWhat", v))}<Input value={buyWhat.includes(a.buyWhat) ? "" : a.buyWhat} onChange={e => set("buyWhat", e.target.value)} placeholder={t("pfl.buy_ph")} aria-label={t("pfl.what_kind")} /></>; break;
    case "budget": q = t("pfl.q_budget"); hint = t("pfl.h_budget");
      body = <Input value={a.budget} maxLength={40} onChange={e => set("budget", e.target.value)} placeholder={t("pfl.budget_ph")} className="h-12 max-w-[260px] text-body" aria-label={t("pfl.budget_aria")} />; break;
    case "preview": q = t("pfl.q_preview"); hint = whoSees;
      body = (
        <div className="flex flex-col gap-4">
          {kind !== "show" && (
            <label className="flex flex-col gap-1.5">
              <span className="font-ui text-label font-semibold text-fg">{t("pfl.title")} <span className="font-normal text-fg-3">{t("pfl.title_hint")}</span></span>
              <Input value={title} maxLength={120} onChange={e => setA(p => ({ ...p, title: e.target.value, titleTouched: true }))} />
            </label>
          )}
          {kind === "walls" && wallTermsLine(details as never, locale) && <p className="font-ui text-body-sm text-fg-3">{t("pfl.shown_with", { terms: wallTermsLine(details as never, locale) })}</p>}
          {previewItem && <div className="pointer-events-none mx-auto w-full max-w-[340px] [&_article]:mb-0"><SceneCard item={previewItem} mine={false} onOpen={() => {}} /></div>}
        </div>
      ); break;
  }

  const isLast = step === "preview";
  const optional = step && OPTIONAL.includes(step);
  const footer = kind ? (
    <>
      <Button variant="ghost" className="mr-auto" onClick={back} disabled={!!start && at === 0}><ArrowLeft size={15} aria-hidden /> {t("common.back")}</Button>
      {optional && !isLast && <Button variant="ghost" onClick={next}>{t("add.skip")}</Button>}
      <Button variant="primary" disabled={!canNext() || saving || uploading} onClick={isLast ? post : next}>
        {isLast ? (saving ? t("pfl.posting") : t("pfl.post")) : <>{t("add.continue")} <ArrowRight size={15} aria-hidden /></>}
      </Button>
    </>
  ) : undefined;

  return (
    <Modal open={open} onClose={onClose} size="md"
      title={kind ? (def ? t(def.title) : t("pfl.new_post")) : t("pfl.what_share")}
      description={!kind ? t("pfl.pick_one") : undefined}
      footer={footer}>
      {!kind ? (
        <div className="flex flex-col gap-2">
          {choices.map(c => (
            <button key={c.key} type="button" onClick={() => { setKind(c.key); setAt(0); }}
              className="flex items-start gap-3 rounded-card border-hair border-line bg-surface p-4 text-left transition hover:border-ink hover:shadow-hard-2 focus-visible:border-ink focus-visible:shadow-hard-2 focus-visible:outline-none">
              <span aria-hidden className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-pill border-outline border-ink", (c.key === "walls" || c.key === "place") ? "bg-mango text-on-mango" : "bg-surface text-fg")}>
                <c.icon size={18} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-ui text-body font-semibold text-fg">{t(c.title)}</span>
                <span className="font-ui text-body-sm text-fg-3">{t(c.desc)}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <form className="flex flex-col gap-5" onSubmit={e => { e.preventDefault(); if (canNext()) (isLast ? post() : next()); }}>
          <div className="flex gap-1" aria-hidden>
            {steps.map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-pill", i < at ? "bg-ink" : i === at ? "bg-mango" : "bg-line")} />)}
          </div>
          {error && <Alert tone="bad">{error}</Alert>}
          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-h2 leading-tight text-fg">{q}</h2>
            {hint && <p className="font-ui text-body-sm text-fg-2">{hint}</p>}
          </div>
          <div key={step} className="flex flex-col gap-3">{body}</div>
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </form>
      )}
    </Modal>
  );
}

function Option({ label, on, onPick }: { label: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} aria-pressed={on}
      className={cn("flex h-12 items-center justify-between rounded-card border-hair px-4 text-left font-ui text-body font-semibold transition",
        on ? "border-ink bg-mango-soft text-fg shadow-hard-1" : "border-line bg-surface text-fg hover:border-ink")}>
      {label}
      <span aria-hidden className={cn("h-4 w-4 rounded-pill border-outline", on ? "border-ink bg-ink" : "border-line-strong")} />
    </button>
  );
}
