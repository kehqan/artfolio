"use client";
// Admin › People › one person: who they are, what they made, and the few
// things you can do for them: open their page, write to them, change
// their role, hide their works, or delete the account.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Avatar, Button, Sheet, cn } from "@/components/ui";
import { formatAgo, formatDate, formatMoney } from "@/lib/format";
import { type AdminWork, type Person, ROLES, SQL_FILE, isHidden, loadPeople, loadWorks, nameOf, roleName, roleOf, setHidden } from "@/lib/admin";
import AdminFrame from "../../AdminFrame";
import { WorkSheet, WorkTile } from "../../works/WorkParts";

export default function AdminPersonPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [p, setP] = useState<Person | null | undefined>(undefined);
  const [full, setFull] = useState(true);
  const [works, setWorks] = useState<AdminWork[] | null>(null);
  const [canHide, setCanHide] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"role" | "hide" | "delete" | null>(null);
  const [role, setRole] = useState<string>("artist");
  const [typed, setTyped] = useState("");
  // Their deals and sales (20261222_admin_activity.sql); "missing" until it's run.
  const [acts, setActs] = useState<Act[] | null | "missing">(null);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getSession().then(({ data }) => setMe(data.session?.user.id || null));
    loadPeople(sb, id).then(r => { setP(r.people[0] || null); setFull(r.full); setRole(roleOf(r.people[0]?.role)); });
    loadWorks(sb, { user: id }).then(r => { setWorks(r.works); setCanHide(r.canHide); });
    sb.rpc("admin_person_activity", { p_id: id }).then(({ data, error }) => setActs(error ? "missing" : ((data || []) as Act[])));
  }, [id]);

  if (p === null) return (
    <AdminFrame><main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
      <Link href="/admin/people" className="inline-flex items-center gap-1.5 text-label font-semibold text-fg-2 hover:text-fg"><ArrowLeft size={14} aria-hidden /> People</Link>
      <p className="pt-6 text-body text-fg-2">This person isn&rsquo;t on Artomango any more.</p>
    </main></AdminFrame>
  );

  const name = p ? nameOf(p) : "";
  const isMe = !!p && p.id === me;
  const isAdmin = roleOf(p?.role) === "admin";
  const hiddenCount = (works || []).filter(isHidden).length;
  const allHidden = !!works?.length && hiddenCount === works.length;

  async function saveRole() {
    if (!p) return;
    setBusy(true);
    const { error } = await createClient().from("profiles").update({ role }).eq("id", p.id);
    setBusy(false); setSheet(null);
    if (error) { setMsg({ tone: "bad", text: "The role didn't change. Try again." }); return; }
    setP({ ...p, role });
    setMsg({ tone: "ok", text: `${name} is now ${roleName(role).toLowerCase() === "artist" ? "an artist" : `a ${roleName(role).toLowerCase()}`}. They see the new tabs next time they open Artomango.` });
  }
  async function hideAll() {
    if (!works?.length) return;
    setBusy(true);
    const hide = !allHidden;
    const { error } = await setHidden(createClient(), works.map(w => w.id), hide, hide ? "Hidden by Artomango while we look into your account. Reply to our email to talk about it." : undefined);
    setBusy(false); setSheet(null);
    if (error) { setMsg({ tone: "bad", text: canHide ? "That didn't save. Try again." : `Run ${SQL_FILE} in Supabase first.` }); return; }
    const at = new Date().toISOString();
    setWorks(ws => (ws || []).map(w => hide ? { ...w, hidden_by_admin: w.hidden_by_admin || at } : { ...w, hidden_by_admin: null, hidden_note: null }));
    setMsg({ tone: "ok", text: hide ? `All ${works.length} works are hidden. Only ${name} sees them.` : "Their works are back for everyone." });
  }
  async function remove() {
    if (!p) return;
    setBusy(true);
    const { error } = await createClient().rpc("admin_delete_user", { p_id: p.id });
    setBusy(false);
    if (error) { setSheet(null); setMsg({ tone: "bad", text: error.message || "The account wasn't deleted." }); return; }
    router.push("/admin/people");
  }

  // Each tile jumps to its list below (round 2 testers: "the tiles look like shortcuts but aren't").
  const tiles = [
    { label: "Works", value: works?.length ?? "–", sub: hiddenCount ? `${hiddenCount} hidden by you` : `${(works || []).filter(w => w.visibility_online === "private").length} only me`, href: "#works" },
    { label: "Deals", value: full ? p?.deals ?? 0 : "–", sub: full ? `${p?.signed_deals ?? 0} signed` : "needs the SQL", href: "#deals" },
    { label: "Sales", value: full ? p?.sales ?? 0 : "–", sub: "recorded", href: "#sales" },
    { label: "Wall labels", value: full ? p?.labels ?? 0 : "–", sub: "made", href: null },
  ];
  const deals = Array.isArray(acts) ? acts.filter(a => a.kind === "deal") : [];
  const sales = Array.isArray(acts) ? acts.filter(a => a.kind === "sale") : [];
  // What deleting takes with it, in numbers (round 2 testers: "no counts").
  const signedDeals = full ? p?.signed_deals ?? 0 : 0;
  const goes = [
    works?.length ? `${works.length} work${works.length === 1 ? "" : "s"} and their photos` : null,
    full && (p?.deals ?? 0) - signedDeals > 0 ? `${(p?.deals ?? 0) - signedDeals} unsigned deal${(p?.deals ?? 0) - signedDeals === 1 ? "" : "s"}` : null,
    full && (p?.sales ?? 0) > 0 ? `${p?.sales} recorded sale${p?.sales === 1 ? "" : "s"}` : null,
    "their chats",
  ].filter(Boolean) as string[];
  const stays = [
    signedDeals ? `${signedDeals} signed agreement${signedDeals === 1 ? "" : "s"} stay for the other side` : null,
    full && (p?.labels ?? 0) > 0 ? `${p?.labels} printed wall label${p?.labels === 1 ? "" : "s"} stop showing the work (a scan says the label isn't found)` : null,
  ].filter(Boolean) as string[];

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <Link href="/admin/people" className="inline-flex items-center gap-1.5 text-label font-semibold text-fg-2 hover:text-fg"><ArrowLeft size={14} aria-hidden /> People</Link>

        <div className="flex flex-wrap items-start gap-5 pt-4">
          {p ? <Avatar name={name} src={p.avatar_url} size="xl" /> : <div className="h-20 w-20 animate-pulse rounded-full bg-sunken" />}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h1 className="font-display text-h1 leading-tight [overflow-wrap:anywhere]">{p ? name : " "}</h1>
            {p && (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body text-fg-2">
                <span className={cn("rounded-pill px-2 py-0.5 text-caption font-bold", roleOf(p.role) === "venue" ? "bg-ink text-on-inverse" : isAdmin ? "bg-mango" : "bg-sunken")}>{roleName(p.role)}</span>
                {p.username && <span>@{p.username}</span>}
                {p.location && <span>{p.location}</span>}
              </p>
            )}
            {p && (
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-body-sm text-fg-2">
                {p.email ? <a href={`mailto:${p.email}`} className="font-semibold text-fg underline">{p.email}</a> : !full ? <span>Email shows after the SQL is run</span> : null}
                <span>Joined {formatDate(p.created_at, "en")}</span>
                {full && <span>Last signed in {p.last_sign_in_at ? formatAgo(p.last_sign_in_at, "en") : "never"}</span>}
              </p>
            )}
          </div>
          {p && (
            <div className="flex flex-wrap gap-2">
              {p.username && <a href={`/${p.username}`} target="_blank" rel="noopener" className="am-press inline-flex h-11 items-center gap-1.5 rounded-pill border-outline border-ink bg-surface px-4 text-label font-semibold">Their page <ExternalLink size={14} aria-hidden /></a>}
              {p.email && <a href={`mailto:${p.email}`} className="am-press inline-flex h-11 items-center gap-1.5 rounded-pill border-outline border-ink bg-surface px-4 text-label font-semibold"><Mail size={15} aria-hidden /> Write</a>}
            </div>
          )}
        </div>

        {msg && <div className="pt-4"><Alert tone={msg.tone}>{msg.text}</Alert></div>}

        <div className="grid grid-cols-2 gap-3 pt-5 md:grid-cols-4">
          {tiles.map(x => {
            const body = <>
              <span className="text-label font-bold text-fg-2">{x.label}</span>
              <b className="font-display text-[40px] font-black leading-10 tabular-nums">{x.value}</b>
              <span className="text-label font-semibold text-fg-2">{x.sub}</span>
            </>;
            return x.href
              ? <a key={x.label} href={x.href} className="am-press flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-4 hover:border-ink">{body}</a>
              : <div key={x.label} className="flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-4">{body}</div>;
          })}
        </div>

        <div className="grid gap-5 pt-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-8">
          <section id="works" className="scroll-mt-6">
            <h2 className="font-display text-h2">Their works</h2>
            <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-3 md:grid-cols-4">
              {works === null && Array.from({ length: 4 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-card bg-sunken" />)}
              {(works || []).map(w => <WorkTile key={w.id} w={w} onOpen={() => setOpen(w.id)} />)}
            </div>
            {works?.length === 0 && <p className="rounded-card border-hair border-dashed border-line px-4 py-8 text-center text-body-sm text-fg-2">{roleOf(p?.role) === "artist" ? "No works yet. Artists who haven't added a work after a week get the reminder email." : "No works: venues and curators don't upload their own."}</p>}
          </section>

          <ActivityTable id="deals" title="Their deals" rows={deals} acts={acts} empty="No deals yet." kind="deal" />
          <ActivityTable id="sales" title="Their sales" rows={sales} acts={acts} empty="No sales recorded." kind="sale" />
          </div>

          {p && (
            <aside className="flex flex-col gap-2 self-start rounded-card border-outline border-line bg-surface p-4">
              <h2 className="pb-1 font-display text-h3">Their account</h2>
              <button type="button" disabled={isAdmin} onClick={() => setSheet("role")} className="am-press flex items-center justify-between rounded-control border-hair border-line px-3 py-2.5 text-left text-body-sm hover:border-ink disabled:opacity-50">
                <span><b className="block font-semibold">Role</b><span className="text-fg-2">{isAdmin ? "Admin (change in Supabase)" : roleName(p.role)}</span></span>
                {!isAdmin && <span className="text-label font-semibold underline">Change</span>}
              </button>
              <button type="button" disabled={!works?.length} onClick={() => setSheet("hide")} className="am-press flex items-center justify-between rounded-control border-hair border-line px-3 py-2.5 text-left text-body-sm hover:border-ink disabled:opacity-50">
                <span><b className="block font-semibold">{allHidden ? "Show all their works" : "Hide all their works"}</b><span className="text-fg-2">{allHidden ? "Back on their page and Explore" : "From their page, Explore and venues"}</span></span>
              </button>
              <button type="button" disabled={isMe || isAdmin} onClick={() => { setTyped(""); setSheet("delete"); }} className="am-press flex items-center justify-between rounded-control border-hair border-line px-3 py-2.5 text-left text-body-sm text-bad hover:border-bad disabled:opacity-50">
                <span><b className="block font-semibold">Delete the account</b><span className="text-fg-2">Works, chats and unsigned agreements go too</span></span>
              </button>
            </aside>
          )}
        </div>
      </main>

      <WorkSheet w={(works || []).find(w => w.id === open) || null} canHide={canHide} artist={null}
        onClose={() => setOpen(null)}
        onChanged={(wid, next) => { setWorks(ws => (ws || []).flatMap(w => w.id !== wid ? [w] : next ? [next] : [])); if (!next) setOpen(null); }} />

      <Sheet open={sheet === "role"} onClose={() => setSheet(null)} title={`${name}'s role`} description="It changes their tabs and what they can post."
        footer={<><Button variant="ghost" onClick={() => setSheet(null)}>Cancel</Button><Button variant="primary" disabled={busy || role === roleOf(p?.role)} onClick={saveRole}>Save</Button></>}>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Role">
          {ROLES.map(r => (
            <button key={r.key} type="button" role="radio" aria-checked={role === r.key} onClick={() => setRole(r.key)}
              className={cn("am-press flex flex-col rounded-control border-outline px-4 py-3 text-left", role === r.key ? "border-ink bg-mango-soft" : "border-line bg-surface")}>
              <b className="text-body font-semibold">{r.name}</b>
              <span className="text-body-sm text-fg-2">{{ artist: "Adds works, offers them to places, sells.", venue: "Has walls, asks artists, signs deals.", curator: "Runs projects and invites artists." }[r.key]}</span>
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === "hide"} onClose={() => setSheet(null)} title={allHidden ? "Show all their works again?" : `Hide all ${works?.length || 0} works?`}
        description={allHidden ? "They come back on their page, in Explore and for venues." : "They disappear from their page, Explore and venues. Deals and agreements keep them. They see a note on each work."}
        footer={<><Button variant="ghost" onClick={() => setSheet(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={hideAll}>{allHidden ? "Show them" : "Hide them"}</Button></>} />

      <Sheet open={sheet === "delete"} onClose={() => setSheet(null)} title={`Delete ${name}'s account?`}
        description="This can't be undone."
        footer={<><Button variant="ghost" onClick={() => setSheet(null)}>Cancel</Button><Button variant="danger" disabled={busy || typed.trim().replace(/^@/, "") !== (p?.username || name)} onClick={remove}>Delete for good</Button></>}>
        <div className="flex flex-col gap-3 pb-4 text-body-sm">
          <div><b className="block font-semibold">Deleted</b><ul className="list-disc pl-5 text-fg-2">{goes.map(g => <li key={g}>{g}</li>)}</ul></div>
          {stays.length > 0 && <div><b className="block font-semibold">Also</b><ul className="list-disc pl-5 text-fg-2">{stays.map(g => <li key={g}>{g}</li>)}</ul></div>}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-label font-semibold">Type <b>{p?.username || name}</b> to go on</span>
          <input value={typed} onChange={e => setTyped(e.target.value)} className="h-11 rounded-control border-outline border-ink bg-surface px-3 text-body" aria-label="Type their username" />
        </label>
      </Sheet>
    </AdminFrame>
  );
}

type Act = { kind: "deal" | "sale"; id: string; at: string; other: string | null; what: string | null; n_works: number; status: string; amount: number | null; currency: string | null };

const DEAL_STATUS: Record<string, string> = { sent: "Offer sent", interested: "Interested", declined: "Declined", withdrawn: "Taken back", agreement_sent: "Agreement sent", signed: "Signed" };

function ActivityTable({ id, title, rows, acts, empty, kind }: { id: string; title: string; rows: Act[]; acts: Act[] | null | "missing"; empty: string; kind: "deal" | "sale" }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="font-display text-h2">{title}{Array.isArray(acts) && rows.length ? ` · ${rows.length}` : ""}</h2>
      {acts === null ? <div className="mt-3 h-24 animate-pulse rounded-card bg-sunken" />
        : acts === "missing" ? <p className="mt-3 rounded-card border-hair border-dashed border-line px-4 py-6 text-body-sm text-fg-2">Run database/migrations/20261222_admin_activity.sql in Supabase to see this list.</p>
        : rows.length === 0 ? <p className="mt-3 rounded-card border-hair border-dashed border-line px-4 py-6 text-center text-body-sm text-fg-2">{empty}</p>
        : (
          <table className="mt-3 w-full overflow-hidden rounded-card border-hair border-line bg-surface text-left text-body-sm">
            <thead className="bg-sunken text-caption font-bold uppercase tracking-wide text-fg-3">
              <tr>
                <th className="px-4 py-2">{kind === "deal" ? "With" : "Buyer"}</th>
                <th className="px-4 py-2">Work</th>
                <th className="px-4 py-2">Status</th>
                {kind === "sale" && <th className="px-4 py-2 text-right">Price</th>}
                <th className="px-4 py-2 text-right">{kind === "deal" ? "Last change" : "Date"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(r => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 font-semibold">{r.other || "Not added"}</td>
                  <td className="px-4 py-2.5">{r.what || (kind === "sale" ? "A work not in Artomango" : "—")}{r.n_works > 1 ? ` + ${r.n_works - 1} more` : ""}</td>
                  <td className="px-4 py-2.5">{kind === "deal" ? DEAL_STATUS[r.status] || r.status : r.status === "completed" ? "Paid" : r.status === "cancelled" ? "Cancelled" : "Waiting"}</td>
                  {kind === "sale" && <td className="px-4 py-2.5 text-right tabular-nums">{r.amount != null ? formatMoney(Number(r.amount), r.currency || "CZK") : "—"}</td>}
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatDate(r.at, "en")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
    </section>
  );
}
