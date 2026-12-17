import type { Metadata } from "next";
import Link from "next/link";
import { ByLang, LegalPage, Section } from "@/components/legal/LegalPage";
import { MIN_AGE, OPERATOR, OPERATOR_LINE, PRIVACY_UPDATED, PRIVACY_UPDATED_CS } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Artomango collects, including what we get when you sign in with Google, how we use, store, share and delete it, and your rights.",
};

export default function PrivacyPage() {
  return <ByLang cs={<PrivacyCs />} en={<PrivacyEn />} />;
}

function PrivacyEn() {
  return (
    <LegalPage
      eyebrow={`Last updated ${PRIVACY_UPDATED}`}
      title="Privacy"
      intro="We keep what it takes to run your account and get your work onto walls. No ads, no selling your data, no tracking cookies, no following you around the web."
    >
      <Section title="Who we are">
        <p>
          Artomango (artomango.com) is a website where artists show their work, find cafés and spaces looking for art,
          agree on exhibitions and sell their work. It is run by <strong>{OPERATOR_LINE}</strong>. We decide what
          happens with your data (the GDPR calls this the &ldquo;controller&rdquo;). Write to us any time at{" "}
          <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>.
        </p>
      </Section>

      <Section title="What we keep, and why">
        <ul>
          <li><strong>Your account:</strong> name, email, password if you set one (stored scrambled, we can&rsquo;t read it), your role and city. If you sign in with Google, see <a href="#google">Signing in with Google</a> for what we get from Google. We need it to give you an account (contract, GDPR art. 6(1)(b)).</li>
          <li><strong>What you add:</strong> works, photos, prices, your public page, posts, projects, walls. Public things show to everyone; private things show only to you and the people you work with.</li>
          <li><strong>Deals and agreements:</strong> offers, messages, agreements and signatures, including the name typed to sign, the time and the email of someone signing by link. We keep these as proof of what was agreed (contract and our legal duties).</li>
          <li><strong>Sales and collectors:</strong> what you record about your sales and buyers. You are responsible for having a reason to keep your collectors&rsquo; details; we only store them for you.</li>
          <li><strong>Emails we send:</strong> which email went out and when, so we don&rsquo;t send twice and can fix delivery problems.</li>
          <li><strong>Wall label scans:</strong> which label was scanned and the hour. No IP address, device, cookie or location. A person is linked to a scan only if they choose to follow or write.</li>
          <li><strong>Reports:</strong> if you report a page, your name, email and what you wrote, so we can look into it and answer (our legal duty under the EU Digital Services Act).</li>
        </ul>
      </Section>

      <Section id="google" title="Signing in with Google">
        <p>
          You can sign in with your Google account instead of an email code. It&rsquo;s optional: an email code always works too.
          When you choose Google, Google asks you to agree, and then shares only this with us (the basic &ldquo;openid&rdquo;,
          &ldquo;email&rdquo; and &ldquo;profile&rdquo; permissions):
        </p>
        <ul>
          <li><strong>Your email address</strong> and whether Google has confirmed it.</li>
          <li><strong>Your name</strong> and <strong>profile picture</strong> as set in your Google account.</li>
          <li><strong>Your Google account ID</strong>, a number that lets us recognise you the next time you sign in.</li>
        </ul>
        <p>
          We do not ask for and never get your password, contacts, Gmail, Drive, Calendar, photos or anything else in your
          Google account, and we can&rsquo;t post or do anything in your name at Google.
        </p>
        <p><strong>How we use it.</strong> Only to create your Artomango account, sign you in, fill in your name so you don&rsquo;t
          have to type it, and send you the emails about your account and deals that you can switch off. Nothing else.</p>
        <p><strong>How we store it.</strong> With your account in our database at Supabase in Ireland (EU), encrypted in transit
          and at rest, readable only by you and the few systems that need it. Your email is never shown on your public page.</p>
        <p><strong>Who we share it with.</strong> No one, apart from the service providers listed below that run the site for us
          (they may only use it to do that), or if the law requires it. We never sell it, rent it, use it for advertising, or
          let anyone else use it for theirs.</p>
        <p><strong>No AI.</strong> We do not use data from Google, or anything else you give us, to train or improve AI or
          machine-learning models, and Artomango does not create, generate or alter images. Artists upload their own work.</p>
        <p><strong>How to delete it.</strong> Delete your account any time in the app under You &rsaquo; Settings &rsaquo; Delete account, or write to{" "}
          <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>. We delete your account and the data from Google straight
          away, and remove it from backups within 30 days. You can also remove Artomango&rsquo;s access at{" "}
          <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.
        </p>
        <p>
          Artomango&rsquo;s use and transfer of information received from Google APIs follows the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
          including the Limited Use requirements.
        </p>
      </Section>

      <Section title="Who helps us run it">
        <p>These companies process data for us under contracts that bind them to protect it:</p>
        <ul>
          <li><strong>Supabase</strong> (database, sign-in, file storage). Your data is stored in Ireland, in the EU.</li>
          <li><strong>Vercel</strong> (hosting). Pages are served from Dublin and a worldwide network.</li>
          <li><strong>Resend</strong> (sending emails).</li>
          <li><strong>Sentry</strong> (crash reports), in its EU data region in Germany. When a page breaks, it gets what went wrong in the code, the page address without its query part, your browser type and, if you&rsquo;re signed in, your account number. Not your name, email or what you typed, and no screen recordings. Sentry is set not to store IP addresses.</li>
          <li><strong>PostHog</strong> (usage counts), in its EU cloud in Germany. See below.</li>
          <li><strong>Google Maps</strong>, only when you type in an address field or open a map. Google then gets your IP address and what you type. Until you use it, nothing is loaded from Google.</li>
          <li><strong>YouTube</strong> thumbnails on a few learning links, loaded from Google when you open those pages.</li>
        </ul>
        <p>
          Some of these are US companies. Where data leaves the EU, it&rsquo;s covered by the EU&ndash;US Data Privacy Framework or
          the EU&rsquo;s standard contract clauses.
        </p>
      </Section>

      <Section title="How we share data">
        <p>
          We don&rsquo;t sell or rent anyone&rsquo;s data and there are no ads. What you make public (your page, works, prices) is
          shown to everyone. When you make a deal, the other side sees what they need for it, like your name and the agreement.
          Otherwise data only goes to the companies above that run the site for us, or to authorities when the law requires it.
        </p>
      </Section>

      <Section title="How we keep it safe">
        <p>
          Everything travels encrypted (HTTPS) and is stored encrypted. Access rules in the database let each person read only
          their own private data. Only the people who run Artomango can reach the systems, and only to keep them working or to
          answer a request from you.
        </p>
      </Section>

      <Section title="Cookies and storage">
        <p>
          We only use what the site needs to work: a sign-in cookie that keeps you logged in, and a few small notes in your
          browser (like where to take you after you sign in). No advertising or tracking cookies, and no third-party analytics
          cookies, so there&rsquo;s no cookie banner to click.
        </p>
        <p>
          We measure how fast pages load with Vercel Speed Insights. It uses no cookies and doesn&rsquo;t identify you.
          Fonts are served from our own domain, not from Google.
        </p>
        <p>
          To learn what helps artists, we count visits and a few steps, like signing up, adding a work, posting a wall,
          sending an offer, signing an agreement, scanning a wall label or tapping buy. We use PostHog for this, without
          cookies and without storing anything in your browser. It goes through our own address, so PostHog never sees
          your IP address. If you&rsquo;re signed in, the steps are linked to your account number (not your name or email), so we
          can see where people get stuck. If your browser sends &ldquo;Do Not Track&rdquo; or Global Privacy Control, we count nothing.
          We do this because we have a legitimate interest in improving Artomango (GDPR art. 6(1)(f)), and you can object any time by
          writing to us.
        </p>
      </Section>

      <Section title="How long we keep it">
        <ul>
          <li>Your account, what you add and what we got from Google: until you delete them or ask us to. Deleting your account removes them straight away (backups within 30 days).</li>
          <li>Signed agreements: as long as the law requires us to be able to prove them, usually up to 10 years after they end.</li>
          <li>Email records: up to a year. Reports: up to 3 years after we decide.</li>
          <li>Crash reports: up to 90 days. Usage counts: up to 2 years.</li>
        </ul>
      </Section>

      <Section title="Your rights">
        <p>
          You can ask to see your data, get a copy, correct it, delete it, limit what we do with it or object to it. Write to{" "}
          <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a> and we&rsquo;ll answer within a month. You can switch emails off in
          your profile or from the link in any email.
        </p>
        <p>
          If you think we got something wrong, you can complain to the Czech data protection office, the{" "}
          <a href="https://uoou.gov.cz" target="_blank" rel="noreferrer">Úřad pro ochranu osobních údajů</a>, or the one where you live.
        </p>
      </Section>

      <Section title="Age">
        <p>Artomango is for people aged {MIN_AGE} or older, because you make agreements and sell here. We don&rsquo;t knowingly keep data about children. If you think a child signed up, tell us and we&rsquo;ll delete the account.</p>
      </Section>

      <Section title="Changes">
        <p>If we change this in a way that matters, we&rsquo;ll tell you by email or in the app before it applies. See also our <Link href="/terms">terms</Link>.</p>
      </Section>
    </LegalPage>
  );
}

