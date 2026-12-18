"use client";
// Agreements (frame X-AGREEMENTS): every agreement, signed and open, what
// needs your signature first. For artists it is the third Sales segment.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Clock, Pencil, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ButtonLink, NeverEmpty, SearchField, Skeleton, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { shortDay } from "@/lib/format";
import { SalesHeader } from "../sales/SalesHeader";
import { fold } from "@/lib/fold";

type Contract = {
  id: string; contract_type: string; status: string; title: string; reference_number?: string | null;
  initiator_id: string; initiator_name: string; initiator_role: string;
  counterparty_id?: string | null; counterparty_name: string; counterparty_role: string;
  counterparty_token?: string | null; counterparty_email?: string | null;
  start_date?: string | null; end_date?: string | null; venue_name?: string | null;
  initiator_signed_at?: string | null; counterparty_signed_at?: string | null; executed_at?: string | null; created_at: string;
};

function needsMe(c: Contract, me: string) {
  if (c.status === "draft" || c.status === "cancelled" || c.status === "expired" || c.executed_at) return false;
  return c.initiator_id === me ? !c.initiator_signed_at : !c.counterparty_signed_at;
}

function Row({ c, me }: { c: Contract; me: string }) {
  const { t, locale } = useT();
  const [copied, setCopied] = useState(false);
  const mine = c.initiator_id === me;
  const them = mine ? c.counterparty_name : c.initiator_name;
  const todo = needsMe(c, me);
  const signed = c.status === "signed" || !!c.executed_at;
  const ended = signed && !!c.end_date && c.end_date < new Date().toISOString().slice(0, 10);
  const closed = c.status === "cancelled" || c.status === "expired";
  const canShare = mine && !c.executed_at && !closed && c.status !== "draft" && !c.counterparty_signed_at;
  const day = (d: string) => shortDay(d, locale);
  const line = todo ? t("agr.your_sign")
    : ended ? t("agr.ended", { date: day(c.end_date!) })
    : signed ? [t("agr.signed_on", { date: day((c.executed_at || c.counterparty_signed_at || c.created_at)!) }), c.end_date ? t("agr.until", { date: day(c.end_date) }) : null].filter(Boolean).join(" · ")
    : closed ? t("agr.closed")
    : c.status === "draft" ? t("agr.draft")
    : t("agr.their_sign", { who: them || t("agr.them") });
  const Icon = todo ? Pencil : signed ? Check : closed ? X : Clock;

  function copyLink(e: React.MouseEvent) {
    e.preventDefault();
    const url = `${window.location.origin}/contracts/sign/${c.id}${c.counterparty_token ? `?t=${encodeURIComponent(c.counterparty_token)}` : ""}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <li className="border-b-hair border-line last:border-b-0">
      <Link href={`/dashboard/contracts/${c.id}`} className={cn("am-press flex min-h-[64px] items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken", closed && "opacity-60")}>
        <Icon size={18} aria-hidden className={cn("shrink-0", todo ? "text-fg" : "text-fg-3")} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 font-ui text-body font-semibold text-fg">{[them, c.title].filter(Boolean).join(" · ")}</span>
          <span className="truncate font-ui text-body-sm text-fg-3">{line}</span>
        </span>
        {todo ? <span className="shrink-0 font-ui text-label font-bold text-fg">{t("agr.sign")}</span>
          : canShare ? (
            <button type="button" onClick={copyLink} aria-live="polite" className="shrink-0 rounded-control px-2 py-1.5 font-ui text-caption font-semibold text-fg-2 hover:bg-surface hover:text-fg">
              {copied ? t("common.copied") : t("agr.link")}
            </button>
          ) : null}
        <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-3" />
      </Link>
    </li>
  );
}

export default function PapersPage() {
  const [me, setMe] = useState("");
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("artist");
  const { t } = useT();

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoading(false); return; }
      setMe(user.id);
      const { data, error: err } = await sb.from("contracts").select("*")
        .or(`initiator_id.eq.${user.id},counterparty_id.eq.${user.id}`)
        .order("created_at", { ascending: false });
      if (err) setError(t("agr.load_error"));
      sb.from("profiles").select("role").eq("id", user.id).single().then(({ data: p }) => setRole(p?.role || "artist"));
      setContracts((data || []) as Contract[]);
      setLoading(false);
    });
  }, []);

  const q = search.toLowerCase().trim();
  const list = contracts
    .filter(c => !q || [c.title, c.counterparty_name, c.initiator_name, c.venue_name, c.reference_number].some(v => fold(v).includes(fold(q))))
    .sort((a, b) => Number(needsMe(b, me)) - Number(needsMe(a, me)));

  const isArtist = role !== "venue" && role !== "gallery" && role !== "curator";

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-5">
      <SalesHeader tab="agreements" tabs={isArtist} line={t("agr.line")} />

      {error && <p role="alert" className="font-ui text-body-sm text-bad">{error}</p>}

      {contracts.length > 8 && <SearchField value={search} onChange={setSearch} placeholder={t("agr.search")} />}

      {loading ? (
        <div className="flex flex-col gap-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-16 rounded-card" />)}</div>
      ) : contracts.length === 0 ? (
        <NeverEmpty exampleLabel={t("common.example")}
          example={<div className="flex items-center gap-3"><Check size={18} aria-hidden className="text-fg-3" /><div className="flex flex-col"><span className="font-ui text-body font-semibold text-fg">Kavárna Mlýnek · Evening Water</span><span className="font-ui text-body-sm text-fg-3">{t("agr.example_line")}</span></div></div>}
          title={t("agr.empty")} body={t("agr.empty_line")}
          action={<ButtonLink href="/dashboard/inbox/deals" variant="primary">{t("agr.see_deals")}</ButtonLink>}
          secondary={<ButtonLink href="/dashboard/contracts/new" variant="secondary"><Plus size={15} aria-hidden /> {t("agr.new")}</ButtonLink>} />
      ) : list.length === 0 ? (
        <p className="rounded-card bg-sunken px-4 py-6 text-center font-ui text-body-sm text-fg-2">{t("col.no_match")}</p>
      ) : (
        <ul className="am-stagger overflow-hidden rounded-card border-hair border-line bg-surface">{list.map(c => <Row key={c.id} c={c} me={me} />)}</ul>
      )}

      {!loading && contracts.length > 0 && (
        <>
          <p className="rounded-card bg-sunken px-4 py-3 font-ui text-body-sm text-fg-2">{t("agr.note")}</p>
          <ButtonLink href="/dashboard/contracts/new" variant="secondary" className="am-press self-start"><Plus size={15} aria-hidden /> {t("agr.new")}</ButtonLink>
        </>
      )}
    </div>
  );
}
