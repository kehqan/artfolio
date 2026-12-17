"use client";
// Settings and help (canvas frame X-SETTINGS). One page for every role,
// three headed groups: You, Help, The small print. Language is a sheet.
import { useState } from "react";
import { Banknote, Bell, BookOpen, Check, Flag, Languages, LogOut, Mail, X } from "lucide-react";
import { OPERATOR } from "@/lib/legal";
import { createClient } from "@/lib/supabase/client";
import { useT, type Locale } from "@/lib/i18n";
import { ListSection, Row, RowIcon, Segmented, Sheet } from "@/components/ui";

export default function SettingsPage() {
  const { t, chosen, locale, setLocale } = useT();
  const [lang, setLang] = useState(false);
  const icon = (I: typeof BookOpen) => <RowIcon><I size={18} aria-hidden /></RowIcon>;

  async function signOut() {
    await createClient().auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <h1 className="font-display text-h1 leading-tight text-fg">{t("settings.title")}</h1>

      <ListSection title={t("me.s.you")}>
        <Row lead={icon(Languages)} title={t("settings.language")} onClick={() => setLang(true)}
          trail={chosen ? (locale === "cs" ? "Čeština" : "English") : t("settings.language_auto")} />
        <Row lead={icon(Banknote)} title={t("pay.title")} sub={t("pay.line")} href="/dashboard/you/getting-paid" />
        <Row lead={icon(Bell)} title={t("me.n.title")} sub={t("me.s.notif_sub")} href="/dashboard/you/notifications" />
      </ListSection>

      <ListSection title={t("me.s.help")}>
        <Row lead={icon(BookOpen)} title={t("settings.guides")} sub={t("settings.guides_sub")} href="/dashboard/you/guides" />
        <Row lead={icon(Mail)} title={t("guides.ask")} sub={OPERATOR.email} href={`mailto:${OPERATOR.email}`} />
        <Row lead={icon(Flag)} title={t("settings.report")} sub={t("me.s.report_sub")} href="/report" />
      </ListSection>

      <ListSection title={t("me.s.print")}>
        <Row lead={icon(Check)} title={t("settings.privacy")} href="/privacy" />
        <Row lead={icon(Check)} title={t("settings.terms")} href="/terms" />
        <Row lead={icon(X)} title={t("settings.delete")} href="/dashboard/you/delete" />
      </ListSection>

      <button type="button" onClick={signOut} className="am-press inline-flex h-12 items-center justify-center gap-2 self-start rounded-control border-hair border-line bg-surface px-4 font-ui text-control font-semibold text-fg hover:border-ink">
        <LogOut size={16} aria-hidden /> {t("settings.signout")}
      </button>

      <Sheet open={lang} onClose={() => setLang(false)} title={t("settings.language")} description={t("settings.language_sub")}>
        <Segmented<"auto" | Locale>
          label={t("settings.language")}
          value={chosen ?? "auto"}
          onChange={v => { setLocale(v === "auto" ? null : v); setTimeout(() => setLang(false), 250); }}
          options={[{ value: "auto", label: t("settings.language_auto") }, { value: "cs", label: "Čeština" }, { value: "en", label: "English" }]}
        />
      </Sheet>
    </div>
  );
}
