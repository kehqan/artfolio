"use client";
// "Looking for art": the first page of the Scene for artists. It answers
// one question: which cafés and venues near me want art on their walls
// right now? Venues see the other side: artists looking for a place, and
// works that are open to a wall near them.
//
// At launch there will be few venues, so the empty state is honest and
// gives the artist something useful to do: get their works ready, and
// tell us which café to invite.
import { useEffect, useMemo, useState } from "react";
import { peek, useKept, useRefresh } from "@/lib/kept";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronLeft, Crosshair, ImageOff, MapPin, MessageSquare, Plus, Send, Store } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import MessageModal from "@/components/MessageModal";
import { OfferWorkModal, type OfferTarget } from "@/components/OfferWorkModal";
import {
  Alert, Avatar, Badge, Button, ButtonLink, Card, Chip, EmptyState, Field, Input, ListSection, Modal, NeverEmpty, Row, RowIcon, Skeleton, Textarea, cn,
} from "@/components/ui";
import { type FeedItem, deleteItem, isLive, isPast, loadFeed, wallDetails, wallTermsLine, wantsArt, wantsPlace, whenLine } from "../scene/feed";
import { SceneDetail } from "../scene/SceneDetail";
import { WallArt } from "@/components/places/WallArt";
import { PostFlow } from "../scene/PostFlow";
import { type Project, PROJECT_COLS, KIND_SHORT, dateLine, placeLine, publicProjectHref } from "@/lib/projects";
import { useT } from "@/lib/i18n";
import { formatDay } from "@/lib/format";
import { type PlaceArtwork, WALL_LABEL, cityOf, districtOf, districtSort, isSold, missingForWall, sameCity, wallReady, workLine } from "@/lib/places";

type Scope = "near" | "everywhere" | "here";
type Spot = { lat: number; lng: number };
type Artist = { id: string; full_name?: string; avatar_url?: string; location?: string; username?: string };
type OpenWork = PlaceArtwork & { artist?: Artist };