function PrivacyCs() {
  return (
    <LegalPage
      eyebrow={`Naposledy upraveno ${PRIVACY_UPDATED_CS}`}
      title="Soukromí"
      intro="Uchováváme jen to, co je potřeba k provozu vašeho účtu a k tomu, aby se vaše dílo dostalo na zdi. Žádné reklamy, žádný prodej dat, žádné sledovací cookies, žádné sledování po internetu."
    >
      <Section title="Kdo jsme">
        <p>
          Artomango (artomango.com) je web, kde umělci ukazují svá díla, hledají kavárny a prostory, které chtějí umění,
          domlouvají výstavy a prodávají. Provozuje ho <strong>{OPERATOR_LINE}</strong>. O tom, co se s vašimi údaji děje,
          rozhodujeme my (GDPR tomu říká &bdquo;správce&ldquo;). Napište nám kdykoli na{" "}
          <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>.
        </p>
      </Section>

      <Section title="Co uchováváme a proč">
        <ul>
          <li><strong>Váš účet:</strong> jméno, e-mail, heslo, pokud si ho nastavíte (uložené zašifrovaně, nedokážeme ho přečíst), vaši roli a město. Pokud se přihlašujete přes Google, co od Googlu dostáváme, najdete v části <a href="#google">Přihlášení přes Google</a>. Potřebujeme to, abychom vám mohli vést účet (smlouva, čl. 6 odst. 1 písm. b GDPR).</li>
          <li><strong>Co přidáte:</strong> díla, fotky, ceny, veřejnou stránku, příspěvky, projekty, zdi. Veřejné věci vidí všichni; soukromé jen vy a lidé, se kterými spolupracujete.</li>
          <li><strong>Dohody a smlouvy:</strong> nabídky, zprávy, smlouvy a podpisy, včetně jména napsaného při podpisu, času a e-mailu toho, kdo podepisuje přes odkaz. Uchováváme je jako doklad o tom, na čem jste se dohodli (smlouva a naše zákonné povinnosti).</li>
          <li><strong>Prodeje a sběratelé:</strong> co si zapíšete o svých prodejích a kupujících. Za to, že máte důvod údaje svých sběratelů uchovávat, odpovídáte vy; my je pro vás jen ukládáme.</li>
          <li><strong>E-maily, které posíláme:</strong> který e-mail odešel a kdy, abychom neposílali dvakrát a mohli řešit potíže s doručením.</li>
          <li><strong>Načtení štítků na zdi:</strong> který štítek byl načten a v kolik hodin. Žádná IP adresa, zařízení, cookie ani poloha. S načtením je spojen člověk jen tehdy, když se sám rozhodne sledovat nebo napsat.</li>
          <li><strong>Hlášení:</strong> když nahlásíte stránku, vaše jméno, e-mail a co jste napsali, abychom to mohli prověřit a odpovědět (naše povinnost podle evropského nařízení o digitálních službách).</li>
        </ul>
      </Section>

      <Section id="google" title="Přihlášení přes Google">
        <p>
          Místo kódu z e-mailu se můžete přihlásit účtem Google. Je to dobrovolné: kód z e-mailu funguje vždy. Když zvolíte
          Google, požádá vás o souhlas a pak nám předá jen tohle (základní oprávnění &bdquo;openid&ldquo;, &bdquo;email&ldquo; a &bdquo;profile&ldquo;):
        </p>
        <ul>
          <li><strong>Vaši e-mailovou adresu</strong> a to, zda ji Google ověřil.</li>
          <li><strong>Vaše jméno</strong> a <strong>profilovou fotku</strong> tak, jak je máte v účtu Google.</li>
          <li><strong>ID vašeho účtu Google</strong>, číslo, podle kterého vás při dalším přihlášení poznáme.</li>
        </ul>
        <p>
          Nežádáme a nikdy nedostáváme vaše heslo, kontakty, Gmail, Disk, Kalendář, fotky ani nic jiného z vašeho účtu Google
          a nemůžeme u Googlu nic zveřejnit ani udělat vaším jménem.
        </p>
        <p><strong>Jak to používáme.</strong> Jen k založení účtu na Artomangu, k přihlášení, k vyplnění vašeho jména, abyste ho
          nemuseli psát, a k e-mailům o vašem účtu a dohodách, které si můžete vypnout. K ničemu jinému.</p>
        <p><strong>Jak to ukládáme.</strong> U vašeho účtu v naší databázi u Supabase v Irsku (EU), šifrovaně při přenosu
          i v uložení, čitelné jen pro vás a pár systémů, které to potřebují. Váš e-mail se na veřejné stránce nikdy neukazuje.</p>
        <p><strong>S kým to sdílíme.</strong> S nikým, kromě níže uvedených poskytovatelů, kteří pro nás web provozují (smí to
          použít jen k tomu), nebo když to vyžaduje zákon. Nikdy to neprodáváme, nepronajímáme, nepoužíváme k reklamě ani to
          nikomu nedáváme pro jeho reklamu.</p>
        <p><strong>Žádná AI.</strong> Údaje od Googlu ani nic jiného, co nám dáte, nepoužíváme k trénování ani vylepšování AI
          nebo modelů strojového učení a Artomango obrázky nevytváří, negeneruje ani neupravuje. Umělci nahrávají svá vlastní díla.</p>
        <p><strong>Jak to smazat.</strong> Účet smažete kdykoli v aplikaci v části Vy &rsaquo; Nastavení &rsaquo; Smazat účet, nebo napište na{" "}
          <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>. Účet i údaje od Googlu smažeme hned a ze záloh zmizí
          do 30 dní. Přístup Artomanga můžete odebrat také na{" "}
          <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.
        </p>
        <p>
          Používání a předávání informací získaných z Google API se na Artomangu řídí{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">zásadami Google API Services User Data Policy</a>,
          včetně požadavků Limited Use.
        </p>
      </Section>

      <Section title="Kdo nám pomáhá web provozovat">
        <p>Tyto firmy pro nás zpracovávají údaje na základě smluv, které je zavazují je chránit:</p>
        <ul>
          <li><strong>Supabase</strong> (databáze, přihlašování, ukládání souborů). Vaše data jsou uložena v Irsku, v EU.</li>
          <li><strong>Vercel</strong> (hosting). Stránky se posílají z Dublinu a z celosvětové sítě.</li>
          <li><strong>Resend</strong> (odesílání e-mailů).</li>
          <li><strong>Sentry</strong> (hlášení pádů), v datovém regionu EU v Německu. Když se stránka rozbije, dostane, co se v kódu pokazilo, adresu stránky bez parametrů, typ prohlížeče a, pokud jste přihlášeni, číslo vašeho účtu. Ne vaše jméno, e-mail ani co jste psali, a žádné záznamy obrazovky. Sentry je nastavené tak, aby neukládalo IP adresy.</li>
          <li><strong>PostHog</strong> (počty používání), v cloudu EU v Německu. Viz níže.</li>
          <li><strong>Google Maps</strong>, jen když píšete do pole s adresou nebo otevřete mapu. Google pak dostane vaši IP adresu a to, co píšete. Dokud to nepoužijete, od Googlu se nic nenačítá.</li>
          <li><strong>YouTube</strong> náhledy u několika výukových odkazů, načtené od Googlu, když tyto stránky otevřete.</li>
        </ul>
        <p>
          Některé z nich jsou americké firmy. Pokud data opouštějí EU, vztahuje se na ně rámec EU&ndash;USA pro ochranu údajů
          (Data Privacy Framework) nebo standardní smluvní doložky EU.
        </p>
      </Section>

      <Section title="Jak údaje sdílíme">
        <p>
          Nikomu data neprodáváme ani nepronajímáme a nejsou tu reklamy. Co zveřejníte (stránku, díla, ceny), vidí všichni.
          Když se s někým dohodnete, druhá strana vidí, co k tomu potřebuje, třeba vaše jméno a smlouvu. Jinak data jdou jen
          výše uvedeným firmám, které pro nás web provozují, nebo úřadům, když to vyžaduje zákon.
        </p>
      </Section>

      <Section title="Jak je chráníme">
        <p>
          Vše se přenáší šifrovaně (HTTPS) a ukládá zašifrovaně. Pravidla přístupu v databázi dovolí každému číst jen jeho
          vlastní soukromá data. K systémům se dostanou jen lidé, kteří Artomango provozují, a to jen kvůli jeho chodu nebo
          kvůli vaší žádosti.
        </p>
      </Section>

      <Section title="Cookies a úložiště">
        <p>
          Používáme jen to, co web potřebuje k fungování: přihlašovací cookie, která vás drží přihlášené, a pár drobných
          poznámek v prohlížeči (třeba kam vás po přihlášení vzít). Žádné reklamní ani sledovací cookies a žádné analytické
          cookies třetích stran, proto tu není cookie lišta.
        </p>
        <p>
          Rychlost načítání stránek měříme přes Vercel Speed Insights. Nepoužívá cookies a neidentifikuje vás.
          Písma se načítají z naší vlastní domény, ne od Googlu.
        </p>
        <p>
          Abychom věděli, co umělcům pomáhá, počítáme návštěvy a několik kroků, třeba registraci, přidání díla, zveřejnění
          zdi, odeslání nabídky, podpis smlouvy, načtení štítku nebo klepnutí na Koupit. Používáme k tomu PostHog, bez cookies
          a bez ukládání čehokoli do prohlížeče. Jde to přes naši vlastní adresu, takže PostHog nikdy nevidí vaši IP adresu.
          Pokud jste přihlášeni, kroky se spojí s číslem vašeho účtu (ne se jménem ani e-mailem), abychom viděli, kde se lidé
          zasekávají. Pokud prohlížeč posílá &bdquo;Do Not Track&ldquo; nebo Global Privacy Control, nepočítáme nic. Děláme to
          z oprávněného zájmu na zlepšování Artomanga (čl. 6 odst. 1 písm. f GDPR) a kdykoli můžete napsat, že nesouhlasíte.
        </p>
      </Section>

      <Section title="Jak dlouho údaje uchováváme">
        <ul>
          <li>Váš účet, co přidáte a co jsme dostali od Googlu: dokud je nesmažete nebo nepožádáte o smazání. Smazáním účtu zmizí hned (ze záloh do 30 dní).</li>
          <li>Podepsané smlouvy: tak dlouho, jak po nás zákon chce, abychom je mohli doložit, obvykle až 10 let po jejich skončení.</li>
          <li>Záznamy o e-mailech: až rok. Hlášení: až 3 roky po rozhodnutí.</li>
          <li>Hlášení pádů: až 90 dní. Počty používání: až 2 roky.</li>
        </ul>
      </Section>

      <Section title="Vaše práva">
        <p>
          Můžete požádat o přístup ke svým údajům, jejich kopii, opravu, smazání, omezení zpracování nebo vznést námitku.
          Napište na <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a> a odpovíme do měsíce. E-maily si můžete vypnout
          v profilu nebo odkazem v kterémkoli e-mailu.
        </p>
        <p>
          Pokud si myslíte, že jsme něco udělali špatně, můžete si stěžovat u{" "}
          <a href="https://uoou.gov.cz" target="_blank" rel="noreferrer">Úřadu pro ochranu osobních údajů</a> nebo u úřadu tam, kde žijete.
        </p>
      </Section>

      <Section title="Věk">
        <p>Artomango je pro lidi od {MIN_AGE} let, protože se tu uzavírají dohody a prodává. Vědomě neuchováváme údaje o dětech. Pokud si myslíte, že se zaregistrovalo dítě, dejte nám vědět a účet smažeme.</p>
      </Section>

      <Section title="Změny">
        <p>Pokud tyto zásady změníme v něčem podstatném, dáme vám vědět e-mailem nebo v aplikaci dřív, než změna začne platit. Viz také naše <Link href="/terms">podmínky</Link>.</p>
      </Section>
    </LegalPage>
  );
}
