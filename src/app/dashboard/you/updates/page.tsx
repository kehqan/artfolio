"use client";
// Updates: what the bell used to hold (sales, invites, news about your
// works). Messages and offers live in Inbox. Temporary home until Home's
// "This week" row and the Monday digest take these over (phases P1/P13).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { formatDate, formatTime } from "@/lib/format";
import { ButtonLink, ListSection, NeverEmpty, Row, Skeleton, cn } from "@/components/ui";

type Note = { id: string; type: string; title: string; body?: string | null; read: boolean; data?: any; created_at: string };

export default function UpdatesPage() {
  const { t, locale } = useT();
  const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[] | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setNotes([]); return; }
      setUid(user.id);
      const { data } = await supabase.from("notifications").select("id,type,title,body,read,data,created_at")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
      setNotes(data || []);
    });
  }, []);

  async function markAll() {
    if (!uid) return;
    setNotes(n => n?.map(x => ({ ...x, read: true })) ?? n); // instant; the write follows
    await createClient().from("notifications").update({ read: true }).eq("user_id", uid).eq("read", false);
  }

  async function open(n: Note) {
    if (n.type === "message" && n.data?.conversation_id) router.push(`/dashboard/inbox?c=${encodeURIComponent(n.data.conversation_id)}`);
    if (n.read) return;
    setNotes(list => list?.map(x => x.id === n.id ? { ...x, read: true } : x) ?? list);
    await createClient().from("notifications").update({ read: true }).eq("id", n.id);
  }

  const unread = notes?.filter(n => !n.read).length ?? 0;
  const when = (iso: string) => {
    const d = new Date(iso);
    const today = new Date().toDateString() === d.toDateString();
    return today ? formatTime(d, locale) : formatDate(d, locale);
  };

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-display text-h1 text-fg">{t("updates.title")}</h1>
        {unread > 0 && (
          <button type="button" onClick={markAll} className="am-press font-ui text-label font-semibold text-fg-2 underline decoration-mango decoration-2 underline-offset-4 hover:text-fg">
            {t("updates.mark_all")}
          </button>
        )}
      </div>

      {notes === null ? (
        <div className="flex flex-col gap-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[60px] w-full rounded-card" />)}</div>
      ) : notes.length === 0 ? (
        <NeverEmpty
          title={t("updates.empty_title")}
          body={t("updates.empty_body")}
          action={<ButtonLink href="/dashboard/inbox" variant="primary">{t("updates.open_inbox")}</ButtonLink>}
        />
      ) : (
        <ListSection>
          {notes.map(n => (
            <Row
              key={n.id}
              onClick={() => open(n)}
              chevron={false}
              lead={<span aria-hidden className={cn("block h-2.5 w-2.5 rounded-full", n.read ? "bg-n-200" : "border-outline border-ink bg-mango")} />}
              title={n.title}
              sub={n.body || undefined}
              trail={<span className="tabular-nums text-fg-3">{when(n.created_at)}</span>}
            />
          ))}
        </ListSection>
      )}
      <p className="font-ui text-body-sm text-fg-3">
        <Link href="/dashboard/inbox" className="underline decoration-mango decoration-2 underline-offset-4 hover:text-fg">{t("updates.open_inbox")}</Link>
      </p>
    </div>
  );
}
