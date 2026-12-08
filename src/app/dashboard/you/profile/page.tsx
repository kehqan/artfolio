"use client";
// Profile (canvas frame X-PROFILE): photo, name, link, one line about you,
// studio, Instagram. Each field saves when you leave it; no Save button.
// The older, longer form stays at /dashboard/profile ("All details").
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useT } from "@/lib/i18n";
import { RESERVED } from "@/lib/usernames";
import { IMAGE_CACHE_SECONDS, isPicture, photoProblem, prepareImage, uploadable } from "@/lib/image";

type Form = { full_name: string; username: string; bio: string; location: string; instagram: string; website: string };
type Key = keyof Form;
const EMPTY: Form = { full_name: "", username: "", bio: "", location: "", instagram: "", website: "" };

const field = "w-full rounded-control border-hair border-line bg-surface px-4 font-ui text-body text-fg outline-none transition-[border-color,box-shadow] duration-fast focus:border-ink focus:shadow-[0_0_0_1px_var(--color-ink,#111)]";

export default function ProfileEdit() {
  const { t } = useT();
  const { toast } = useJourney();
  const [me, setMe] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const saved = useRef<Form>(EMPTY);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<Partial<Record<Key, string>>>({});
  const [host, setHost] = useState("artomango.com");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHost(window.location.host);
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      setMe(user.id);
      const { data } = await sb.from("profiles").select("full_name, username, bio, location, instagram, website, avatar_url").eq("id", user.id).single();
      if (!data) return;
      const f: Form = {
        full_name: data.full_name || "", username: data.username || "", bio: data.bio || "",
        location: data.location || "", instagram: data.instagram ? `@${data.instagram}` : "", website: data.website || "",
      };
      setForm(f); saved.current = f; setAvatar(data.avatar_url || null);
    });
  }, []);

  const set = (k: Key) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm(f => ({ ...f, [k]: e.target.value }));
    setError(x => ({ ...x, [k]: undefined }));
  };

  async function commit(k: Key) {
    if (!me) return;
    const raw = form[k].trim();
    if (raw === saved.current[k].trim()) return;
    let value: string | null = raw || null;
    if (k === "full_name" && !raw) { setForm(f => ({ ...f, full_name: saved.current.full_name })); return; }
    if (k === "username") {
      const u = raw.toLowerCase().replace(/[^a-z0-9._-]/g, "");
      if (u.length < 3) { setError(x => ({ ...x, username: t("me.p.link_short") })); return; }
      if (RESERVED.has(u)) { setError(x => ({ ...x, username: t("me.p.link_taken") })); return; }
      value = u;
    }
    if (k === "instagram") value = raw.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/$/, "") || null;
    const { error: e } = await createClient().from("profiles").update({ [k]: value }).eq("id", me);
    if (e) {
      setError(x => ({ ...x, [k]: /username|duplicate|unique/i.test(e.message) ? t("me.p.link_taken") : t("me.p.not_saved") }));
      return;
    }
    const shown = k === "instagram" && value ? `@${value}` : value || "";
    saved.current = { ...saved.current, [k]: shown };
    setForm(f => ({ ...f, [k]: shown }));
    toast({ title: t("me.p.saved"), tone: "ok" });
  }

  async function upload(picked: File) {
    if (!me) return;
    if (!isPicture(picked)) { toast({ title: t("me.p.photo_type"), tone: "plain" }); return; }
    setUploading(true);
    const file = await prepareImage(picked, 800);
    if (!uploadable(file) || file.size > 10 * 1024 * 1024) { setUploading(false); toast({ title: photoProblem(picked), tone: "plain" }); return; }
    const sb = createClient();
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `avatars/${me}/avatar-${Date.now()}.${ext}`;
    const { error: e } = await sb.storage.from("avatars").upload(path, file, { upsert: false, contentType: file.type, cacheControl: IMAGE_CACHE_SECONDS });
    if (e) { setUploading(false); toast({ title: t("me.p.photo_failed"), tone: "plain" }); return; }
    const { data: { publicUrl } } = sb.storage.from("avatars").getPublicUrl(path);
    await sb.from("profiles").update({ avatar_url: publicUrl }).eq("id", me);
    setAvatar(publicUrl); setUploading(false);
    toast({ title: t("me.p.saved"), tone: "ok" });
  }

  const label = (k: Key, text: string, hint?: string) => (
    <div className="flex flex-col gap-1.5">
      <span className="px-1 font-ui text-label font-semibold text-fg-2">{text}</span>
      {k === "bio" ? (
        <textarea value={form.bio} onChange={set("bio")} onBlur={() => commit("bio")} rows={2} maxLength={160}
          placeholder={t("me.p.about_ph")} className={`${field} min-h-[84px] resize-none py-3`} />
      ) : k === "username" ? (
        <label className="flex h-14 w-full items-center rounded-control border-hair border-line bg-surface px-4 transition-[border-color,box-shadow] duration-fast focus-within:border-ink focus-within:shadow-[0_0_0_1px_var(--color-ink,#111)]">
          <span className="shrink-0 font-ui text-body text-fg-3">{host}/</span>
          <input value={form.username} onChange={set("username")} onBlur={() => commit("username")} autoCapitalize="none" autoCorrect="off" spellCheck={false}
            aria-label={t("me.p.link")} className="h-full min-w-0 flex-1 bg-transparent font-ui text-body font-semibold text-fg outline-none" />
        </label>
      ) : (
        <input value={form[k]} onChange={set(k)} onBlur={() => commit(k)} className={`${field} h-14`}
          placeholder={k === "instagram" ? "@" : k === "location" ? t("me.p.studio_ph") : undefined}
          inputMode={k === "website" ? "url" : undefined} autoCapitalize={k === "instagram" || k === "website" ? "none" : undefined} />
      )}
      {error[k] ? <span role="alert" className="px-1 font-ui text-caption text-bad">{error[k]}</span>
        : hint ? <span className="px-1 font-ui text-caption text-fg-3">{hint}</span> : null}
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <h1 className="font-display text-h1 leading-tight text-fg">{t("you.profile")}</h1>
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => fileRef.current?.click()} className="am-press relative" aria-label={t("me.p.photo")}>
          <Avatar size="xl" src={avatar} name={form.full_name || "Artomango"} className="border-outline border-ink" />
          <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-pill border-outline border-ink bg-surface"><Camera size={14} aria-hidden /></span>
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="font-ui text-body font-semibold text-fg underline underline-offset-4">
          {uploading ? t("me.p.uploading") : t("me.p.photo")}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
      </div>
      {label("full_name", t("me.p.name"))}
      {label("username", t("me.p.link"), t("me.p.link_hint"))}
      {label("bio", t("me.p.about"))}
      {label("location", t("me.p.studio"))}
      {label("instagram", "Instagram")}
      {label("website", t("me.p.website"))}
      <Link href="/dashboard/profile" className="self-start px-1 pt-2 font-ui text-body-sm font-semibold text-fg-2 underline underline-offset-4 hover:text-fg">{t("me.p.all")}</Link>
    </div>
  );
}
