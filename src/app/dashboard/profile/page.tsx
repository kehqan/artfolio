"use client";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { DeleteAccount } from "@/components/DeleteAccount";
import PlacesAutocomplete from "@/components/PlacesAutocomplete";
import {
  Building2, Camera, Check, Copy, ExternalLink, Globe, Instagram, Linkedin, Mail, MessageCircle, Palette,
} from "lucide-react";
import {
  Alert, Avatar, Button, ButtonLink, Card, Field, Input, Label, PageHeader, Select, Skeleton, Switch, Tabs, Textarea, cn,
} from "@/components/ui";
import { RESERVED } from "@/lib/usernames";
import { IMAGE_CACHE_SECONDS, isPicture, photoProblem, prepareImage, uploadable } from "@/lib/image";

// Names that are pages of the app, so they can't be someone's address.
type Tab = "profile" | "links" | "invite";

const VENUE_TYPES = ["Gallery", "Café", "Restaurant", "Hotel", "Office", "Cultural center", "Studio", "Pop-up space", "Museum", "Theater"];
const isVenueRole = (r?: string) => r === "venue" || r === "gallery";

type Form = {
  full_name: string; username: string; bio: string; location: string;
  website: string; role: string; instagram: string; behance: string; linkedin: string;
  venue_name: string; venue_type: string;
};
const EMPTY: Form = {
  full_name: "", username: "", bio: "", location: "", website: "", role: "artist",
  instagram: "", behance: "", linkedin: "", venue_name: "", venue_type: "",
};

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  return {
    copied,
    copy: (key: string, text: string) => {
      navigator.clipboard?.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(c => (c === key ? null : c)), 2000);
    },
  };
}

