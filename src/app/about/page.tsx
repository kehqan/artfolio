import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal/LegalPage";
import { OPERATOR, OPERATOR_LINE } from "@/lib/legal";

// What Artomango is, in plain words, open to everyone without signing in.
// The home page is one quiet sign-up screen; this is where it says the rest.
// Google's sign-in review reads it too, so keep the purpose, the name and the
// privacy link plain and visible.
export const metadata: Metadata = {
  title: "About",
  description:
    "Artomango is a free platform for artists in Prague: a portfolio site, cafés and spaces looking for art, one-page agreements, and selling with your own payment link.",
};

export default function AboutPage() {
  return (
    <LegalPage
      eyebrow="About"
      title="What is Artomango?"
      intro="Artomango helps artists get their work onto real walls, in cafés, bars and small spaces, and sell it from there. It's free to start, and it's made in Prague."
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
