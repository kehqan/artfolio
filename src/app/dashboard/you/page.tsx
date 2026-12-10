"use client";
// You: my page and my business (canvas frame AR-YOU, handoff section 8).
// Replaces the avatar menu, Studio's site tabs, Sales, Planner and Profile.
// One list split by headings; each row drills down one level.
import { useEffect, useState } from "react";
import {
  CalendarDays, Globe, Tag, Wallet, UserRound, Bell, ImageIcon, LayoutGrid, FolderOpen, QrCode as QrIcon, Share2, Users, MoreHorizontal,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { useJourney } from "@/components/journey/JourneyProvider";
import { QrCode } from "@/components/labels/QrCode";
import { Avatar, ListSection, Row, RowIcon, Sheet, Skeleton } from "@/components/ui";
import { useKept, useRefresh } from "@/lib/kept";

type Profile = { full_name?: string | null; role?: string | null; avatar_url?: string | null; username?: string | null };

export default function YouPage() {
  const { t } = useT();
  const { toast } = useJourney();
  // Kept across tab switches (lib/kept).
  const [profile, setProfile] = useKept<Profile | null>("you:profile", null);
  const [loaded, setLoaded] = useKept<boolean>("you:loaded", false);
  const [unread, setUnread] = useKept<number>("you:unread", 0);
  const [qr, setQr] = useState(false);

  useRefresh("you", () => {
    const supabase = createClient();
    return supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoaded(true); return; }
      const [{ data }, { count }] = await Promise.all([
        supabase.from("profiles").select("full_name,role,avatar_url,username").eq("id", user.id).single(),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("read", false),
      ]);
      setProfile(data);
      setUnread(count || 0);
      setLoaded(true);
    });
  });

  const role = profile?.role === "venue" || profile?.role === "gallery" ? "venue" : profile?.role === "curator" ? "curator" : "artist";
  const origin = typeof window !== "undefined" ? window.location.origin : "https://artomango.com";
  const siteUrl = profile?.username ? `${origin}/${profile.username}` : null;
  const shortUrl = siteUrl?.replace(/^https?:\/\//, "");

  async function share() {
    if (!siteUrl) return;
    try {
      if (navigator.share) { await navigator.share({ title: profile?.full_name || "Artomango", url: siteUrl }); return; }
    } catch (e: any) { if (e?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(siteUrl); toast({ title: t("common.copied"), body: shortUrl, tone: "ok" }); } catch {}
  }

  const icon = (I: typeof Globe) => <RowIcon><I size={18} aria-hidden /></RowIcon>;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      {/* Who you are + your page (AR-YOU) */}
      <header className="flex flex-col items-center gap-2 pt-4 text-center">
        {loaded ? <Avatar size="xl" src={profile?.avatar_url} name={profile?.full_name || "Artomango"} /> : <Skeleton className="h-20 w-20 rounded-full" />}
        {loaded ? (
          <>
            <h1 className="font-display text-h1 leading-tight text-fg">{profile?.full_name || t("you.title")}</h1>
            {shortUrl && <a href={siteUrl!} target="_blank" rel="noreferrer" className="font-ui text-body-sm text-fg-2 hover:text-fg">{shortUrl}</a>}
          </>
        ) : (<><Skeleton className="h-8 w-48" /><Skeleton className="h-4 w-32" /></>)}
      </header>
      {siteUrl && role !== "curator" && (
        <div className="flex gap-3">
          <button type="button" onClick={share} className="am-press inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-control font-bold text-on-mango shadow-hard-1">
            <Share2 size={18} aria-hidden /> {t("you.share")}
          </button>
          <button type="button" onClick={() => setQr(true)} aria-label={t("you.qr")} className="am-press grid h-14 w-14 place-items-center rounded-control border-outline border-ink bg-surface text-fg shadow-hard-1">
            <QrIcon size={20} aria-hidden />
          </button>
        </div>
      )}

      {role === "artist" && (
        <ListSection>
          <Row lead={icon(LayoutGrid)} title={t("you.site")} sub={t("you.site_sub")} href="/dashboard/site" />
          <Row lead={icon(Wallet)} title={t("you.sales")} sub={t("you.sales_sub")} href="/dashboard/sales" />
          <Row lead={icon(CalendarDays)} title={t("you.calendar")} sub={t("you.calendar_sub")} href="/dashboard/calendar" />
          <Row lead={icon(Tag)} title={t("you.labels")} sub={t("you.labels_sub")} href="/dashboard/labels" />
        </ListSection>
      )}

      {role === "venue" && (
        <ListSection>
          <Row lead={icon(LayoutGrid)} title={t("you.site")} sub={t("you.site_sub")} href="/dashboard/site" />
          <Row lead={icon(ImageIcon)} title={t("you.collection")} sub={t("you.collection_sub")} href="/dashboard/works" />
          <Row lead={icon(CalendarDays)} title={t("you.calendar")} sub={t("you.calendar_sub")} href="/dashboard/calendar" />
          <Row lead={icon(Tag)} title={t("you.labels")} sub={t("you.labels_sub")} href="/dashboard/labels" />
        </ListSection>
      )}

      {role === "curator" && (
        <ListSection>
          <Row lead={icon(FolderOpen)} title={t("you.projects")} sub={t("you.projects_sub")} href="/dashboard/projects" />
          <Row lead={icon(CalendarDays)} title={t("you.calendar")} sub={t("you.calendar_sub")} href="/dashboard/calendar" />
        </ListSection>
      )}

      <ListSection>
        {unread > 0 && (
          <Row lead={icon(Bell)} title={t("you.updates")} href="/dashboard/you/updates"
            trail={<span className="grid h-6 min-w-6 place-items-center rounded-pill border-outline border-ink bg-mango px-1.5 text-caption font-bold text-on-mango">{unread > 9 ? "9+" : unread}</span>} />
        )}
        <Row lead={icon(UserRound)} title={t("you.profile")} href="/dashboard/you/profile" />
        <Row lead={icon(Users)} title={t("me.invite")} href="/dashboard/you/invite" />
        <Row lead={icon(MoreHorizontal)} title={t("you.settings")} href="/dashboard/you/settings" />
      </ListSection>

      <Sheet open={qr} onClose={() => setQr(false)} title={t("you.qr")} description={t("you.qr_hint")}>
        {siteUrl && (
          <div className="flex flex-col items-center gap-3 pb-2">
            <QrCode value={siteUrl} className="h-auto w-full max-w-[280px] rounded-card border-outline border-ink" title={shortUrl} />
            <span className="font-ui text-body font-semibold text-fg">{shortUrl}</span>
          </div>
        )}
      </Sheet>
    </div>
  );
}
