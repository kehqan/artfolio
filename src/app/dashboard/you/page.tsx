"use client";
// You: my page and my business (canvas frame AR-YOU, handoff section 8).
// Replaces the avatar menu, Studio's site tabs, Sales, Planner and Profile.
// One list split by headings; each row drills down one level.
import { useEffect, useState } from "react";
import {
  CalendarDays, Globe, Tag, Wallet, UserRound, Settings, Bell, ImageIcon, LayoutGrid, FolderOpen, QrCode as QrIcon, Share2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { useJourney } from "@/components/journey/JourneyProvider";
import { QrCode } from "@/components/labels/QrCode";
import { Avatar, Button, ListSection, Row, RowIcon, Sheet, Skeleton } from "@/components/ui";

type Profile = { full_name?: string | null; role?: string | null; avatar_url?: string | null; username?: string | null };

export default function YouPage() {
  const { t } = useT();
  const { toast } = useJourney();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [unread, setUnread] = useState(0);
  const [qr, setQr] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoaded(true); return; }
      const [{ data }, { count }] = await Promise.all([
        supabase.from("profiles").select("full_name,role,avatar_url,username").eq("id", user.id).single(),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("read", false),
      ]);
      setProfile(data);
      setUnread(count || 0);
      setLoaded(true);
    });
  }, []);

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
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-7">
      {/* Who you are + your page */}
      <header className="flex flex-col gap-4">
        <h1 className="font-display text-h1 text-fg">{t("you.title")}</h1>
        <div className="flex items-center gap-4 rounded-card border-outline border-ink bg-surface p-4 shadow-hard-1">
          {loaded ? <Avatar size="lg" src={profile?.avatar_url} name={profile?.full_name || "Artomango"} /> : <Skeleton className="h-16 w-16 rounded-full" />}
          <div className="flex min-w-0 flex-1 flex-col">
            {loaded ? (
              <>
                <span className="truncate font-display text-h2 text-fg">{profile?.full_name || t("you.title")}</span>
                {shortUrl && (
                  <a href={siteUrl!} target="_blank" rel="noreferrer" className="truncate font-ui text-body-sm font-semibold text-fg-2 underline decoration-mango decoration-2 underline-offset-4 hover:text-fg">
                    {shortUrl}
                  </a>
                )}
              </>
            ) : (
              <><Skeleton className="h-7 w-40" /><Skeleton className="mt-2 h-4 w-32" /></>
            )}
          </div>
        </div>
        {siteUrl && role !== "curator" && (
          <div className="flex gap-3">
            <Button variant="primary" className="am-press flex-1" onClick={share}><Share2 size={16} aria-hidden /> {t("you.share")}</Button>
            <Button variant="secondary" className="am-press" onClick={() => setQr(true)} aria-label={t("you.qr")}><QrIcon size={16} aria-hidden /> {t("you.qr")}</Button>
          </div>
        )}
      </header>

      {role === "artist" && (
        <>
          <ListSection title={t("you.section.page")}>
            <Row lead={icon(Globe)} title={t("you.site")} sub={t("you.site_sub")} href="/dashboard/site" />
            <Row lead={icon(Tag)} title={t("you.labels")} sub={t("you.labels_sub")} href="/dashboard/labels" />
            <Row lead={icon(CalendarDays)} title={t("you.calendar")} sub={t("you.calendar_sub")} href="/dashboard/calendar" />
          </ListSection>
          <ListSection title={t("you.section.business")}>
            <Row lead={icon(Wallet)} title={t("you.sales")} sub={t("you.sales_sub")} href="/dashboard/sales" />
          </ListSection>
        </>
      )}

      {role === "venue" && (
        <ListSection title={t("you.section.page")}>
          <Row lead={icon(Globe)} title={t("you.site")} sub={t("you.site_sub")} href="/dashboard/site" />
          <Row lead={icon(ImageIcon)} title={t("you.collection")} sub={t("you.collection_sub")} href="/dashboard/works" />
          <Row lead={icon(Tag)} title={t("you.labels")} sub={t("you.labels_sub")} href="/dashboard/labels" />
          <Row lead={icon(CalendarDays)} title={t("you.calendar")} sub={t("you.calendar_sub")} href="/dashboard/calendar" />
          <Row lead={icon(LayoutGrid)} title={t("you.walls")} sub={t("you.walls_sub")} href="/dashboard/walls" />
        </ListSection>
      )}

      {role === "curator" && (
        <ListSection title={t("you.section.page")}>
          <Row lead={icon(FolderOpen)} title={t("you.projects")} sub={t("you.projects_sub")} href="/dashboard/projects" />
          <Row lead={icon(CalendarDays)} title={t("you.calendar")} sub={t("you.calendar_sub")} href="/dashboard/calendar" />
        </ListSection>
      )}

      <ListSection title={t("you.section.account")}>
        <Row lead={icon(Bell)} title={t("you.updates")} sub={t("you.updates_sub")} href="/dashboard/you/updates"
          trail={unread > 0 ? <span className="grid h-6 min-w-6 place-items-center rounded-pill border-outline border-ink bg-mango px-1.5 text-caption font-bold text-on-mango">{unread > 9 ? "9+" : unread}</span> : undefined} />
        <Row lead={icon(UserRound)} title={t("you.profile")} sub={t("you.profile_sub")} href="/dashboard/profile" />
        <Row lead={icon(Settings)} title={t("you.settings")} sub={t("you.settings_sub")} href="/dashboard/you/settings" />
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
