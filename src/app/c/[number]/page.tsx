// Certificate of authenticity /c/<number> (Main frames C1-C4). Anyone can
// check it: the number, the work, the artist, when it was issued, and
// whether it still stands. Czech and English side by side, and it prints
// on one A5 page. Made only when the artist confirms a paid sale.
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, ShieldX } from "lucide-react";
import { publicClient } from "@/lib/supabase/public";
import { Wordmark } from "@/components/brand/Wordmark";
import { QrCode } from "@/components/labels/QrCode";
import { formatDate, formatSize } from "@/lib/format";
import { PrintButton } from "./PrintButton";

export const revalidate = 60;
export async function generateStaticParams() { return []; }

type Cert = {
  number: string; issued_at: string; revoked_at: string | null; owner_display: string | null;
  work_id: string; title: string; year: number | null; medium: string | null; width_cm: number | null; height_cm: number | null;
  image: string | null; artist_name: string | null; artist_username: string | null;
};

async function load(n: string): Promise<Cert | null> {
  const clean = (n || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24);
  if (!clean) return null;
  const { data } = await publicClient().rpc("verify_certificate", { p_number: clean });
  return ((Array.isArray(data) ? data[0] : data) as Cert) || null;
}

export async function generateMetadata(props: { params: Promise<{ number: string }> }): Promise<Metadata> {
  const params = await props.params;
  const c = await load(params.number);
  return { title: c ? `Certificate ${c.number} · ${c.title}` : "Certificate", robots: { index: false } };
}

const size = (c: Cert) => (c.width_cm && c.height_cm ? formatSize(c.width_cm, c.height_cm, null, "cs") : null);

function Field({ cs, en, value }: { cs: string; en: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex flex-col border-b-hair border-line py-2 last:border-b-0">
      <span className="font-ui text-caption text-fg-3">{cs} · {en}</span>
      <span className="font-ui text-body font-semibold text-fg">{value}</span>
    </div>
  );
}

export default async function CertificatePage(props: { params: Promise<{ number: string }> }) {
  const params = await props.params;
  const c = await load(params.number);
  const origin = process.env.NEXT_PUBLIC_SITE_URL
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://artomango.com");

  if (!c) {
    return (
      <div className="min-h-screen bg-page">
        <header className="border-b-hair border-line bg-surface"><div className="mx-auto flex h-14 max-w-[640px] items-center px-4"><Wordmark /></div></header>
        <main className="mx-auto flex max-w-[640px] flex-col gap-3 px-4 py-12">
          <ShieldX size={32} aria-hidden />
          <h1 className="font-display text-h1 text-fg">Tento certifikát neexistuje<br /><span className="text-fg-2">There is no certificate with that number</span></h1>
          <p className="font-ui text-body text-fg-2">Zkontrolujte číslo, např. ART-2026-0001-K7QM. · Check the number, for example ART-2026-0001-K7QM.</p>
          <Link href="/explore" className="font-ui text-label font-semibold text-fg underline">Artomango</Link>
        </main>
      </div>
    );
  }

  const valid = !c.revoked_at;
  const issued = formatDate(c.issued_at, "cs");
  const workHref = c.artist_username ? `/${c.artist_username}/${c.work_id}` : null;

  return (
    <div className="min-h-screen bg-page print:bg-white">
      <style>{`@page { size: A5; margin: 10mm; } @media print { header, .print-hide { display: none !important; } }`}</style>
      <header className="border-b-hair border-line bg-surface print:hidden">
        <div className="mx-auto flex h-14 max-w-[640px] items-center justify-between px-4"><Wordmark /><PrintButton label="Tisk · Print" /></div>
      </header>

      <main className="mx-auto max-w-[640px] px-4 py-6 print:max-w-none print:p-0">
        <article className="flex flex-col gap-4 rounded-card border-outline border-ink bg-surface p-5 shadow-hard-2 print:border-0 print:p-0 print:shadow-none">
          <div className={valid ? "flex items-center gap-2 rounded-pill bg-mango px-3 py-1.5 w-fit" : "flex items-center gap-2 rounded-pill bg-bad-well px-3 py-1.5 w-fit"}>
            {valid ? <ShieldCheck size={16} aria-hidden /> : <ShieldX size={16} aria-hidden />}
            <span className="font-ui text-caption font-bold text-fg">
              {valid ? "Platný · Valid" : `Zrušen ${formatDate(c.revoked_at!, "cs")} · Revoked`}
            </span>
          </div>

          <div>
            <p className="font-ui text-caption font-bold uppercase tracking-wide text-fg-3">Certifikát pravosti · Certificate of authenticity</p>
            <h1 className="pt-1 font-display text-h1 font-extrabold leading-tight tabular-nums text-fg">{c.number}</h1>
          </div>

          <div className="flex gap-4">
            {c.image && (
              <span className="h-36 w-28 shrink-0 overflow-hidden rounded-control border-outline border-ink bg-sunken">
                <img src={c.image} alt="" className="h-full w-full object-cover" />
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <Field cs="Dílo" en="Work" value={c.title} />
              <Field cs="Autor" en="Artist" value={c.artist_name} />
              <Field cs="Rok" en="Year" value={c.year ? String(c.year) : null} />
              <Field cs="Technika" en="Medium" value={c.medium} />
              <Field cs="Rozměr" en="Size" value={size(c)} />
            </div>
          </div>

          <div className="flex flex-col">
            <Field cs="Vydáno" en="Issued" value={issued} />
            <Field cs="Majitel" en="Owner" value={c.owner_display} />
          </div>

          <p className="font-ui text-body-sm text-fg-2">
            {c.artist_name || "Autor"} potvrzuje, že jde o originální dílo. Certifikát vznikl při zaplaceném prodeji na Artomangu.
            <br />
            {c.artist_name || "The artist"} confirms this is an original work. Issued on Artomango when the sale was paid.
          </p>

          <div className="flex items-end justify-between gap-4 border-t-hair border-line pt-4">
            <p className="font-ui text-caption text-fg-3">
              Ověřit · Verify<br />
              <span className="font-semibold text-fg">{origin.replace(/^https?:\/\//, "")}/c/{c.number}</span>
            </p>
            <div className="w-24 shrink-0"><QrCode value={`${origin}/c/${c.number}`} title={c.number} /></div>
          </div>
        </article>

        {workHref && (
          <p className="print-hide pt-4 text-center">
            <Link href={workHref} className="font-ui text-label font-semibold text-fg-2 underline hover:text-fg">Zobrazit dílo · See the work</Link>
          </p>
        )}
      </main>
    </div>
  );
}