const NEAR_KM = 30;
function km(a: Spot, b: Spot) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export default function LookingPage() {
  // Kept across tab switches (lib/kept): Places opens with what it showed.
  const [userId, setUserId] = useKept<string | null>("places:me", null);
  const [role, setRole] = useKept<string | null>("places:role", null);
  const [city, setCity] = useKept<string>("places:city", "");
  const [items, setItems] = useKept<FeedItem[]>("places:feed", []);
  const [myWorks, setMyWorks] = useKept<PlaceArtwork[]>("places:mine", []);
  const [openWorks, setOpenWorks] = useKept<OpenWork[]>("places:open", []);
  const [loaded, setLoaded] = useKept<boolean>("places:loaded", false);
  const loading = !loaded;
  const setLoading = (on: boolean) => setLoaded(!on);
  const [error, setError] = useState("");

  const { t, tn, locale } = useT();
  const router = useRouter();
  type KindFilter = "all" | "walls" | "calls" | "shows";
  const [kind, setKind] = useState<KindFilter>("all");
  const [scope, setScope] = useState<Scope>("near");
  const [spot, setSpot] = useState<Spot | null>(null);
  const [locating, setLocating] = useState(false);
  // A Prague district chip (Praha 1 … 10): null = the whole city.
  const [district, setDistrict] = useState<string | null>(null);
  const [myDistrict, setMyDistrict] = useKept<string | null>("places:district", null);

  const [open, setOpen] = useState<FeedItem | null>(null);
  const [offer, setOffer] = useState<OfferTarget | null>(null);
  const [morph, setMorph] = useState(false);
  const [messaging, setMessaging] = useState<{ id: string; name: string; avatar?: string; role?: string; title: string; contextId?: string; label: string; image?: string } | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [posting, setPosting] = useState(false);
  const [workId, setWorkId] = useState<string | null>(null);
  const [requestWork, setRequestWork] = useState<string[]>([]);

  // Curators (lib/projects) see the venue side too, and invite into a project.
  const curator = role === "curator";
  const venue = role === "venue" || role === "gallery" || curator;
  const [projectId, setProjectId] = useState<string | null>(null);
  // Artists: curators' projects open to them (open, or they were invited).
  type Joinable = Project & { owner?: Artist; offered: boolean };
  const [joinable, setJoinable] = useKept<Joinable[]>("places:joinable", []);

  useEffect(() => {
    setWorkId(new URLSearchParams(window.location.search).get("work"));
    // Opened from a Places widget (Walls or Shows): start on that kind.
    const k = new URLSearchParams(window.location.search).get("kind");
    if (k === "walls" || k === "calls" || k === "shows") setKind(k);
    if (new URLSearchParams(window.location.search).get("post") === "1") setPosting(true);
    setProjectId(new URLSearchParams(window.location.search).get("project"));
    if (peek<string>("places:city") === "" && peek<boolean>("places:loaded")) setScope("everywhere");
  }, []);

  useRefresh("places", async () => {
    const sb = createClient();
    await sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoading(false); return; }
      setUserId(user.id);
      const [{ data: prof }, feed, { data: mine }] = await Promise.all([
        sb.from("profiles").select("role, location").eq("id", user.id).single(),
        loadFeed(sb, user.id).catch(() => null),
        sb.from("artworks").select("*").eq("user_id", user.id),
      ]);
      setRole(prof?.role || null);
      const c = cityOf(prof?.location);
      setCity(c);
      setMyDistrict(districtOf(prof?.location));
      if (!c) setScope("everywhere");
      if (feed) setItems(feed); else setError("This didn't load. Please refresh the page.");
      setMyWorks(((mine || []) as PlaceArtwork[]).filter(a => !isSold(a)));

      if (!["venue", "gallery", "curator"].includes(prof?.role || "")) {
        const [{ data: pj }, { data: myDeals }] = await Promise.all([
          sb.from("projects").select(PROJECT_COLS).eq("status", "active").neq("owner_id", user.id).order("created_at", { ascending: false }).limit(12),
          sb.from("deals").select("project_id, status").eq("artist_id", user.id).not("project_id", "is", null),
        ]);
        const list = (pj || []) as Project[];
        if (list.length) {
          const ids = Array.from(new Set(list.map(x => x.owner_id)));
          const { data: owners } = await sb.from("profiles").select("id, full_name, avatar_url, location, username").in("id", ids);
          const by = new Map(((owners || []) as Artist[]).map(o => [o.id, o]));
          const done = new Set(((myDeals || []) as { project_id: string; status: string }[]).filter(d => !["declined", "withdrawn"].includes(d.status)).map(d => d.project_id));
          setJoinable(list.map(x => ({ ...x, owner: by.get(x.owner_id), offered: done.has(x.id) })));
        }
      }

      if (prof?.role === "venue" || prof?.role === "gallery" || prof?.role === "curator") {
        // Works artists have marked open to a wall, with who made them.
        // A curator gathers for shows and collections, so sees every work.
        let q = sb.from("artworks").select("*").neq("user_id", user.id);
        if (prof?.role !== "curator") q = q.not("wall_terms", "is", null);
        const { data: works } = await q.order("created_at", { ascending: false }).limit(120);
        const list = ((works || []) as PlaceArtwork[]).filter(a => !isSold(a) && a.images?.length);
        const ids = Array.from(new Set(list.map(a => a.user_id).filter(Boolean))) as string[];
        const people = new Map<string, Artist>();
        if (ids.length) {
          const { data: ps } = await sb.from("profiles").select("id, full_name, avatar_url, location, username").in("id", ids);
          (ps || []).forEach((p: Artist) => people.set(p.id, p));
        }
        setOpenWorks(list.map(a => ({ ...a, artist: people.get(a.user_id || "") })));
      }
      setLoading(false);
    });
  });

  function locateMe() {
    if (!navigator.geolocation) { setError(t("places.no_locate")); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      p => { setSpot({ lat: p.coords.latitude, lng: p.coords.longitude }); setScope("here"); setLocating(false); },
      // No location: the district chips below do the same job.
      () => { setLocating(false); setError(t("places.locate_failed")); },
      { timeout: 8000 },
    );
  }

  const inScope = (where: string | null | undefined, lat?: number | null, lng?: number | null) => {
    if (district && scope !== "here") return districtOf(where) === district;
    if (scope === "everywhere") return true;
    if (scope === "here" && spot) {
      if (lat != null && lng != null) return km(spot, { lat, lng }) <= NEAR_KM;
      return !!city && sameCity(where, city);
    }
    return sameCity(where, city);
  };

  const posts = useMemo(() => items
    .filter(i => i.userId !== userId && isLive(i) && !isPast(i))
    .filter(i => (venue ? wantsPlace(i)
      : kind === "shows" ? i.kind === "show"
      : wantsArt(i) && (kind === "all" || (kind === "walls" ? i.source === "pool" : i.source === "scene"))))
    .filter(i => inScope(i.where, i.lat, i.lng))
    // Wall posts first, then the newest.
    .sort((a, b) => Number(b.raw.request_type === "walls") - Number(a.raw.request_type === "walls")),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [items, userId, venue, scope, spot, city, kind, district]);

  // Districts that have something, plus the artist's own (it may be empty: then we say so and point to the nearest).
  const live = useMemo(() => items.filter(i => i.userId !== userId && isLive(i) && !isPast(i) && (venue ? wantsPlace(i) : wantsArt(i))), [items, userId, venue]);
  const districts = useMemo(() => {
    const n = new Map<string, number>();
    live.forEach(i => { const d = districtOf(i.where); if (d) n.set(d, (n.get(d) || 0) + 1); });
    if (myDistrict && !n.has(myDistrict)) n.set(myDistrict, 0);
    return Array.from(n.entries()).sort((a, b) => Number(b[0] === myDistrict) - Number(a[0] === myDistrict) || districtSort(a[0], b[0]));
  }, [live, myDistrict]);

  const everywhereCount = useMemo(() => items.filter(i => i.userId !== userId && isLive(i) && !isPast(i) && (venue ? wantsPlace(i) : wantsArt(i))).length, [items, userId, venue]);
  const nearWorks = useMemo(() => openWorks.filter(a => inScope(a.artist?.location)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [openWorks, scope, spot, city, district]);

  const ready = myWorks.filter(wallReady);
  const open_ = myWorks.filter(a => a.wall_terms);
  const work = workId ? myWorks.find(a => a.id === workId) : null;

  function offerTo(i: FeedItem) {
    if (!i.poster) return;
    setOffer({
      recipientId: i.userId, name: i.poster.full_name || "this venue", avatar: i.poster.avatar_url,
      contextId: i.id, contextTitle: i.title, contextLabel: i.typeLabel,
      poolRequestId: i.source === "pool" ? i.id : null, terms: i.source === "pool" ? i.raw?.details || null : null,
    });
  }
  // A venue answers an artist's "looking for a place" post by requesting the works in it.
  function requestFrom(i: FeedItem) {
    if (!i.poster) return;
    setRequestWork(i.raw?.details?.works || []);
    setOffer({ mode: "request", recipientId: i.userId, name: i.poster.full_name || "this artist", avatar: i.poster.avatar_url, contextTitle: i.title, projectId });
  }
  function messageAbout(i: FeedItem) {
    if (!i.poster) return;
    setMessaging({ id: i.userId, name: i.poster.full_name || "Artist", avatar: i.poster.avatar_url, role: i.poster.role, title: i.title, contextId: i.id, label: i.typeLabel, image: i.images[0] });
  }

  async function remove(i: FeedItem) {
    const { error: err } = await deleteItem(createClient(), i);
    if (err) { setError("That didn't delete. Please try again."); return; }
    setItems(prev => prev.filter(x => x.key !== i.key));
  }

  const placeName = district && scope !== "here" ? `in ${district}` : scope === "here" ? "near you" : scope === "near" && city ? `in ${city}` : "anywhere";

  return (
    <div className="flex flex-col gap-6">
      {!venue && (
        <Link href="/dashboard/places" className="-mb-4 inline-flex items-center gap-1 self-start pt-1 font-ui text-body-sm font-semibold text-fg-2 hover:text-fg">
          <ChevronLeft size={18} aria-hidden /> {t("places.title")}
        </Link>
      )}
      <header className="flex items-start justify-between gap-3 pt-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-display leading-none text-fg">{venue ? t("artists.title") : t("places.title")}</h1>
          <p className="font-ui text-body text-fg-2">
            {loading ? "\u00a0" : [district && scope !== "here" ? district : scope === "near" && city ? city : scope === "here" ? t("places.near_me") : t("places.everywhere"), !venue ? tn("places.want", posts.length) : null].filter(Boolean).join(" · ")}
          </p>
        </div>
        {venue && !curator
          ? <Button variant="primary" className="am-press shrink-0" onClick={() => setPosting(true)}><Plus size={16} aria-hidden /> {t("artists.post_walls")}</Button>
          : !venue ? <Button variant="secondary" className="am-press shrink-0 shadow-hard-1" onClick={() => setPosting(true)}><Plus size={18} aria-hidden /> {t("places.post")}</Button> : null}
      </header>

      {work && !venue && (
        <Alert tone="info">
          Finding a place for <strong>{work.title}</strong>. Pick a venue below and it&rsquo;s already ticked when you offer.
        </Alert>
      )}
      {error && <Alert tone="bad">{error}</Alert>}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t("places.title")}>
        {!venue && (["all", "walls", "calls", "shows"] as KindFilter[]).map(k => (
          // "Open calls" means the curated list (/dashboard/calls), same as the Places tile, so both show the same count.
          <Chip key={k} selected={kind === k} onClick={() => (k === "calls" ? router.push("/dashboard/calls") : setKind(k))} className="am-press h-11 shrink-0 px-5 text-body">{t(`places.${k}` as "places.all")}</Chip>
        ))}
        {city && venue && <Chip selected={scope === "near"} onClick={() => setScope("near")} className="shrink-0"><MapPin size={14} aria-hidden /> {city}</Chip>}
        <Chip selected={scope === "here"} onClick={() => (spot ? setScope("here") : locateMe())} className="am-press h-11 shrink-0" disabled={locating}>
          <Crosshair size={14} aria-hidden /> {locating ? "…" : t("places.near_me")}
        </Chip>
        <Chip selected={scope === "everywhere" && !district} onClick={() => { setDistrict(null); setScope(scope === "everywhere" && city && !district ? "near" : "everywhere"); }} className="am-press h-11 shrink-0">{t("places.everywhere")}</Chip>
      </div>

      {/* Prague districts: one tap to "near me" without sharing a location. */}
      {districts.length > 0 && (
        <div className="-mx-4 -mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t("places.districts")}>
          {districts.map(([d, n]) => (
            <Chip key={d} selected={district === d && scope !== "here"} onClick={() => { if (district === d) { setDistrict(null); } else { setDistrict(d); if (scope === "here") setScope(city ? "near" : "everywhere"); } }}
              className="am-press h-10 shrink-0">
              {d === myDistrict && <MapPin size={13} aria-hidden />} {d} <span className="tabular-nums text-fg-3">{n}</span>
            </Chip>
          ))}
        </div>
      )}

      <div className={cn("grid gap-6 pb-16", venue ? "" : "mx-auto w-full max-w-[720px]")}>
        <div className="flex flex-col gap-4">
          {!venue && !loading && joinable.length > 0 && (
            <section aria-labelledby="projects-open" className="flex flex-col gap-3">
              <h2 id="projects-open" className="font-display text-h3 text-fg">Shows and collections you can join</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {joinable.map(pr => (
                  <li key={pr.id} className="flex flex-col overflow-hidden rounded-card border-hair border-line bg-surface">
                    <Link href={publicProjectHref(pr.id)} className="relative block aspect-[16/9] border-b-hair border-line bg-sunken">
                      {pr.cover_url
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img loading="lazy" decoding="async" src={pr.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        : <span className="absolute inset-0 grid place-items-center font-display text-h3 text-fg-3">{pr.title}</span>}
                    </Link>
                    <div className="flex flex-1 flex-col gap-1 p-4">
                      <span className="font-ui text-caption font-semibold uppercase tracking-eyebrow text-fg-3">{KIND_SHORT[pr.kind]} · {dateLine(pr)}</span>
                      <Link href={publicProjectHref(pr.id)} className="font-display text-h3 leading-tight text-fg hover:underline">{pr.title}</Link>
                      <span className="font-ui text-body-sm text-fg-2">{pr.owner?.full_name || "A curator"} · {placeLine(pr)}</span>
                      <div className="mt-3 flex items-center gap-2">
                        {pr.offered ? (
                          <ButtonLink size="sm" variant="secondary" href="/dashboard/inbox/deals"><Check size={14} aria-hidden /> Offered</ButtonLink>
                        ) : (
                          <Button size="sm" variant="primary" onClick={() => setOffer({ recipientId: pr.owner_id, name: pr.owner?.full_name || "the curator", avatar: pr.owner?.avatar_url, projectId: pr.id, contextTitle: pr.title })}>
                            Offer your work
                          </Button>
                        )}
                        <ButtonLink size="sm" variant="ghost" href={publicProjectHref(pr.id)}>About it</ButtonLink>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {loading ? (
            [0, 1, 2].map(i => <Skeleton key={i} className="h-40 w-full rounded-card" />)
          ) : posts.length === 0 ? (
            venue ? (
              <EmptyState
                icon={<Store size={22} aria-hidden />}
                title={`No artists are asking ${placeName} yet`}
                description="Post your walls and artists near you can offer their work straight away."
                action={<Button variant="secondary" onClick={() => setPosting(true)}><Plus size={15} aria-hidden /> Post your walls</Button>}
              />
            ) : (
              <QuietHere city={district && scope !== "here" ? district : scope === "near" ? city : ""} placeName={placeName} elsewhere={district || scope !== "everywhere" ? everywhereCount : 0}
                onEverywhere={() => { setDistrict(null); setScope("everywhere"); }} onSuggest={() => setSuggesting(true)} ready={ready.length} total={myWorks.length} />
            )
          ) : (
            <>
              {venue && <p className="font-ui text-body-sm text-fg-3">
                <span className="font-semibold tabular-nums text-fg">{posts.length}</span> {posts.length === 1 ? "artist" : "artists"} {placeName}
              </p>}
              <ul className="flex flex-col gap-4">
                {posts.map(i => (
                  <WantCard key={i.key} item={i} venueView={venue} actLabel={curator ? "Invite to project" : undefined} onOpen={() => setOpen(i)}
                    onAct={() => (venue ? requestFrom(i) : offerTo(i))} />
                ))}
              </ul>
            </>
          )}

          {venue && !loading && (
            <section aria-labelledby="open-works" className="mt-4 flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="open-works" className="font-display text-h2 text-fg">{curator ? "Works you could add" : "Works open to a wall"}</h2>
                <span className="font-ui text-body-sm tabular-nums text-fg-3">{nearWorks.length} {placeName}</span>
              </div>
              {nearWorks.length === 0 ? (
                <p className="font-ui text-body-sm text-fg-3">No works {placeName} yet. Try Everywhere.</p>
              ) : (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {nearWorks.slice(0, 24).map(a => (
                    <li key={a.id} className="flex flex-col overflow-hidden rounded-card border-hair border-line bg-surface">
                      <Link href={`/artwork/${a.id}/passport`} className="relative block aspect-square bg-sunken">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.images![0]} alt={a.title} loading="lazy" className="absolute inset-0 h-full w-full object-contain p-2" />
                      </Link>
                      <div className="flex flex-1 flex-col gap-1 p-3">
                        <span className="truncate font-ui text-body-sm font-semibold text-fg">{a.title}</span>
                        <span className="truncate font-ui text-caption text-fg-3">{workLine(a)}</span>
                        <span className="truncate font-ui text-caption text-fg-3">{a.artist?.full_name || "Artist"}{a.artist?.location ? ` · ${cityOf(a.artist.location)}` : ""}</span>
                        {a.artist && (
                          <Button size="sm" variant="secondary" className="mt-2"
                            onClick={() => { setRequestWork([a.id]); setOffer({ mode: "request", recipientId: a.artist!.id, name: a.artist!.full_name || "this artist", avatar: a.artist!.avatar_url, projectId }); }}>
                            {curator ? "Add to project" : "Request this work"}
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {!venue && !loading && posts.length > 0 && (
          <ListSection>
            <Row lead={<RowIcon><Store size={18} aria-hidden /></RowIcon>} title={t("places.know")} sub={t("places.know_sub")} onClick={() => setSuggesting(true)} />
          </ListSection>
        )}
      </div>

      <SceneDetail
        item={open}
        mine={!!open && open.userId === userId}
        onClose={() => setOpen(null)}
        onMessage={i => { setMorph(true); if (venue) requestFrom(i); else offerTo(i); }}
        actionLabel={curator ? "Invite to project" : venue ? "Request works" : "Offer a work"}
        onEdit={() => {}}
        onDelete={remove}
      />

      <OfferWorkModal open={!!offer} target={offer} morph={morph} onClose={() => {
        setMorph(false);
        // An offer to a project: check whether it went out, so the card says Offered.
        const pid = offer?.mode !== "request" ? offer?.projectId : null;
        setOffer(null);
        if (pid && userId) createClient().from("deals").select("id", { count: "exact", head: true }).eq("project_id", pid).eq("artist_id", userId)
          .then(({ count }) => { if (count) setJoinable(js => js.map(j => j.id === pid ? { ...j, offered: true } : j)); });
      }} preselect={offer?.mode === "request" ? requestWork : workId ? [workId] : []} />

      {messaging && (
        <MessageModal
          isOpen
          onClose={() => setMessaging(null)}
          recipientId={messaging.id}
          recipientName={messaging.name}
          recipientAvatar={messaging.avatar}
          recipientRole={messaging.role}
          contextType="collab"
          contextTitle={messaging.title}
          contextId={messaging.contextId}
          contextMeta={{ label: messaging.label, image: messaging.image }}
        />
      )}

      <SuggestModal open={suggesting} onClose={() => setSuggesting(false)} city={city} />

      <PostFlow open={posting} start={venue ? "walls" : "place"} onClose={() => setPosting(false)}
        onPosted={() => userId && loadFeed(createClient(), userId).then(setItems).catch(() => {})} />
    </div>
  );
}

// ── One venue (or artist) asking (handoff AR-PLACES card) ───────────
function WantCard({ item, venueView, actLabel, onOpen, onAct }: { item: FeedItem; venueView: boolean; actLabel?: string; onOpen: () => void; onAct: () => void }) {
  const { t, locale } = useT();
  const name = item.poster?.full_name || (venueView ? "An artist" : "A venue");
  const d = wallDetails(item);
  const terms = [item.where, d.wall, d.sells === true ? t("places.sells") : d.sells === false ? t("places.display") : null,
    d.sells && d.commission != null ? t("places.commission", { n: d.commission }) : null, d.duration].filter(Boolean).join(" · ");
  const when = item.deadline ? t("places.apply_by", { date: formatDay(item.deadline, locale).replace(/^\S+\s/, "") }) : whenLine(item);
  const cover = item.images[0];
  return (
    <li className="flex flex-col gap-4 rounded-card border-hair border-line bg-surface p-4 sm:p-5">
      <button type="button" onClick={onOpen} aria-label={`${t("places.details")}: ${name}`}
        className="am-press block aspect-[16/7] w-full overflow-hidden rounded-control bg-sunken">
        {cover
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />
          : <WallArt seed={item.id} />}
      </button>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <button type="button" onClick={onOpen} className="min-w-0 text-left focus-visible:outline-none">
            <h3 className="truncate font-display text-h2 leading-tight text-fg">{name}</h3>
          </button>
          {when && <span className="shrink-0 rounded-pill bg-mango-soft px-3 py-1 font-ui text-label font-semibold text-fg">{when}</span>}
        </div>
        {terms ? <p className="font-ui text-body text-fg-2">{terms}</p>
          : item.description ? <p className="line-clamp-2 font-ui text-body text-fg-2">{item.description}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="primary" className="am-press h-12 flex-1" onClick={onAct}>
          <Send size={18} aria-hidden /> {actLabel || (venueView ? "Request works" : t("places.offer"))}
        </Button>
        <Button variant="ghost" className="am-press h-12 px-5" onClick={onOpen}>{t("places.details")}</Button>
      </div>
    </li>
  );
}

// ── Honest empty state for artists ──────────────────────────────────
function QuietHere({ city, elsewhere, onEverywhere, onSuggest, ready, total }: {
  city: string; placeName: string; elsewhere: number; onEverywhere: () => void; onSuggest: () => void; ready: number; total: number;
}) {
  const { t, tn } = useT();
  return (
    <NeverEmpty exampleLabel={t("places.early")}
      example={<div className="aspect-[16/7] overflow-hidden rounded-control"><WallArt seed="q" /></div>}
      title={city ? t("places.quiet_title", { city }) : t("places.quiet_title_any")}
      body={t("places.quiet_body")}
      action={<ButtonLink variant="primary" className="am-press" href={total === 0 ? "/dashboard/artworks/new" : "/dashboard/works"}>
        {total === 0 ? t("next.first_cta") : t("places.quiet_works")} <ArrowRight size={15} aria-hidden />
      </ButtonLink>}
      secondary={<Button variant="secondary" className="am-press" onClick={onSuggest}><Store size={15} aria-hidden /> {t("places.suggest")}</Button>}
      widen={elsewhere > 0 ? <Chip onClick={onEverywhere}>{tn("places.elsewhere", elsewhere)}</Chip> : undefined}
    />
  );
  void ready;
}

// ── Your works, ready to place ──────────────────────────────────────
function ReadyCard({ works, ready, open, loading }: { works: PlaceArtwork[]; ready: number; open: number; loading: boolean }) {
  const todo = works.filter(a => !wallReady(a)).slice(0, 3);
  const pct = works.length ? Math.round((ready / works.length) * 100) : 0;
  return (
    <Card padding="md" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-ui text-body font-semibold text-fg">Your works</h2>
        <Link href="/dashboard/works" className="font-ui text-caption font-semibold text-fg-2 hover:text-fg">All works</Link>
      </div>
      {loading ? <Skeleton className="h-16 w-full rounded-control" /> : works.length === 0 ? (
        <p className="font-ui text-body-sm text-fg-2">Add a work with a photo, its size and a price. That&rsquo;s all a venue needs to say yes.</p>
      ) : (
        <>
          <p className="font-ui text-body-sm text-fg-2">
            <span className="font-display text-h2 tabular-nums text-fg">{ready}</span> of {works.length} ready to place
            {open > 0 && <span className="text-fg-3"> · {open} open to a wall</span>}
          </p>
          <div className="h-2 overflow-hidden rounded-pill border-hair border-line bg-sunken" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Works ready to place">
            <div className="h-full bg-mango" style={{ width: `${pct}%` }} />
          </div>
          {todo.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line">
              {todo.map(a => (
                <li key={a.id}>
                  <Link href={`/dashboard/artworks/new?finish=${a.id}`} className="flex items-center gap-3 py-2.5 hover:bg-sunken">
                    <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-control border-hair border-line bg-sunken">
                      {a.images?.[0]
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img loading="lazy" decoding="async" src={a.images[0]} alt="" className="h-full w-full object-cover" />
                        : <ImageOff size={14} aria-hidden className="text-fg-3" />}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-ui text-body-sm font-semibold text-fg">{a.title}</span>
                      <span className="truncate font-ui text-caption text-fg-3">Add {missingForWall(a).join(", ")}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 font-ui text-body-sm text-ok"><Check size={15} aria-hidden /> Every work is ready.</p>
          )}
        </>
      )}
    </Card>
  );
}

// ── Suggest a café we should invite ─────────────────────────────────
function SuggestModal({ open, onClose, city }: { open: boolean; onClose: () => void; city: string }) {
  const [f, setF] = useState({ name: "", city: "", contact: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => { if (open) { setF({ name: "", city, contact: "", note: "" }); setErr(""); setDone(false); } }, [open, city]);

  async function send() {
    if (!f.name.trim()) { setErr("Add the place's name."); return; }
    setBusy(true); setErr("");
    const { error } = await createClient().from("venue_suggestions").insert({
      name: f.name.trim().slice(0, 200), city: f.city.trim() || null, contact: f.contact.trim() || null, note: f.note.trim() || null,
    });
    setBusy(false);
    if (error) { setErr("That didn't send. Please try again."); return; }
    setDone(true);
  }

  if (done) {
    return (
      <Modal open={open} onClose={onClose} size="sm" title="Thank you" footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
        <p className="font-ui text-body text-fg-2">We&rsquo;ll reach out to {f.name.trim()}. If they join, they&rsquo;ll show up in Looking for art.</p>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={onClose} size="md" title="Suggest a place we should invite"
      description="A café, bar, shop or gallery that would look good with art on its walls."
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send"}</Button>
      </>}>
      <div className="flex flex-col gap-4">
        {err && <Alert tone="bad">{err}</Alert>}
        <Field label="Name">{p => <Input {...p} value={f.name} maxLength={200} placeholder="Café Lounge" onChange={e => setF(v => ({ ...v, name: e.target.value }))} />}</Field>
        <Field label="City">{p => <Input {...p} value={f.city} maxLength={120} onChange={e => setF(v => ({ ...v, city: e.target.value }))} />}</Field>
        <Field label="Website, Instagram or who to ask" hint="Optional">
          {p => <Input {...p} value={f.contact} maxLength={300} placeholder="@cafelounge or the owner's name" onChange={e => setF(v => ({ ...v, contact: e.target.value }))} />}
        </Field>
        <Field label="Anything we should know" hint="Optional">
          {p => <Textarea {...p} rows={3} maxLength={1000} value={f.note} onChange={e => setF(v => ({ ...v, note: e.target.value }))} />}
        </Field>
      </div>
    </Modal>
  );
}
