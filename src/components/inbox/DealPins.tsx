"use client";
// Inbox's top (handoff AR-INBOX): deals where it's your turn, pinned above
// the conversations, each with its 4-step track. "All deals" opens the full
// list one level down.
import { useKept, useRefresh } from "@/lib/kept";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { type DealView, dealLink, isClosed, loadDeals, needsMe, stepIndex } from "@/lib/deals";
import { ListSection, Row, RowIcon, cn } from "@/components/ui";
import { Handshake } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

type Pins = { me: string; mine: DealView[]; open: number; unsigned: string[] };

export function useDealPins() {
  // Shared by the tab bar badge and Inbox, kept across tab switches (lib/kept).
  const [p, setP] = useKept<Pins | null>("deals:pins", null);
  useRefresh("deals:pins", async () => {
    const sb = createClient();
    await sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const list = (await loadDeals(sb, user.id).catch(() => null)) || [];
      const contracts = list.filter(d => d.status === "agreement_sent" && d.contract_id).map(d => d.contract_id!) as string[];
      const unsigned = new Set<string>();
      if (contracts.length) {
        const { data } = await sb.from("contracts").select("id,status,initiator_id,initiator_signed_at,counterparty_signed_at").in("id", contracts);
        (data || []).forEach((c: any) => {
          if (c.status === "cancelled") return;
          const mine = c.initiator_id === user.id ? c.initiator_signed_at : c.counterparty_signed_at;
          if (!mine) unsigned.add(c.id);
        });
      }
      const live = list.filter(d => !isClosed(d) && d.status !== "signed");
      const mine = live.filter(d => needsMe(d, user.id) && (d.status !== "agreement_sent" || (d.contract_id && unsigned.has(d.contract_id))));
      setP({ me: user.id, mine, open: live.length, unsigned: Array.from(unsigned) });
    });
  });
  return p;
}

const STEP_KEYS: MessageKey[] = ["deal.step.offered", "deal.step.interested", "deal.step.agreement", "deal.step.signed"];

export function DealPins({ pins }: { pins: Pins | null }) {
  const { t, tn } = useT();
  if (!pins) return null;
  return (
    <div className="flex flex-col gap-3">
      {pins.mine.map(d => <DealCard key={d.id} d={d} me={pins.me} />)}
      {/* Desktop: a row here. Phones: the round Deals button in the corner (DealsButton). */}
      <div className="hidden md:block">
        <ListSection>
          <Row lead={<RowIcon><Handshake size={18} aria-hidden /></RowIcon>} title={t("inbox.deals")}
            sub={pins.open ? tn("inbox.deals_sub", pins.open) : t("inbox.deals_none")} href="/dashboard/inbox/deals" />
        </ListSection>
      </div>
    </div>
  );
}

/** Phones: All deals sits in the bottom corner, under the thumb, right above
 *  the tab bar (like Instagram's corner button), instead of at the top. */
export function DealsButton({ pins }: { pins: Pins | null }) {
  const { t } = useT();
  const n = pins?.open ?? 0;
  return (
    <Link href="/dashboard/inbox/deals" aria-label={t("inbox.deals")}
      className="am-press am-pop fixed right-4 z-[80] inline-flex h-14 items-center gap-2 rounded-pill border-outline border-ink bg-mango pl-4 pr-5 font-ui text-label font-bold text-on-mango shadow-hard-2 md:hidden bottom-[calc(var(--tabbar-space)+1rem)]">
      <Handshake size={20} aria-hidden />
      {t("inbox.deals")}
      {n > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-pill bg-ink px-1.5 text-caption tabular-nums text-on-inverse">{n}</span>}
    </Link>
  );
}

function DealCard({ d, me }: { d: DealView; me: string }) {
  const { t } = useT();
  const step = stepIndex(d.status);
  const n = d.artwork_ids.length;
  const work = n === 1 ? (d.works[0]?.title || "") : t("deal.works_n", { n });
  const iAmVenue = d.venue_id === me;
  const line = d.status === "agreement_sent" ? t("deal.sign", { work })
    : d.status === "interested" ? t("deal.send_agreement", { work })
    : iAmVenue ? t("deal.offered_you", { work }) : t("deal.answer", { work });
  const href = d.status === "agreement_sent" && d.contract_id ? `/dashboard/contracts/${d.contract_id}` : dealLink(d.id);
  const img = d.works[0]?.images?.[0];
  return (
    <Link href={href} className="am-press flex flex-col gap-4 rounded-card border-outline border-ink bg-mango-soft p-4 shadow-hard-2">
      <span className="flex items-start gap-4">
        <span className="h-16 w-14 shrink-0 overflow-hidden rounded-control border-hair border-line bg-surface">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img src={img} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="w-fit rounded-pill bg-mango px-2.5 py-0.5 font-ui text-caption font-bold text-on-mango">{t("next.your_turn")}</span>
          <span className="truncate font-ui text-h3 font-bold text-fg">{d.other?.full_name || "—"}</span>
          <span className="font-ui text-body-sm text-fg-2">{line}</span>
        </span>
      </span>
      <ol className="grid grid-cols-4 gap-2" aria-label={t(STEP_KEYS[Math.max(step, 0)])}>
        {STEP_KEYS.map((k, i) => (
          <li key={k} className="flex flex-col gap-1.5">
            <span aria-hidden className={cn("h-2 rounded-pill",
              i < step ? "bg-ink" : i === step ? "border-outline border-ink bg-mango" : "bg-line")} />
            <span className={cn("truncate font-ui text-caption", i === step ? "font-bold text-fg" : i < step ? "text-fg" : "text-fg-3")}>{t(k)}</span>
          </li>
        ))}
      </ol>
    </Link>
  );
}
