"use client";
// Settings and help (canvas frame X-SETTINGS). One page for every role:
// language, guides (was Learn), legal, delete account, sign out.
import { BookOpen, FileText, Flag, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT, type Locale } from "@/lib/i18n";
import { Button, ListSection, Row, RowIcon, Segmented } from "@/components/ui";

export default function SettingsPage() {
  const { t, chosen, setLocale } = useT();
  const icon = (I: typeof BookOpen) => <RowIcon><I size={18} aria-hidden /></RowIcon>;

  async function signOut() {
    await createClient().auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-7">
      <h1 className="font-display text-h1 text-fg">{t("settings.title")}</h1>

      <section className="flex flex-col gap-3 rounded-card border-hair border-line bg-surface p-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-ui text-body font-semibold text-fg">{t("settings.language")}</h2>
          <p className="font-ui text-body-sm text-fg-3">{t("settings.language_sub")}</p>
        </div>
        <Segmented<"auto" | Locale>
          label={t("settings.language")}
          value={chosen ?? "auto"}
          onChange={v => setLocale(v === "auto" ? null : v)}
          options={[{ value: "auto", label: t("settings.language_auto") }, { value: "cs", label: "Čeština" }, { value: "en", label: "English" }]}
        />
      </section>

      <ListSection>
        <Row lead={icon(BookOpen)} title={t("settings.guides")} sub={t("settings.guides_sub")} href="/dashboard/education" />
        <Row lead={icon(ShieldCheck)} title={t("settings.privacy")} href="/privacy" />
        <Row lead={icon(FileText)} title={t("settings.terms")} href="/terms" />
        <Row lead={icon(Flag)} title={t("settings.report")} href="/report" />
        <Row lead={icon(Trash2)} title={t("settings.delete")} sub={t("settings.delete_sub")} href="/dashboard/profile" />
      </ListSection>

      <Button variant="secondary" className="am-press self-start" onClick={signOut}>
        <LogOut size={16} aria-hidden /> {t("settings.signout")}
      </Button>
    </div>
  );
}
