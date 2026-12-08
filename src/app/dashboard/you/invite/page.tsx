"use client";
// Invite artists (canvas frame X-INVITE): your own link with a QR, share it,
// and see who joined with it (profiles.referred_by, set at sign-up).
import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { QrCode } from "@/components/labels/QrCode";
import { ListSection, NeverEmpty, Row, Skeleton } from "@/components/ui";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useT } from "@/lib/i18n";
import { shortDay } from "@/lib/format";

type Joined = { id: string; full_name: string | null; created_at: string };

export default function InvitePage() {
  const { t, locale } = useT();
  const { toast } = useJourney();
  const [username, setUsername] = useState<string | null>(null);
  const [joined, setJoined] = useState<Joined[] | null>(null);
  const [origin, setOrigin] = useState("https://artomango.com");

  useEffect(() => {
    setOrigin(window.location.origin);
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const [{ data: me }, { data: list }] = await Promise.all([
        sb.from("profiles").select("username").eq("id", user.id).single(),
        sb.from("profiles").select("id, full_name, created_at").eq("referred_by", user.id).order("created_at", { ascending: false }).limit(50),
      ]);
      setUsername(me?.username || null);
      setJoined((list || []) as Joined[]);
    });
  }, []);

  const link = username ? `${origin}/i/${encodeURIComponent(username)}` : null;
  const shown = link?.replace(/^https?:\/\//, "");
  const text = link ? t("me.i.message", { link }) : "";

  async function share() {
    if (!link) return;
    try { if (navigator.share) { await navigator.share({ text, url: link }); return; } } catch (e: any) { if (e?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(link); toast({ title: t("common.copied"), body: shown, tone: "ok" }); } catch {}
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-h1 leading-tight text-fg">{t("me.invite")}</h1>
        <p className="font-ui text-body text-fg-2">{t("me.i.line")}</p>
      </header>

      <div className="flex items-center gap-4 rounded-card border-outline border-ink bg-surface p-4 shadow-hard-1">
        {link ? <QrCode value={link} className="h-24 w-24 shrink-0" title={shown} /> : <Skeleton className="h-24 w-24 shrink-0" />}
        <div className="flex min-w-0 flex-col gap-1">
          <span className="break-all font-display text-h3 leading-tight text-fg">{shown || " "}</span>
          <span className="font-ui text-body-sm text-fg-2">{t("me.i.card")}</span>
        </div>
      </div>

      <div className="flex gap-3">
        <button type="button" onClick={share} disabled={!link}
          className="am-press inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-control font-bold text-on-mango shadow-hard-1 disabled:opacity-60">
          <Share2 size={18} aria-hidden /> {t("me.i.share")}
        </button>
        <a href={link ? `https://wa.me/?text=${encodeURIComponent(text)}` : undefined} target="_blank" rel="noreferrer"
          className="am-press inline-flex h-14 flex-1 items-center justify-center rounded-control border-outline border-ink bg-surface font-ui text-control font-bold text-fg shadow-hard-1">
          WhatsApp
        </a>
      </div>

      {joined === null ? <Skeleton className="h-32 rounded-card" /> : joined.length ? (
        <ListSection title={t("me.i.joined")}>
          {joined.map(j => <Row key={j.id} title={j.full_name || t("pj.artist")} sub={j.created_at ? t("me.i.joined_on", { date: shortDay(j.created_at, locale) }) : undefined} />)}
        </ListSection>
      ) : (
        <NeverEmpty exampleLabel={t("common.example")}
          example={<div className="flex flex-col"><span className="font-ui text-body font-semibold text-fg">Tomáš R.</span><span className="font-ui text-body-sm text-fg-3">{t("me.i.joined_on", { date: shortDay("2026-12-02", locale) })}</span></div>}
          title={t("me.i.none")} body={t("me.i.none_line")} />
      )}
    </div>
  );
}
