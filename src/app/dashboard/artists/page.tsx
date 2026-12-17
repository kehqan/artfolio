"use client";
// Artists tab for venues and curators (handoff VE-ARTISTS): works open to a
// wall, near you first. Chips only filter. Tap a work: a sheet with its
// photos and one button, which turns in place into the request sheet.
// Artists who open this tab land on Places instead (it's theirs).
import { mediumText } from "@/lib/medium";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Chip, NeverEmpty, SearchField, Sheet, Skeleton, cn } from "@/components/ui";
import { OfferWorkModal, type OfferTarget } from "@/components/OfferWorkModal";
import { Gallery } from "@/components/public/Gallery";
import { type PlaceArtwork, isSold, sameCity, sizeLine } from "@/lib/places";
import { formatMoney } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useKept, useRefresh } from "@/lib/kept";

type Artist = { id: string; full_name?: string | null; avatar_url?: string | null; location?: string | null; username?: string | null };
type Work = PlaceArtwork & { artist?: Artist; near: boolean; description?: string | null; year?: number | null };
type Filter = "near" | "large" | "sells" | "lend";
/** An artist's "I'm looking for a wall" post (PostFlow kind "place"). */
type Ask = { id: string; title: string; description?: string | null; location?: string | null; created_at: string; user_id: string;
  images?: string[] | null; details?: { works?: string[]; terms?: string } | null; artist?: Artist; near: boolean };

const short = (n?: string | null) => {
  const p = (n || "").trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] || "";
};

