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
import { formatAgo, formatDate } from "@/lib/format";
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

  useEffect(() => {
    const sb = createClient();
    sb.auth.getSession().then(({ data }) => setMe(data.session?.user.id || null));
    loadPeople(sb, id).then(r => { setP(r.people[0] || null); setFull(r.full); setRole(roleOf(r.people[0]?.role)); });
    loadWorks(sb, { user: id }).then(r => { setWorks(r.works); setCanHide(r.canHide); });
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

  const tiles = [
    { label: "Works", value: works?.length ?? "–", sub: hiddenCount ? `${hiddenCount} hidden by you` : `${(works || []).filter(w => w.visibility_online === "private").length} only me` },
    { label: "Deals", value: full ? p?.deals ?? 0 : "–", sub: full ? `${p?.signed_deals ?? 0} signed` : "needs the SQL" },
    { label: "Sales", value: full ? p?.sales ?? 0 : "–", sub: "recorded" },
    { label: "Wall labels", value: full ? p?.labels ?? 0 : "–", sub: "made" },
  ];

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
          {tiles.map(x => (
            <div key={x.label} className="flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-4">
              <span className="text-label font-bold text-fg-2">{x.label}</span>
              <b className="font-display text-[40px] font-black leading-10 tabular-nums">{x.value}</b>
              <span className="text-label font-semibold text-fg-2">{x.sub}</span>
            </div>
          ))}
        </div>

        <div className="grid gap-5 pt-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section>
            <h2 className="font-display text-h2">Their works</h2>
            <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-3 md:grid-cols-4">
              {works === null && Array.from({ length: 4 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-card bg-sunken" />)}
              {(works || []).map(w => <WorkTile key={w.id} w={w} onOpen={() => setOpen(w.id)} />)}
            </div>
            {works?.length === 0 && <p className="rounded-card border-hair border-dashed border-line px-4 py-8 text-center text-body-sm text-fg-2">{roleOf(p?.role) === "artist" ? "No works yet. Artists who haven't added a work after a week get the reminder email." : "No works: venues and curators don't upload their own."}</p>}
          </section>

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
        description="This can't be undone. Their works, photos, chats and agreements that aren't signed by both sides are deleted. Signed agreements stay for the other side."
        footer={<><Button variant="ghost" onClick={() => setSheet(null)}>Cancel</Button><Button variant="danger" disabled={busy || typed.trim().replace(/^@/, "") !== (p?.username || name)} onClick={remove}>Delete for good</Button></>}>
        <label className="flex flex-col gap-1.5">
          <span className="text-label font-semibold">Type <b>{p?.username || name}</b> to go on</span>
          <input value={typed} onChange={e => setTyped(e.target.value)} className="h-11 rounded-control border-outline border-ink bg-surface px-3 text-body" aria-label="Type their username" />
        </label>
      </Sheet>
    </AdminFrame>
  );
}
