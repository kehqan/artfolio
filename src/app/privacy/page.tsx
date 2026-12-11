import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal/LegalPage";
import { MIN_AGE, OPERATOR, OPERATOR_LINE, PRIVACY_UPDATED } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Artomango collects, including what we get when you sign in with Google, how we use, store, share and delete it, and your rights.",
};

export default function PrivacyPage() {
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