/** Input with a fixed prefix, e.g. instagram.com/ */
function PrefixInput({ prefix, icon, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { prefix?: string; icon: React.ReactNode }) {
  return (
    <div className="flex h-10 items-center gap-2 rounded-control border-hair border-line-strong bg-surface px-3 transition-[border-color,box-shadow] duration-fast hover:border-n-400 focus-within:border-ink focus-within:shadow-hard-1">
      <span className="shrink-0 text-fg-3">{icon}</span>
      {prefix && <span className="shrink-0 font-ui text-control text-fg-3">{prefix}</span>}
      <input {...props} className="min-w-0 flex-1 bg-transparent font-ui text-control text-fg outline-none placeholder:text-fg-3" />
    </div>
  );
}

function CopyRow({ value, copied, onCopy, openHref }: { value: string; copied: boolean; onCopy: () => void; openHref?: string }) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <code className="min-w-0 flex-1 truncate rounded-control bg-sunken px-3 py-2.5 font-code text-body-sm text-fg">{value}</code>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onCopy} aria-live="polite">
          {copied ? <><Check size={15} aria-hidden /> {t("pf.copied")}</> : <><Copy size={15} aria-hidden /> {t("pf.copy")}</>}
        </Button>
        {openHref && (
          <a href={openHref} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-control px-3 font-ui text-control font-semibold text-fg-2 hover:bg-sunken hover:text-fg">
            <ExternalLink size={15} aria-hidden /> {t("pf.open")}
          </a>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
export default function ProfilePage() {
  const { t } = useT();
  const sb = createClient();
  const [tab, setTab] = useState<Tab>("profile");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form>(EMPTY);
  const [savedForm, setSavedForm] = useState<Form>(EMPTY);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [referralCount, setReferralCount] = useState(0);
  const [origin, setOrigin] = useState("");
  const [emails, setEmails] = useState<boolean | null>(null);
  const [news, setNews] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { copied, copy } = useCopy();

  useEffect(() => { setOrigin(window.location.origin); load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    sb.rpc("my_email_updates").then(({ data, error }) => setEmails(error ? null : data !== false));
    sb.rpc("my_email_news").then(({ data, error }) => setNews(error ? null : data !== false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleNews(on: boolean) {
    setNews(on);
    const { error } = await sb.rpc("set_email_news", { p_on: on });
    if (error) setNews(!on);
  }

  async function toggleEmails(on: boolean) {
    setEmails(on);
    const { error } = await sb.rpc("set_email_updates", { p_on: on });
    if (error) setEmails(!on);
  }

  async function load() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setLoading(false); return; }
    const [{ data }, { count }] = await Promise.all([
      // Not "*": nobody (not even the owner) reads profiles.email through the API.
      sb.from("profiles").select("id, full_name, username, bio, location, website, role, instagram, behance, linkedin, venue_name, venue_type, avatar_url, location_name, lat, lng, mediums, style_tags, years_active, art_styles_sought, curates, onboarding_done, referred_by, focus_mode_default, created_at, updated_at").eq("id", user.id).single(),
      sb.from("profiles").select("id", { count: "exact", head: true }).eq("referred_by", user.id),
    ]);
    if (data) {
      const f: Form = {
        full_name: data.full_name || "", username: data.username || "", bio: data.bio || "",
        location: data.location || "", website: data.website || "", role: data.role || "artist",
        instagram: data.instagram || "", behance: data.behance || "", linkedin: data.linkedin || "",
        venue_name: data.venue_name || "", venue_type: data.venue_type || "",
      };
      setForm(f); setSavedForm(f);
      setAvatar(data.avatar_url || null);
    }
    setReferralCount(count ?? 0);
    setLoading(false);
  }

  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setForm(p => ({ ...p, [k]: v }));
  const setE = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k)(e.target.value);
  const dirty = JSON.stringify(form) !== JSON.stringify(savedForm);
  const isVenue = isVenueRole(form.role);

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    setSaving(true); setNotice(null);
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setSaving(false); return; }
    const clean = { ...form, username: form.username.toLowerCase().trim() };
    if (clean.username && (clean.username.length < 3 || RESERVED.has(clean.username))) {
      setSaving(false);
      setNotice({ tone: "bad", text: clean.username.length < 3 ? t("pf.user_short") : t("pf.user_taken") });
      return;
    }
    const { error } = await sb.from("profiles").update({
      full_name: clean.full_name,
      username: clean.username || null,
      bio: clean.bio || null,
      location: clean.location || null,
      website: clean.website || null,
      role: clean.role,
      instagram: clean.instagram.replace(/^@/, "") || null,
      behance: clean.behance || null,
      linkedin: clean.linkedin || null,
      venue_name: clean.venue_name || null,
      venue_type: clean.venue_type || null,
      updated_at: new Date().toISOString(),
    }).eq("id", user.id);
    if (error) {
      setNotice({ tone: "bad", text: /username|duplicate|unique/i.test(error.message) ? t("pf.user_taken") : error.message });
    } else {
      setForm(clean); setSavedForm(clean);
      setNotice({ tone: "ok", text: t("pf.saved") });
      setTimeout(() => setNotice(n => (n?.tone === "ok" ? null : n)), 3000);
    }
    setSaving(false);
  }

  async function uploadAvatar(picked: File) {
    setNotice(null);
    if (!isPicture(picked)) { setNotice({ tone: "bad", text: t("ed.img_type") }); return; }
    setUploading(true);
    // A face never needs more than 800 px.
    const file = await prepareImage(picked, 800);
    if (!uploadable(file)) { setUploading(false); setNotice({ tone: "bad", text: photoProblem(picked) }); return; }
    if (file.size > 10 * 1024 * 1024) { setUploading(false); setNotice({ tone: "bad", text: t("ed.img_big") }); return; }
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setUploading(false); return; }
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    // Storage rules need the user id as the second path segment; a fresh name per upload avoids stale caches
    const path = `avatars/${user.id}/avatar-${Date.now()}.${ext}`;
    const { error } = await sb.storage.from("avatars").upload(path, file, { upsert: false, contentType: file.type, cacheControl: IMAGE_CACHE_SECONDS });
    if (error) {
      setNotice({ tone: "bad", text: t("pf.photo_failed") });
    } else {
      const { data: { publicUrl } } = sb.storage.from("avatars").getPublicUrl(path);
      await sb.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id);
      setAvatar(publicUrl);
    }
    setUploading(false);
  }

  const publicUrl = savedForm.username && origin ? `${origin}/${savedForm.username}` : "";
  const referralUrl = savedForm.username && origin ? `${origin}/register?ref=${savedForm.username}` : "";
  const inviteText = t("pf.invite_text", { url: referralUrl });

  const saveBar = (
    <div className="flex flex-col-reverse gap-3 border-t-hair border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
      <span className="font-ui text-body-sm text-fg-3">{dirty ? t("pf.unsaved") : t("pf.all_saved")}</span>
      <Button type="submit" variant="primary" disabled={saving || !dirty}>{saving ? t("pf.saving") : t("pf.save")}</Button>
    </div>
  );

  if (loading) {
    return (
      <div className="flex flex-col gap-6" aria-busy>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-96 w-full max-w-[760px] rounded-card" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("pf.title")}
        description={t("pf.sub")}
        actions={publicUrl ? (
          <ButtonLink href={`/${savedForm.username}`} target="_blank" variant="secondary">
            <ExternalLink size={15} aria-hidden /> {t("pf.view_public")}
          </ButtonLink>
        ) : undefined}
      />

      <Tabs
        items={[
          { value: "profile", label: t("pf.tab_profile") },
          { value: "links", label: t("pf.tab_links") },
          { value: "invite", label: t("pf.tab_invite"), count: referralCount || undefined },
        ]}
        value={tab}
        onChange={setTab}
        label={t("pf.tabs")}
        className="max-w-full self-start overflow-x-auto"
      />

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        {/* ── Main column ── */}
        <div className="min-w-0">
          {tab === "profile" && (
            <form onSubmit={save}>
              <Card padding="lg" className="flex flex-col gap-6">
                {/* Photo */}
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-card border-hair border-line bg-mango-soft"
                    aria-label={t("pf.change_photo")}
                  >
                    {avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={avatar} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full w-full place-items-center font-display text-h2 font-bold text-fg">{(form.full_name || "?")[0]}</span>
                    )}
                    <span className="absolute inset-0 grid place-items-center bg-inverse text-on-inverse opacity-0 transition-opacity duration-fast group-hover:opacity-80 group-focus-visible:opacity-80">
                      <Camera size={18} aria-hidden />
                    </span>
                  </button>
                  <div className="flex flex-col items-start gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                      {uploading ? t("add.uploading") : avatar ? t("pf.change_photo") : t("pf.add_photo")}
                    </Button>
                    <span className="font-ui text-caption text-fg-3">{t("pf.photo_hint")}</span>
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = ""; }} />
                </div>

                {/* Identity */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("pf.name")} hint={isVenue ? t("pf.name_hint_venue") : t("pf.name_hint")}>
                    {p => <Input {...p} required value={form.full_name} onChange={setE("full_name")} placeholder={t("pf.name_ph")} />}
                  </Field>
                  <Field label={t("pf.username")} hint={form.username ? t("pf.username_page", { name: form.username }) : t("pf.username_hint")}>
                    {p => (
                      <Input {...p} required value={form.username} placeholder={t("pf.username_ph")}
                        onChange={e => set("username")(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} />
                    )}
                  </Field>
                </div>

                {/* Role */}
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 font-ui text-label font-semibold text-fg">{t("pf.you_are")}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      { venue: false, label: t("pf.artist"), desc: t("pf.artist_d"), Icon: Palette },
                      { venue: true, label: t("pf.venue"), desc: t("pf.venue_d"), Icon: Building2 },
                    ].map(o => {
                      const active = isVenue === o.venue;
                      return (
                        <button
                          key={o.label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => set("role")(o.venue ? (isVenueRole(savedForm.role) ? savedForm.role : "venue") : "artist")}
                          className={cn(
                            "flex items-start gap-3 rounded-control border-hair p-4 text-left transition-colors duration-fast",
                            active ? "border-ink bg-mango-soft" : "border-line bg-surface hover:border-n-400",
                          )}
                        >
                          <o.Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-fg" />
                          <span className="flex flex-col gap-0.5">
                            <span className="font-ui text-body font-semibold text-fg">{o.label}</span>
                            <span className="font-ui text-body-sm text-fg-3">{o.desc}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {isVenue && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t("pf.venue_name")}>
                      {p => <Input {...p} value={form.venue_name} onChange={setE("venue_name")} placeholder={t("pf.venue_name_ph")} />}
                    </Field>
                    <Field label={t("pf.kind")}>
                      {p => (
                        <Select {...p} value={form.venue_type} onChange={setE("venue_type")}>
                          <option value="">{t("pf.choose")}</option>
                          {VENUE_TYPES.map(v => <option key={v} value={v}>{t(`vt.${v}` as MessageKey)}</option>)}
                        </Select>
                      )}
                    </Field>
                  </div>
                )}

                <Field label={t("pf.bio")} hint={t("pf.bio_hint")}>
                  {p => <Textarea {...p} rows={4} value={form.bio} onChange={setE("bio")} placeholder={isVenue ? t("pf.bio_ph_venue") : t("pf.bio_ph")} />}
                </Field>

                <div className="flex flex-col gap-1.5">
                  <Label>{isVenue ? t("pf.address") : t("pf.city")}</Label>
                  <PlacesAutocomplete
                    value={form.location}
                    placeholder={isVenue ? t("pf.address_ph") : t("pf.city_ph")}
                    onChange={(_, raw) => set("location")(raw)}
                  />
                  <span className="font-ui text-caption text-fg-3">{isVenue ? t("pf.address_hint") : t("pf.city_hint")}</span>
                </div>

                {saveBar}
              </Card>
            </form>
          )}

          {tab === "links" && (
            <form onSubmit={save}>
              <Card padding="lg" className="flex flex-col gap-5">
                <p className="font-ui text-body text-fg-2">{t("pf.links_line")}</p>
                {[
                  { k: "website" as const, label: t("pf.website"), icon: <Globe size={16} />, prefix: "", ph: "yoursite.com" },
                  { k: "instagram" as const, label: "Instagram", icon: <Instagram size={16} />, prefix: "@", ph: "yourhandle" },
                  { k: "behance" as const, label: "Behance", icon: <Palette size={16} />, prefix: "behance.net/", ph: "your-name" },
                  { k: "linkedin" as const, label: "LinkedIn", icon: <Linkedin size={16} />, prefix: "linkedin.com/in/", ph: "your-name" },
                ].map(l => (
                  <div key={l.k} className="flex flex-col gap-1.5">
                    <Label htmlFor={`link-${l.k}`}>{l.label}</Label>
                    <PrefixInput id={`link-${l.k}`} icon={l.icon} prefix={l.prefix} placeholder={l.ph} value={form[l.k]} onChange={setE(l.k)} />
                  </div>
                ))}
                {saveBar}
              </Card>
            </form>
          )}

          {tab === "invite" && (
            <Card padding="lg" className="flex flex-col gap-6">
              <div className="flex flex-col gap-1.5">
                <span className="font-display text-h3 font-bold text-fg">{t("pf.invite_title")}</span>
                <p className="font-ui text-body text-fg-2">
                  {t("pf.invite_line")}
                </p>
              </div>
              {referralUrl ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <Label>{t("pf.invite_link")}</Label>
                    <CopyRow value={referralUrl} copied={copied === "ref"} onCopy={() => copy("ref", referralUrl)} />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label>{t("pf.send_it")}</Label>
                    <div className="flex flex-wrap gap-2">
                      <a href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`} target="_blank" rel="noopener noreferrer"
                        className="inline-flex h-10 items-center gap-2 rounded-control border-outline border-ink bg-surface px-4 font-ui text-control font-semibold text-fg hover:bg-sunken">
                        <MessageCircle size={15} aria-hidden /> WhatsApp
                      </a>
                      <a href={`mailto:?subject=${encodeURIComponent(t("pf.join_subject"))}&body=${encodeURIComponent(inviteText)}`}
                        className="inline-flex h-10 items-center gap-2 rounded-control border-outline border-ink bg-surface px-4 font-ui text-control font-semibold text-fg hover:bg-sunken">
                        <Mail size={15} aria-hidden /> {t("pf.email")}
                      </a>
                      <Button variant="secondary" onClick={() => copy("msg", inviteText)} aria-live="polite">
                        {copied === "msg" ? <><Check size={15} aria-hidden /> {t("pf.msg_copied")}</> : <><Copy size={15} aria-hidden /> {t("pf.copy_msg")}</>}
                      </Button>
                    </div>
                    <span className="font-ui text-caption text-fg-3">{t("pf.ig_hint")}</span>
                  </div>
                  <div className="flex items-baseline gap-2 border-t-hair border-line pt-5">
                    <span className="font-display text-h2 font-bold tabular-nums text-fg">{referralCount}</span>
                    <span className="font-ui text-body-sm text-fg-2">{referralCount === 1 ? "person has" : "people have"} joined with your link</span>
                  </div>
                </>
              ) : (
                <Alert tone="warn">{t("pf.need_username")}</Alert>
              )}
            </Card>
          )}
        </div>

        {/* ── Side column: public page ── */}
        <aside className="flex flex-col gap-4">
          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Avatar name={form.full_name || t("pf.you")} src={avatar} size="md" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-ui text-body font-semibold text-fg">{(isVenue && form.venue_name) || form.full_name || t("pf.your_name")}</span>
                <span className="truncate font-ui text-body-sm text-fg-3">{[isVenue ? t("pf.venue_label") : t("pf.artist_label"), form.location].filter(Boolean).join(" · ")}</span>
              </div>
            </div>
            {publicUrl ? (
              <>
                <code className="truncate rounded-control bg-sunken px-3 py-2 font-code text-caption text-fg">{publicUrl.replace(/^https?:\/\//, "")}</code>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => copy("pub", publicUrl)} aria-live="polite">
                    {copied === "pub" ? <><Check size={14} aria-hidden /> {t("pf.copied")}</> : <><Copy size={14} aria-hidden /> {t("pf.copy_link")}</>}
                  </Button>
                  <ButtonLink href={`/${savedForm.username}`} target="_blank" variant="ghost" size="sm">{t("pf.open")}</ButtonLink>
                </div>
              </>
            ) : (
              <p className="font-ui text-body-sm text-fg-3">{t("pf.need_link")}</p>
            )}
          </Card>
          {emails !== null && (
            <Card padding="md" className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <span className="font-ui text-label font-semibold text-fg">{t("pf.email_me")}</span>
                <Switch checked={emails} onChange={toggleEmails} label={t("pf.email_me_label")} />
              </div>
              <p className="font-ui text-body-sm text-fg-2">
                {emails
                  ? t("pf.email_on")
                  : t("pf.email_off")}
              </p>
              {emails && news !== null && (
                <div className="mt-2 flex items-center justify-between gap-3 border-t-hair border-line pt-3">
                  <span className="font-ui text-body-sm text-fg-2">{t("pf.near")}</span>
                  <Switch checked={news} onChange={toggleNews} label={t("pf.near_label")} />
                </div>
              )}
            </Card>
          )}
          <Card padding="md" className="flex flex-col gap-2">
            <span className="font-ui text-label font-semibold text-fg">{t("pf.on_show")}</span>
            <p className="font-ui text-body-sm text-fg-2">{t("pf.on_show_line")}</p>
            <Link href="/dashboard/mystore" className="mt-1 self-start font-ui text-label font-semibold text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              Edit your public page
            </Link>
          </Card>
          <Card padding="md" className="flex flex-col gap-2">
            <span className="font-ui text-label font-semibold text-fg">{t("pf.account")}</span>
            <p className="font-ui text-body-sm text-fg-2">{t("pf.account_line")}</p>
            <DeleteAccount />
          </Card>
        </aside>
      </div>
    </div>
  );
}
