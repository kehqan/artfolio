// Made-up data for the widget library (/admin/widgets). Nothing here is
// read from or written to the database: every widget in the library is the
// real component, fed these samples so each of its states can be seen.
import type { DealStatus, DealView } from "@/lib/deals";
import type { PlaceArtwork } from "@/lib/places";
import type { FeedItem } from "@/app/dashboard/scene/feed";
import type { ArtistHomeState } from "@/components/home/ArtistNextStep";
import type { ProjectView, WorkStep } from "@/lib/projects";

export const IMG = {
  field: "/demo/field-in-july.jpg",
  garden: "/demo/garden-after-rain.jpg",
  zizkov: "/demo/morning-on-zizkov.jpg",
  cafe: "/demo/avatar-cafe.jpg",
};

const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

export const ME = "me";

export const WORK: Record<"field" | "garden" | "zizkov", PlaceArtwork> = {
  field: { id: "w1", title: "Field in July", images: [IMG.field], medium: "Oil on canvas", width_cm: 60, height_cm: 80, price: 18000, currency: "CZK", status: "available", wall_terms: null, user_id: ME },
  garden: { id: "w2", title: "Garden after rain", images: [IMG.garden], medium: "Watercolour", width_cm: 40, height_cm: 50, price: 9500, currency: "CZK", status: "available", wall_terms: null, user_id: ME },
  zizkov: { id: "w3", title: "Morning on Žižkov", images: [IMG.zizkov], medium: "Acrylic", width_cm: 50, height_cm: 70, price: 14000, currency: "CZK", status: "available", wall_terms: null, user_id: ME },
};

/** A deal between me and someone else. "artist" = I am the artist. */
export function deal(p: {
  id: string; status: DealStatus; iAm: "artist" | "venue" | "curator"; startedByMe: boolean;
  other: string; works?: PlaceArtwork[]; post?: string; duration?: string; contract?: boolean; project?: string;
}): DealView {
  const other = `other-${p.id}`;
  const artist = p.iAm === "artist" ? ME : other;
  const venue = p.iAm === "artist" ? other : ME;
  const works = p.works ?? [WORK.field];
  return {
    id: p.id, artist_id: artist, venue_id: venue, started_by: p.startedByMe ? ME : other,
    pool_request_id: null, project_id: p.project ?? null, artwork_ids: works.map(w => w.id), note: null,
    terms: p.duration ? { duration: p.duration } : null, status: p.status, conversation_id: null,
    contract_id: p.contract ? `c-${p.id}` : null, created_at: day(-3), updated_at: day(-1),
    works, other: { id: other, full_name: p.other },
    post: p.post ? { id: `post-${p.id}`, title: p.post } : null,
    project: null,
  };
}

function feed(p: { id: string; name: string; title: string; where: string }): FeedItem {
  return {
    key: `pool-${p.id}`, source: "pool", id: p.id, userId: `venue-${p.id}`, kind: "opportunity", typeLabel: "Wall space",
    title: p.title, description: "Two white walls by the window, good daylight. Works up to 100 cm.", images: [],
    where: p.where, online: false, link: null, start: null, end: null, deadline: day(14), price: null, lat: null, lng: null,
    createdAt: day(-2), poster: { id: `venue-${p.id}`, full_name: p.name, role: "venue" },
    raw: { status: "open", request_type: "walls", poster_role: "venue" },
  };
}

export const NEAR: FeedItem[] = [
  feed({ id: "f1", name: "Kavárna Mlýnek", title: "Two walls for spring", where: "Letná, Prague" }),
  feed({ id: "f2", name: "Café Pavlač", title: "Looking for small works", where: "Žižkov, Prague" }),
  feed({ id: "f3", name: "Bistro Vlna", title: "A summer show", where: "Karlín, Prague" }),
];

export const OPEN_CALL: FeedItem = {
  ...feed({ id: "f9", name: "Galerie Lapidárium", title: "Open call: Paper and Light", where: "Holešovice, Prague" }),
  source: "scene", typeLabel: "Open call", images: [IMG.zizkov],
  raw: { status: "active", is_public: true, post_type: "opencall" },
};

// ── Artist Home: one state for each card the artist can see ──
const base: ArtistHomeState = {
  me: ME, name: "Lena", city: "Prague", username: "lena", works: [], near: [], deals: [], unsigned: [], hasSite: false, holds: [],
};
const ready = (w: PlaceArtwork, open = false): PlaceArtwork => ({ ...w, wall_terms: open ? "either" : null });
/** Set up already, so only the one to-do shows. */
const setUp = { works: [ready(WORK.field, true)], hasSite: true };

