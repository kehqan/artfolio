"use client";
// The About text in Czech and English (the visitor's language; CZ first).
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal/LegalPage";
import { OPERATOR, OPERATOR_LINE } from "@/lib/legal";
import { useT } from "@/lib/i18n";

export function AboutBody() {
  const { locale } = useT();
  return locale === "cs" ? <Czech /> : <English />;
}

function Czech() {
  return (
    <LegalPage
      eyebrow="O nás"
      title="Co je Artomango?"
      intro="Artomango pomáhá umělcům dostat díla na skutečné stěny, do kaváren, barů a malých prostorů, a odtud je prodávat. Pro umělce je zdarma a vzniká v Praze."
    >
      <Section id="artists" title="Pro umělce">
        <ul>
          <li><strong>Vlastní web za minutu.</strong> U každého díla stačí fotka a název, rozměry a cena počkají. Dostanete stránku artomango.com/vase-jmeno.</li>
          <li><strong>Uvidíte, kam může vaše dílo jít.</strong> Kavárny a prostory, které právě hledají umění, i otevřené výzvy, v jednom seznamu.</li>
          <li><strong>Dohoda na jedné stránce.</strong> Nabídněte dílo a s místem podepište krátkou dohodu přímo v aplikaci, obě strany.</li>
          <li><strong>Prodej přes vlastní odkaz.</strong> Kupující platí přímo vám: QR platbou, přes Revolut, Stripe, PayPal nebo hotově. Artomango si nebere nic.</li>
          <li><strong>Štítky na stěnu s QR kódem.</strong> Vytiskněte štítek ke každému vystavenému dílu. Lidé ho naskenují, uvidí dílo a mohou ho koupit, a vy vidíte, kolikrát ho kdo naskenoval.</li>
        </ul>
      </Section>

      <Section id="venues" title="Pro kavárny a prostory">
        <p>Dejte vědět, že máte volnou stěnu, nebo si prohlédněte dostupná díla a oslovte umělce. Termíny a podmínky si domluvíte na jedné stránce a vidíte vše, co u vás visí.</p>
      </Section>

      <Section id="curators" title="Pro kurátory">
        <p>Naplánujte výstavu, akci nebo sbírku, pozvěte umělce a mějte jejich nabídky na jednom místě.</p>
      </Section>

      <Section id="visitors" title="Pro ty, kdo umění vidí">
        <p>Naskenujte štítek nebo otevřete stránku umělce, prohlédněte si dílo, sledujte umělce nebo dílo kupte přímo od něj. Bez účtu.</p>
      </Section>

      <Section id="principles" title="Co Artomango není">
        <ul>
          <li><strong>Žádný algoritmus.</strong> Umělci sami vybírají, co se ukáže a v jakém pořadí. Nic se neřadí, nevytahuje ani neschovává.</li>
          <li><strong>Žádná AI.</strong> Artomango nevytváří, negeneruje ani neupravuje obrázky. Umělci nahrávají fotky vlastních děl a každé dílo patří tomu, kdo ho vytvořil.</li>
          <li><strong>Žádné reklamy, žádný prodej dat.</strong> Viz naše <Link href="/privacy">zásady ochrany soukromí</Link>.</li>
        </ul>
      </Section>

      <Section id="sign-in" title="Přihlášení">
        <p>
          Přihlásíte se šestimístným kódem, který vám pošleme e-mailem, nebo účtem Google. Od Googlu dostaneme jen vaše
          jméno, e-mailovou adresu a profilovou fotku a použijeme je jen k založení účtu a přihlášení. Co přesně
          uchováváme a jak to smazat, najdete v <Link href="/privacy#google">zásadách ochrany soukromí</Link>.
        </p>
      </Section>

      <Section id="contact" title="Kdo za tím stojí">
        <p>
          Artomango provozuje {OPERATOR_LINE}. Napište nám na <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>.
          Viz také <Link href="/terms">podmínky</Link> a <Link href="/privacy">zásady ochrany soukromí</Link>.
        </p>
        <p><Link href="/start">Založit účet zdarma</Link></p>
      </Section>
    </LegalPage>
  );
}

function English() {
  return (
    <LegalPage
      eyebrow="About"
      title="What is Artomango?"
      intro="Artomango helps artists get their work onto real walls, in cafés, bars and small spaces, and sell it from there. It's free for artists, and it's made in Prague."
    >
      <Section id="artists" title="For artists">
        <ul>
          <li><strong>Your own site in a minute.</strong> Add a photo and a title of each work; size and price can wait. You get a page at artomango.com/your-name.</li>
          <li><strong>See where your work can go.</strong> Cafés and spaces that are looking for art right now, and open calls, in one list.</li>
          <li><strong>Agree in one page.</strong> Offer a work, and sign a short agreement with the place in the app, on both sides.</li>
          <li><strong>Sell with your own link.</strong> Buyers pay you directly, by bank QR, Revolut, Stripe, PayPal or cash. Artomango takes no cut.</li>
          <li><strong>Wall labels with a QR code.</strong> Print a label for each work on a wall. People scan it to see the work and buy it, and you see how often it&rsquo;s scanned.</li>
        </ul>
      </Section>

      <Section id="venues" title="For cafés and spaces">
        <p>Post that you have a wall free, or browse works that are available, and ask the artist. You agree on dates and terms in one page and see everything that hangs on your walls.</p>
      </Section>

      <Section id="curators" title="For curators">
        <p>Plan an exhibition, event or collection, invite artists and collect their offers in one place.</p>
      </Section>

      <Section id="visitors" title="For people who see the art">
        <p>Scan a label or open an artist&rsquo;s page to see the work, follow the artist or buy it from them. No account needed.</p>
      </Section>

      <Section id="principles" title="What Artomango is not">
        <ul>
          <li><strong>No algorithm.</strong> Artists choose what&rsquo;s shown and in what order. Nothing is ranked, pushed up or buried.</li>
          <li><strong>No AI.</strong> Artomango does not create, generate or alter images. Artists upload photos of their own work, and every work belongs to the artist who made it.</li>
          <li><strong>No ads, no selling data.</strong> See our <Link href="/privacy">privacy policy</Link>.</li>
        </ul>
      </Section>

      <Section id="sign-in" title="Signing in">
        <p>
          You can sign in with a 6-digit code sent to your email, or with your Google account. With Google, we only get your
          name, email address and profile picture, and use them only to create your account and sign you in. Read exactly
          what we keep and how to delete it in our <Link href="/privacy#google">privacy policy</Link>.
        </p>
      </Section>

      <Section id="contact" title="Who runs it">
        <p>
          Artomango is run by {OPERATOR_LINE}. Write to us at <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>.
          See also our <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.
        </p>
        <p><Link href="/start">Create your free account</Link></p>
      </Section>
    </LegalPage>
  );
}
