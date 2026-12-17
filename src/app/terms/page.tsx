import type { Metadata } from "next";
import Link from "next/link";
import { ByLang, LegalPage, Section } from "@/components/legal/LegalPage";
import { LAST_UPDATED, LAST_UPDATED_CS, MIN_AGE, OPERATOR, OPERATOR_LINE } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for using Artomango, in plain words.",
};

export default function TermsPage() {
  return <ByLang cs={<TermsCs />} en={<TermsEn />} />;
}

function TermsEn() {
  return (
    <LegalPage
      eyebrow={`Last updated ${LAST_UPDATED}`}
      title="Terms"
      intro="The rules for using Artomango, in plain words. By creating an account you agree to them."
    >
      <Section title="Who you're dealing with">
        <p>
          Artomango is run by <strong>{OPERATOR_LINE}</strong>,{" "}
          <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>. These terms follow Czech law.
        </p>
      </Section>

      <Section title="Your account">
        <ul>
          <li>You must be {MIN_AGE} or older.</li>
          <li>Tell the truth about who you are and, if you sign up a venue, that you can act for it.</li>
          <li>Keep your password to yourself. What happens in your account is on you, unless someone broke in and you told us quickly.</li>
          <li>Artomango is free, and we take no commission on your sales. If we ever add paid extras or a checkout with a fee, we&rsquo;ll tell you by email at least 30 days before, it will never apply to sales already made, and we&rsquo;ll show the price, how often it renews and how to cancel right next to the button, before you pay anything.</li>
        </ul>
      </Section>

      <Section title="Your work stays yours">
        <p>
          You keep every right to the art, photos and words you add. You give us a free, non-exclusive permission to store
          them, show them on Artomango and on your public page, make small versions and labels of them, and show them in
          emails and previews, only to run the service. It ends when you delete them, except copies already in agreements
          others signed.
        </p>
        <p>Only add work you made or have the right to show. Don&rsquo;t add anything illegal, hateful, or someone else&rsquo;s private details.</p>
      </Section>

      <Section title="Deals, agreements and sales">
        <p>
          Artomango helps artists, venues and curators find each other and put their deal in writing. The agreement is between
          you and them; we are not a party to it, and we don&rsquo;t check that people keep their word. A typed-name signature here
          is meant to bind you, so read before you sign.
        </p>
        <p>
          When a work has a Buy button, it goes to the link the artist chose. The sale happens there, between the artist and the
          buyer. We take no commission on it.
        </p>
      </Section>

      <Section title="When something's wrong">
        <p>
          If something on Artomango copies your work, breaks the law or shares private details, <Link href="/report">report it</Link>.
          A person looks at every report. We may hide or remove content or close accounts that break these rules, and we&rsquo;ll
          tell the person why and how to appeal, unless the law says we can&rsquo;t.
        </p>
      </Section>

      <Section title="Our part">
        <p>
          We work hard to keep Artomango running and your data safe, but we can&rsquo;t promise it will never be down or have bugs.
          As far as the law allows, we aren&rsquo;t liable for indirect losses or for what other people do. Nothing here limits
          your rights as a consumer under EU or Czech law.
        </p>
      </Section>

      <Section title="Leaving, and changes">
        <p>
          You can stop any time and ask us to delete your account. We can close an account that badly or repeatedly breaks these
          rules. If we change these terms in a way that matters, we&rsquo;ll tell you at least 30 days before. How we handle your data
          is in our <Link href="/privacy">privacy policy</Link>.
        </p>
        <p>
          Disagreements go to Czech courts. Consumers can also use the Czech Trade Inspection Authority&rsquo;s out-of-court
          resolution (<a href="https://adr.coi.cz" target="_blank" rel="noreferrer">adr.coi.cz</a>).
        </p>
      </Section>
    </LegalPage>
  );
}