export const ARTIST_STATES: { key: string; name: string; when: string; s: ArtistHomeState }[] = [
  { key: "paid", name: "A buyer says they paid", when: "A buyer tapped \"I've paid\" on a work held for them.",
    s: { ...base, ...setUp, holds: [{ id: "h1", claimed: true, title: "Field in July", image: IMG.field }] } },
  { key: "held", name: "A buyer is holding a work", when: "A visitor reserved a work and hasn't paid yet.",
    s: { ...base, ...setUp, holds: [{ id: "h1", claimed: false, title: "Field in July", image: IMG.field }] } },
  { key: "sign", name: "Sign the agreement", when: "A place sent an agreement and the artist hasn't signed it.",
    s: { ...base, ...setUp, deals: [deal({ id: "d1", status: "agreement_sent", iAm: "artist", startedByMe: true, other: "Kavárna Mlýnek", duration: "3 months", contract: true })], unsigned: ["c-d1"] } },
  { key: "asked", name: "A place asked for a work", when: "A venue requested a work and is waiting for an answer.",
    s: { ...base, ...setUp, deals: [deal({ id: "d2", status: "sent", iAm: "artist", startedByMe: false, other: "Café Pavlač", works: [WORK.garden] })] } },
  { key: "stack", name: "Three things at once: swipe", when: "An agreement to sign, a place asking, and a work missing details. Swipe left and right, one card at a time.",
    s: { ...base, works: [{ ...WORK.garden, width_cm: null, height_cm: null, price: null }],
      deals: [deal({ id: "d4", status: "agreement_sent", iAm: "artist", startedByMe: true, other: "Kavárna Mlýnek", duration: "3 months", contract: true }),
        deal({ id: "d5", status: "sent", iAm: "artist", startedByMe: false, other: "Café Pavlač", works: [WORK.zizkov] })], unsigned: ["c-d4"] } },
  { key: "many", name: "More than three: See all", when: "Five things need the artist. Three sit in the stack; See all opens every one as a row.",
    s: { ...base, works: [{ ...WORK.garden, width_cm: null, height_cm: null, price: null }],
      holds: [{ id: "h2", claimed: true, title: "Morning on Žižkov", image: IMG.zizkov }],
      deals: [deal({ id: "d6", status: "agreement_sent", iAm: "artist", startedByMe: true, other: "Kavárna Mlýnek", duration: "3 months", contract: true }),
        deal({ id: "d7", status: "sent", iAm: "artist", startedByMe: false, other: "Café Pavlač", works: [WORK.field] }),
        deal({ id: "d8", status: "sent", iAm: "artist", startedByMe: false, other: "Bistro Vlna", works: [WORK.field, WORK.zizkov] })], unsigned: ["c-d6"] } },
  { key: "first", name: "Add your first work", when: "The artist has no works yet. Shows the 4-step progress.",
    s: { ...base } },
  { key: "finish", name: "Finish a work's details", when: "Works exist but none has a photo, size and price yet.",
    s: { ...base, works: [{ ...WORK.garden, width_cm: null, height_cm: null, price: null }] } },
  { key: "open", name: "Open works to a wall", when: "Works are ready but none is open to a wall. One tap opens them.",
    s: { ...base, works: [ready(WORK.field), ready(WORK.garden), ready(WORK.zizkov)] } },
  { key: "site", name: "Give your site a look", when: "Works are open to a wall but the artist has no site yet.",
    s: { ...base, works: [ready(WORK.field, true)] } },
  { key: "near", name: "Places near you want art", when: "Everything is set up and places in the artist's city are looking.",
    s: { ...base, works: [ready(WORK.field, true)], hasSite: true, near: NEAR } },
  { key: "waiting", name: "Waiting on others", when: "The artist's offers are out and nobody has answered yet.",
    s: { ...base, works: [ready(WORK.field, true)], hasSite: true, deals: [deal({ id: "d3", status: "sent", iAm: "artist", startedByMe: true, other: "Bistro Vlna" })] } },
  { key: "done", name: "All set: share your site", when: "Nothing left to do. Invites the artist to share their site.",
    s: { ...base, works: [ready(WORK.field, true)], hasSite: true } },
];