export default function ArtistsTab() {
  const { t, locale } = useT();
  const router = useRouter();
  // Kept across tab switches (lib/kept).
  const [works, setWorks] = useKept<Work[] | null>("artists:works", null);
  const [curator, setCurator] = useKept<boolean>("artists:curator", false);
  const [on, setOn] = useState<Set<Filter>>(new Set());
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Work | null>(null);
  const last = useRef<Work | null>(null);
  if (open) last.current = open;
  const [handing, setHanding] = useState(false);
  const [offer, setOffer] = useState<OfferTarget | null>(null);
  const [pick, setPick] = useState<string[]>([]);
  const [asks, setAsks] = useKept<Ask[]>("artists:asks", []);
  const [askOpen, setAskOpen] = useState<Ask | null>(null);
  const lastAsk = useRef<Ask | null>(null);
  if (askOpen) lastAsk.current = askOpen;

  useRefresh("artists", () => {
    return (async () => {
      const sb = createClient();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const { data: prof } = await sb.from("profiles").select("role, location").eq("id", user.id).single();
      const role = prof?.role || "";
      if (!["venue", "gallery", "curator"].includes(role)) { router.replace("/dashboard/places"); return; }
      setCurator(role === "curator");
      let qy = sb.from("artworks").select("id, title, images, medium, width_cm, height_cm, depth_cm, price, currency, status, wall_terms, user_id, description, year").neq("user_id", user.id);
      if (role !== "curator") qy = qy.not("wall_terms", "is", null);
      const [{ data }, { data: posts }] = await Promise.all([
        qy.order("created_at", { ascending: false }).limit(120),
        // Artists offering themselves and their work to places.
        sb.from("pool_requests").select("id, title, description, location, created_at, user_id, images, details")
          .in("request_type", ["showcase", "lend"]).eq("status", "open").neq("user_id", user.id)
          .order("created_at", { ascending: false }).limit(20),
      ]);
      const list = ((data || []) as Work[]).filter(a => !isSold(a) && a.images?.length && a.status !== "archived");
      const postList = (posts || []) as Ask[];
      const ids = Array.from(new Set([...list.map(a => a.user_id), ...postList.map(x => x.user_id)].filter(Boolean))) as string[];
      const people = new Map<string, Artist>();
      if (ids.length) {
        const { data: ps } = await sb.from("profiles").select("id, full_name, avatar_url, location, username").in("id", ids);
        (ps || []).forEach((p: Artist) => people.set(p.id, p));
      }
      const parts = (prof?.location || "").split(",").map((x: string) => x.trim()).filter(Boolean);
      setAsks(postList.map(x => {
        const artist = people.get(x.user_id);
        return { ...x, artist, near: parts.some((c: string) => sameCity(artist?.location || x.location, c)) };
      }).sort((a, b) => Number(b.near) - Number(a.near)));
      setWorks(list.map(a => {
        const artist = people.get(a.user_id || "");
        return { ...a, artist, near: parts.some((c: string) => sameCity(artist?.location, c)) };
      }).sort((a, b) => Number(b.near) - Number(a.near)));
    })();
  });

  const toggle = (f: Filter) => setOn(prev => { const n = new Set(prev); if (n.has(f)) n.delete(f); else n.add(f); return n; });
  const terms = (w: Work) => (w.wall_terms === "loan" ? t("art.lends") : w.wall_terms === "sale" ? t("art.sells") : w.wall_terms === "either" ? t("art.either") : null);

  // Plain-word search: title, artist, medium; "under 20000" caps the price.
  const shown = useMemo(() => {
    if (!works) return null;
    const text = q.toLowerCase().trim();
    const under = text.match(/(?:under|pod|do)\s*(\d[\d\s]*)/);
    const cap = under ? Number(under[1].replace(/\s/g, "")) : null;
    const words = text.replace(/(?:under|pod|do)\s*\d[\d\s]*/, "").split(/\s+/).filter(Boolean);
    return works.filter(w =>
      (!on.has("near") || w.near) &&
      (!on.has("large") || Math.max(Number(w.width_cm || 0), Number(w.height_cm || 0)) >= 80) &&
      (!on.has("sells") || w.wall_terms === "sale" || w.wall_terms === "either") &&
      (!on.has("lend") || w.wall_terms === "loan" || w.wall_terms === "either") &&
      (cap == null || (w.price != null && Number(w.price) <= cap)) &&
      words.every(word => [w.title, w.artist?.full_name, w.medium].some(v => (v || "").toLowerCase().includes(word))));
  }, [works, on, q]);

  const near = works?.filter(w => w.near).length ?? 0;
  const item = open || last.current;

  function askFromPost(x: Ask) {
    if (!x.artist) return;
    setHanding(true);
    setPick(x.details?.works || []);
    setOffer({ mode: "request", recipientId: x.artist.id, name: x.artist.full_name || t("ve.an_artist"), avatar: x.artist.avatar_url, contextId: x.id, contextTitle: x.title , projectId: new URLSearchParams(window.location.search).get("project") });
    setAskOpen(null);
  }
  const askItem = askOpen || lastAsk.current;
  const postWorks = (x: Ask) => (x.details?.works || []).map(id => works?.find(w => w.id === id)).filter(Boolean) as Work[];

  function ask(w: Work) {
    if (!w.artist) return;
    setHanding(true);
    setPick([w.id]);
    setOffer({ mode: "request", recipientId: w.artist.id, name: w.artist.full_name || t("ve.an_artist"), avatar: w.artist.avatar_url, contextId: w.id, contextTitle: w.title , projectId: new URLSearchParams(window.location.search).get("project") });
    setOpen(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5">
      <header className="flex items-start justify-between gap-3 pt-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-display leading-none text-fg">{t("art.title")}</h1>
          <p className="font-ui text-body text-fg-2">{curator ? t("art.sub_curator") : near ? t("art.sub_near") : t("art.sub")}</p>
        </div>
        <button type="button" onClick={() => { setSearching(s => !s); if (searching) setQ(""); }} aria-label={searching ? t("art.search_close") : t("art.search")} aria-expanded={searching}
          className="am-press grid h-12 w-12 shrink-0 place-items-center rounded-control border-outline border-ink bg-surface shadow-hard-1 hover:bg-sunken">
          {searching ? <X size={20} aria-hidden /> : <Search size={20} aria-hidden />}
        </button>
      </header>

      {searching && <div className="am-tab-in"><SearchField value={q} onChange={setQ} placeholder={t("art.search_ph")} /></div>}

      {!q && on.size === 0 && asks.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-ui text-h3 font-bold text-fg">{t("art.asking")}</h2>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] scroll-px-4 sm:mx-0 sm:px-0">
            {asks.map(x => {
              const pics = (x.images?.length ? x.images : postWorks(x).map(w => w.images?.[0] || "")).filter(Boolean).slice(0, 3);
              return (
                <li key={x.id} className="w-[264px] shrink-0 snap-start">
                  <button type="button" onClick={() => { setHanding(false); setAskOpen(x); }}
                    className="am-press flex h-full w-full flex-col gap-3 rounded-card border-hair border-line bg-surface p-3 text-left hover:border-ink">
                    <span className="grid h-24 grid-cols-3 gap-1 overflow-hidden rounded-control bg-sunken">
                      {pics.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={i} src={src} alt="" loading="lazy" decoding="async" className={cn("h-full w-full object-cover", pics.length === 1 && "col-span-3", pics.length === 2 && i === 0 && "col-span-2")} />
                      ))}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate font-ui text-label font-bold text-fg">{x.artist?.full_name || t("ve.an_artist")}</span>
                      <span className="line-clamp-2 font-ui text-body-sm text-fg-2">{x.description || x.title}</span>
                      <span className="truncate font-ui text-caption text-fg-3">{[x.near && t("art.near"), x.location, x.details?.terms === "loan" ? t("art.lends") : t("art.either")].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {near > 0 && <Chip selected={on.has("near")} onClick={() => toggle("near")} className="shrink-0">{t("art.f.near")}</Chip>}
        <Chip selected={on.has("large")} onClick={() => toggle("large")} className="shrink-0">{t("art.f.large")}</Chip>
        <Chip selected={on.has("sells")} onClick={() => toggle("sells")} className="shrink-0">{t("art.f.sells")}</Chip>
        <Chip selected={on.has("lend")} onClick={() => toggle("lend")} className="shrink-0">{t("art.f.lend")}</Chip>
      </div>

      {!shown ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="aspect-[4/5] w-full rounded-control" />)}</div>
      ) : shown.length ? (
        <ul className="am-stagger grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map(w => (
            <li key={w.id}>
              <button type="button" onClick={() => { setHanding(false); setOpen(w); }} className="am-press flex w-full flex-col gap-1.5 text-left">
                <span className="relative block aspect-[4/5] overflow-hidden rounded-control bg-sunken">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.images![0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  {w.near && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-pill bg-surface/90 px-2 py-0.5 font-ui text-caption font-semibold text-fg"><MapPin size={11} aria-hidden />{t("art.near")}</span>}
                </span>
                <span className="truncate font-ui text-label font-semibold text-fg">{w.title}</span>
                <span className="truncate font-ui text-caption text-fg-3">{[short(w.artist?.full_name), terms(w)].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : works && works.length === 0 ? (
        <NeverEmpty title={t("art.none")} body={t("art.none_body")} />
      ) : (
        <NeverEmpty title={t("art.no_match")} body={t("art.no_match_body")}
          widen={<>
            {on.size > 0 && <Chip onClick={() => setOn(new Set())}>{t("art.clear_filters")}</Chip>}
            {q && <Chip onClick={() => setQ("")}>{t("inbox.clear_search")}</Chip>}
          </>} />
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} leave={handing ? "none" : "slide"}
        footer={item?.artist ? (
          <button type="button" onClick={() => item && ask(item)}
            className="am-press h-14 w-full rounded-control border-outline border-ink bg-mango font-ui text-body font-bold text-on-mango shadow-hard-1">
            {t("art.ask")}
          </button>
        ) : undefined}>
        {item && (
          <div className="flex flex-col gap-4 pb-2">
            <Gallery images={item.images || []} alt={item.title} className="-mx-5 aspect-[4/3]" />
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-h1 leading-tight text-fg">{item.title}</h2>
              <p className="font-ui text-body-sm text-fg-2">
                {[item.artist?.full_name, mediumText(item.medium, locale), sizeLine(item, locale), item.wall_terms === "loan" ? t("art.lends") : formatMoney(item.price, item.currency)].filter(Boolean).join(" · ")}
              </p>
            </div>
            {item.description && <p className="font-ui text-body text-fg-2">{item.description}</p>}
            {item.artist?.username && (
              <Link href={`/${item.artist.username}`} target="_blank" className="am-press flex items-center gap-3 rounded-control border-hair border-line bg-surface p-3">
                <span className={cn("grid h-10 w-10 place-items-center overflow-hidden rounded-pill bg-mango-soft font-ui text-label font-bold text-fg")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {item.artist.avatar_url ? <img src={item.artist.avatar_url} alt="" className="h-full w-full object-cover" /> : (item.artist.full_name || "?")[0]}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-ui text-label font-semibold text-fg">{item.artist.full_name}</span>
                  <span className="font-ui text-caption text-fg-3">{[item.artist.location, t("art.see_page")].filter(Boolean).join(" · ")}</span>
                </span>
              </Link>
            )}
          </div>
        )}
      </Sheet>
      <Sheet open={!!askOpen} onClose={() => setAskOpen(null)} leave={handing ? "none" : "slide"}
        footer={askItem?.artist ? (
          <button type="button" onClick={() => askItem && askFromPost(askItem)}
            className="am-press h-14 w-full rounded-control border-outline border-ink bg-mango font-ui text-body font-bold text-on-mango shadow-hard-1">
            {t("art.ask_post")}
          </button>
        ) : undefined}>
        {askItem && (
          <div className="flex flex-col gap-4 pb-2">
            <div className="flex flex-col gap-1">
              <span className="w-fit rounded-pill bg-mango px-2.5 py-0.5 font-ui text-caption font-bold text-on-mango">{t("art.asking_tag")}</span>
              <h2 className="font-display text-h1 leading-tight text-fg">{askItem.artist?.full_name || askItem.title}</h2>
              <p className="font-ui text-body-sm text-fg-2">{[askItem.location, askItem.details?.terms === "loan" ? t("art.lends") : t("art.either")].filter(Boolean).join(" · ")}</p>
            </div>
            {askItem.description && <p className="font-ui text-body text-fg-2">{askItem.description}</p>}
            {postWorks(askItem).length > 0 && (
              <ul className="grid grid-cols-3 gap-2">
                {postWorks(askItem).map(w => (
                  <li key={w.id} className="flex flex-col gap-1">
                    <span className="block aspect-[4/5] overflow-hidden rounded-control bg-sunken">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={w.images?.[0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    </span>
                    <span className="truncate font-ui text-caption font-semibold text-fg">{w.title}</span>
                  </li>
                ))}
              </ul>
            )}
            {askItem.artist?.username && (
              <Link href={`/${askItem.artist.username}`} target="_blank" className="am-press font-ui text-label font-semibold text-fg underline underline-offset-4">{t("art.see_page")}</Link>
            )}
          </div>
        )}
      </Sheet>
      <OfferWorkModal open={!!offer} target={offer} preselect={pick} morph={handing} onClose={() => { setOffer(null); setHanding(false); }} />
    </div>
  );
}