function TermsCs() {
  return (
    <LegalPage
      eyebrow={`Naposledy upraveno ${LAST_UPDATED_CS}`}
      title="Podmínky"
      intro="Pravidla pro používání Artomanga, lidsky. Založením účtu s nimi souhlasíte."
    >
      <Section title="S kým máte co do činění">
        <p>
          Artomango provozuje <strong>{OPERATOR_LINE}</strong>,{" "}
          <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>. Tyto podmínky se řídí českým právem.
        </p>
      </Section>

      <Section title="Váš účet">
        <ul>
          <li>Musí vám být alespoň {MIN_AGE} let.</li>
          <li>Uvádějte o sobě pravdu. Když registrujete podnik, musíte za něj smět jednat.</li>
          <li>Heslo si nechte pro sebe. Za to, co se v účtu děje, odpovídáte vy, ledaže se do něj někdo vloupal a vy jste nám to hned dali vědět.</li>
          <li>Artomango je zdarma a z vašich prodejů si nebereme žádnou provizi. Pokud někdy přidáme placené doplňky nebo pokladnu s poplatkem, napíšeme vám to e-mailem nejméně 30 dní předem, nikdy se to nebude týkat už uskutečněných prodejů a cenu, jak často se obnovuje a jak to zrušit, uvidíte hned u tlačítka, ještě než cokoli zaplatíte.</li>
        </ul>
      </Section>

      <Section title="Vaše dílo zůstává vaše">
        <p>
          Ke všemu umění, fotkám a textům, které přidáte, si ponecháváte veškerá práva. Dáváte nám bezplatné nevýhradní svolení je
          ukládat, ukazovat na Artomangu a na vaší veřejné stránce, dělat z nich menší náhledy a štítky a ukazovat je v e-mailech
          a náhledech, a to jen kvůli provozu služby. Svolení končí, když je smažete, kromě kopií v dohodách, které už druzí podepsali.
        </p>
        <p>Přidávejte jen dílo, které jste vytvořili nebo máte právo ukazovat. Nic nezákonného, nenávistného ani cizí soukromé údaje.</p>
      </Section>

      <Section title="Dohody, smlouvy a prodeje">
        <p>
          Artomango pomáhá umělcům, podnikům a kurátorům najít se navzájem a sepsat, na čem se domluvili. Dohoda je mezi vámi
          a nimi; my nejsme její stranou a nekontrolujeme, zda lidé dodrží slovo. Podpis napsaným jménem vás má zavazovat,
          proto si dohodu před podpisem přečtěte.
        </p>
        <p>
          Když má dílo tlačítko Koupit, vede na odkaz, který si umělec vybral. Prodej proběhne tam, mezi umělcem a kupujícím.
          Žádnou provizi z něj nebereme.
        </p>
      </Section>

      <Section title="Když je něco špatně">
        <p>
          Pokud něco na Artomangu kopíruje vaše dílo, porušuje zákon nebo zveřejňuje soukromé údaje, <Link href="/report">nahlaste to</Link>.
          Každé hlášení si přečte člověk. Obsah nebo účty, které tato pravidla porušují, můžeme skrýt, odstranit nebo zrušit
          a dotyčnému řekneme proč a jak se odvolat, pokud nám to zákon nezakazuje.
        </p>
      </Section>

      <Section title="Naše část">
        <p>
          Děláme vše pro to, aby Artomango běželo a vaše data byla v bezpečí, ale nemůžeme slíbit, že nikdy nevypadne ani nebude
          mít chyby. V rozsahu, který zákon dovoluje, neodpovídáme za nepřímé ztráty ani za to, co dělají jiní lidé. Nic z toho
          neomezuje vaše práva spotřebitele podle práva EU a ČR.
        </p>
      </Section>

      <Section title="Odchod a změny">
        <p>
          Můžete kdykoli skončit a požádat o smazání účtu. Účet, který pravidla vážně nebo opakovaně porušuje, můžeme zrušit.
          Pokud podmínky změníme v něčem podstatném, dáme vám vědět nejméně 30 dní předem. Jak zacházíme s vašimi údaji,
          popisují <Link href="/privacy">zásady ochrany soukromí</Link>.
        </p>
        <p>
          Spory řeší české soudy. Spotřebitelé mohou využít i mimosoudní řešení u České obchodní inspekce
          (<a href="https://adr.coi.cz" target="_blank" rel="noreferrer">adr.coi.cz</a>).
        </p>
      </Section>
    </LegalPage>
  );
}