// ── Venue ──
export const VENUE_DEALS = [
  { key: "offered", name: "An artist offered works", when: "An artist offered works to the venue.", d: deal({ id: "v1", status: "sent", iAm: "venue", startedByMe: false, other: "Lena Nováková", works: [WORK.field, WORK.garden], post: "Two walls for spring" }), more: 0 },
  { key: "interested", name: "Send the agreement", when: "The artist said yes. The venue sends the agreement.", d: deal({ id: "v2", status: "interested", iAm: "venue", startedByMe: true, other: "Tomáš Říha" }), more: 2 },
  { key: "agreement", name: "Sign your agreement", when: "An agreement is waiting for the venue's signature.", d: deal({ id: "v3", status: "agreement_sent", iAm: "venue", startedByMe: false, other: "Lena Nováková", contract: true }), more: 0 },
];

export const VENUE_SETUP: { key: string; name: string; done: Record<"place" | "photos" | "walls" | "first", boolean> }[] = [
  { key: "place", name: "Setup 1: about your place", done: { place: false, photos: false, walls: false, first: false } },
  { key: "photos", name: "Setup 2: photos of the space", done: { place: true, photos: false, walls: false, first: false } },
  { key: "walls", name: "Setup 3: post your walls", done: { place: true, photos: true, walls: false, first: false } },
  { key: "first", name: "Setup 4: find a first artist", done: { place: true, photos: true, walls: true, first: false } },
];

// ── Curator ──
function project(p: { id: string; title: string; deals?: DealView[]; steps?: WorkStep[] }): ProjectView {
  const deals = p.deals ?? [];
  const works = deals.flatMap((d, i) => d.works.map(w => ({ ...w, deal: d, step: (p.steps?.[i] ?? "offered") as WorkStep })));
  return {
    id: p.id, owner_id: ME, kind: "exhibition", title: p.title, starts_on: day(30), ends_on: day(60),
    place: "Holešovice, Prague", lat: null, lng: null, online: false, about: null,
    looking_for: { count: 6 }, cover_url: null, is_open: true, status: "active", created_at: day(-10), updated_at: day(-1),
    deals, closed: [], works, artists: deals.length, signed: 0, toSign: 0,
  };
}
const offerTo = (id: string, other: string, works: PlaceArtwork[]) => {
  const d = deal({ id, status: "sent", iAm: "curator", startedByMe: false, other, works });
  return { ...d, started_by: d.artist_id };
};

export const CURATOR_STATES: { key: string; name: string; when: string; live: ProjectView[] }[] = [
  { key: "offers", name: "Artists offered works", when: "Artists offered works to one of the curator's open projects.",
    live: [project({ id: "p1", title: "Paper and Light", deals: [offerTo("c1", "Lena Nováková", [WORK.field]), offerTo("c2", "Tomáš Říha", [WORK.zizkov])] })] },
  { key: "yes", name: "An artist said yes", when: "An invited artist said yes. Next is the agreement.",
    live: [project({ id: "p2", title: "Paper and Light", deals: [deal({ id: "c3", status: "interested", iAm: "curator", startedByMe: true, other: "Lena Nováková" })], steps: ["interested"] })] },
  { key: "first", name: "Start a first project", when: "The curator has no projects yet.", live: [] },
  { key: "invite", name: "Invite the first artists", when: "A project exists but nobody is invited yet.", live: [project({ id: "p3", title: "Paper and Light" })] },
  { key: "find", name: "Find more artists", when: "Projects are moving. Nothing waits on the curator.",
    live: [project({ id: "p4", title: "Paper and Light", deals: [deal({ id: "c4", status: "agreement_sent", iAm: "curator", startedByMe: true, other: "Lena Nováková" })], steps: ["agreement"] })] },
];

export const PROJECTS = {
  offers: CURATOR_STATES[0].live[0],
  draft: project({ id: "p5", title: "Winter salon" }),
};

// ── Inbox: deals where it's your turn ──
export const PINS = {
  me: ME,
  mine: [
    deal({ id: "i1", status: "agreement_sent", iAm: "artist", startedByMe: true, other: "Kavárna Mlýnek", contract: true }),
    deal({ id: "i2", status: "sent", iAm: "artist", startedByMe: false, other: "Café Pavlač", works: [WORK.garden] }),
    deal({ id: "i3", status: "interested", iAm: "venue", startedByMe: true, other: "Tomáš Říha", works: [WORK.zizkov, WORK.field] }),
  ],
  open: 5,
  unsigned: ["c-i1"],
};

export const SOON = day(20);
