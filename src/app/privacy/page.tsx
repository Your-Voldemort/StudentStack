import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/home/site-chrome";
import { passFontVariables } from "@/lib/fonts";
import { getSiteUrl } from "@/lib/site";
import homeStyles from "@/components/home/brand.module.css";
import dirStyles from "@/components/directory/directory.module.css";

export const metadata: Metadata = {
  title: "Privacy & cookies | StudentStack",
  description:
    "What StudentStack collects, the one cookie we set, what lives in your browser, who processes the data, and how to get it deleted.",
  alternates: { canonical: `${getSiteUrl()}/privacy` },
};

// Contact addresses. These must exist as real mailboxes before launch.
const PRIVACY_EMAIL = "privacy@studentstack.app";
const SECURITY_EMAIL = "security@studentstack.app";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border/60">
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-border/40 align-top">
              {row.map((cell, j) => (
                <td key={j} className="py-2 pr-4">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-muted/50 px-1.5 py-0.5 font-mono text-[0.85em]">{children}</code>;
}

// Public privacy notice. Written against the stack in src/: Supabase auth
// cookies, Resend digest, Vercel cookieless analytics, and the four
// localStorage keys in the directory. Update this file whenever a new
// subprocessor, cookie, or stored field is added — the claims here are
// meant to be checkable against the code.
export default function PrivacyPage() {
  return (
    <div className={`${passFontVariables} ${homeStyles.root}`}>
      <SiteHeader />
      <div className={dirStyles.root}>
        <main className={`${dirStyles.wrap} max-w-3xl`}>
          <header className="mb-10">
            <h1 className={dirStyles.headline}>Privacy &amp; cookies</h1>
            <p className={dirStyles.subcopy}>
              StudentStack is a free directory of student perks, scholarships, fellowships, internships, and government
              schemes. This page says exactly what we collect, why, where it lives, and how to get rid of it.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">Last updated 25 December 2026</p>
          </header>

          <article className="flex flex-col gap-10 text-sm leading-relaxed">
            <aside className="rounded-lg border border-border/60 bg-muted/20 p-5" aria-label="The short version">
              <h2 className="mb-3 text-base font-semibold">The short version</h2>
              <ul className="flex list-disc flex-col gap-2 pl-5">
                <li>We collect your email address when you sign in, and whatever you choose to tell us about your studies.</li>
                <li>
                  We set one category of cookie: strictly necessary sign-in cookies. No advertising, no retargeting, no
                  cross-site tracking cookies.
                </li>
                <li>We do not sell your data and we do not run ad networks.</li>
                <li>We do not ask for Aadhaar numbers, government ID documents, bank details, or payment card numbers.</li>
                <li>
                  You can ask for a copy or deletion of your data at{" "}
                  <a className="underline underline-offset-2" href={`mailto:${PRIVACY_EMAIL}`}>
                    {PRIVACY_EMAIL}
                  </a>
                  .
                </li>
              </ul>
            </aside>

            <Section id="who-we-are" title="Who we are">
              <p>
                StudentStack (&ldquo;we&rdquo;, &ldquo;us&rdquo;) operates this website. For the purposes of India&rsquo;s
                Digital Personal Data Protection Act, 2023 (DPDP Act), we are the Data Fiduciary for the personal data
                described here. Where the EU or UK General Data Protection Regulation applies, we are the controller.
              </p>
              <p>
                Privacy contact and Grievance Officer:{" "}
                <a className="underline underline-offset-2" href={`mailto:${PRIVACY_EMAIL}`}>
                  {PRIVACY_EMAIL}
                </a>
                . We respond within 30 days.
              </p>
            </Section>

            <Section id="what-we-collect" title="What we collect">
              <h3 className="text-base font-semibold">Account data</h3>
              <p>
                You can sign in with a one-time email link or with Google. When you do, we receive your email address and
                a Supabase user ID, plus the time you signed in. If you use Google, Google shares your basic profile; we
                use only the email address and account identifier, and we do not display your Google name or photo
                anywhere. We never see or store your password, because there isn&rsquo;t one: email sign-in is a
                one-time link and Google sign-in happens on Google&rsquo;s servers.
              </p>

              <h3 className="text-base font-semibold">What you tell us</h3>
              <ul className="flex list-disc flex-col gap-2 pl-5">
                <li>Branch, year of study, and whether you finished onboarding.</li>
                <li>
                  An optional eligibility profile: country, state, degree level, field of study, the ways you can
                  verify as a student (school email, GitHub Student Pack, student ID, proof of enrollment), and your
                  school email&rsquo;s domain. We ask only for the part after the @, never the full address or any
                  document. This is what powers &ldquo;Only what I&rsquo;m
                  eligible for&rdquo;.
                </li>
                <li>Bookmarks and their status: interested, applied, got it, or rejected.</li>
                <li>Reviews, star ratings, and &ldquo;helpful&rdquo; votes.</li>
                <li>
                  Offers you submit, including an optional public credit such as &ldquo;Priya, IIT Madras&rdquo;. That
                  credit is shown publicly if you provide it.
                </li>
                <li>
                  How many offers you tried to submit in the current hour, to limit spam. We keep one count per account
                  and overwrite it each time.
                </li>
                <li>
                  Reports about an offer (a broken link, wrong details, a fee, or a possible scam) and any note you
                  attach. We don&rsquo;t record who sent a report, and only administrators can read the notes.
                </li>
                <li>
                  If you choose to tell us, what happened when you tried to claim an offer, picked from a short list. We
                  don&rsquo;t ask for a note, your country, how you verified, or any proof. We store it with your account
                  so you can change it, and so each student counts once. Other people only see rough totals,
                  and only when at least 10 students have answered in the last 180 days. Administrators can see and
                  remove answers under a code, not your name or email. We never use them to decide what you are
                  eligible for.
                </li>
                <li>Feedback form submissions: name, email, optional phone number, subject, category, and message. These are stored privately for administrators; when configured, a notification containing them is sent through Gmail.</li>
                <li>Whether you want the weekly email digest.</li>
              </ul>
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                Please do not put sensitive personal data in a review, a report note, or a submission &mdash; caste or
                income certificates, ID numbers, medical information, bank details. We do not ask for it and we do not
                want it in our database.
              </p>

              <h3 className="text-base font-semibold">Activity data</h3>
              <ul className="flex list-disc flex-col gap-2 pl-5">
                <li>
                  Which offers you click and when, stored in <Code>click_events</Code>. Clicks are recorded without your
                  account identifier, even when you are signed in, so the table counts offers rather than students. Used
                  for the &ldquo;most clicked&rdquo; sort and aggregate card statistics.
                </li>
                <li>Pages viewed, in aggregate, so we can tell which parts of the directory are useful.</li>
                <li>Searches and filters, saved in your browser rather than on our servers (see Browser storage).</li>
              </ul>

              <h3 className="text-base font-semibold">Technical data</h3>
              <p>
                Our hosting provider processes IP addresses, browser and device information, referring pages, and
                timestamps to serve requests and protect the site. We do not store IP addresses in our application
                database.
              </p>
            </Section>

            <Section id="cookies" title="Cookies">
              <p>
                A cookie is a small file a website stores in your browser. We use exactly one category:{" "}
                <strong>strictly necessary authentication cookies</strong>, set by Supabase Auth, our sign-in provider.
                They are only created when you sign in. If you never sign in, you receive no cookies from StudentStack.
              </p>
              <Table
                caption="Cookies set by StudentStack"
                head={["Cookie", "Purpose", "Duration"]}
                rows={[
                  [
                    <Code key="a">sb-&lt;project-ref&gt;-auth-token</Code>,
                    "Keeps you signed in. Stores the session and its refresh token in your browser, split across .0 and .1 if it is large.",
                    "Up to 400 days, refreshed on each visit and removed when you sign out.",
                  ],
                  [
                    <Code key="b">sb-&lt;project-ref&gt;-auth-token-code-verifier</Code>,
                    "Temporary security check that proves the magic-link or Google sign-in finished in the same browser that started it.",
                    "Minutes. Deleted as soon as sign-in completes.",
                  ],
                ]}
              />
              <p>
                These cookies are first-party (set on our own domain), use <Code>SameSite=Lax</Code>, and are{" "}
                <Code>Secure</Code> over HTTPS. We do not use advertising cookies, retargeting pixels, cross-site
                tracking cookies, third-party analytics cookies, session-replay tools, or social-media embed cookies.
              </p>
              <p>
                We use Vercel Analytics and Speed Insights for page counts and performance. They are cookieless and
                report aggregate measurements only; they do not build a profile of you across sites.
              </p>
              <p>
                Because we set no non-essential cookies, there is no consent banner. If that changes, we will ask for
                your consent first and update this page before switching anything on.
              </p>
              <h3 className="text-base font-semibold">Controlling cookies</h3>
              <p>
                Every browser lets you block or delete cookies, usually under Settings &rarr; Privacy. Blocking the auth
                cookies means you cannot stay signed in, but the directory, deadline lists, and every claim link still
                work without an account. Signing out deletes the session cookie.
              </p>
            </Section>

            <Section id="browser-storage" title="Browser storage (not cookies)">
              <p>
                Some features keep data in your browser&rsquo;s <Code>localStorage</Code>. It is never sent
                automatically with requests, and it stays on your device until you clear it.
              </p>
              <Table
                caption="localStorage keys used by StudentStack"
                head={["Key", "What it holds"]}
                rows={[
                  [<Code key="t">theme</Code>, "Light or dark mode preference."],
                  [
                    <Code key="f">studentstack:last-filters</Code>,
                    "The filters you last used in the directory, including any search text you typed.",
                  ],
                  [
                    <Code key="e">studentstack:eligibility:v1</Code>,
                    "Your optional eligibility profile: country, state, level, year, field, verification methods, and school email domain.",
                  ],
                  [
                    <Code key="o">studentstack:eligible-only:v1</Code>,
                    "Whether “Only what I’m eligible for” is switched on.",
                  ],
                ]}
              />
              <p>
                If you are signed in, the eligibility profile is copied to your account so it follows you to another
                device. Everything else stays in the browser. To clear it, use your browser&rsquo;s &ldquo;clear site
                data&rdquo; option, or sign out and remove the site&rsquo;s data.
              </p>
            </Section>

            <Section id="why" title="Why we use it">
              <Table
                caption="Purposes and legal bases"
                head={["Purpose", "What it relies on"]}
                rows={[
                  [
                    "Creating and securing your account, saving bookmarks and reviews, sending the digest you asked for.",
                    "Performing the service you signed up for (contract).",
                  ],
                  [
                    "Remembering your eligibility answers so the eligibility filter works.",
                    "Your consent. You can clear it at any time.",
                  ],
                  [
                    "Understanding which offers and pages are useful, in aggregate.",
                    "Legitimate interest in improving the directory. No profiling, no advertising.",
                  ],
                  [
                    "Detecting abuse, spam submissions, and broken links.",
                    "Legitimate interest in keeping the service safe and accurate.",
                  ],
                  ["Meeting legal obligations.", "Legal obligation."],
                ]}
              />
              <p>
                We do not make automated decisions that have legal or similarly significant effects on you. The
                &ldquo;For you&rdquo; sort is a relevance ranking; it never hides an offer from you and it is not a
                decision about your eligibility.
              </p>
            </Section>

            <Section id="sharing" title="Who else sees it">
              <p>
                We use a small number of service providers. They process data on our instructions under their own
                data-processing terms, and only for the purposes below.
              </p>
              <Table
                caption="Service providers"
                head={["Provider", "Role", "Data"]}
                rows={[
                  [
                    "Supabase",
                    "Authentication and Postgres database",
                    "Account, profile, bookmarks, reviews, claim answers, submissions, feedback, click events.",
                  ],
                  [
                    "Vercel",
                    "Hosting, server logs, cookieless analytics",
                    "Request logs, aggregate page metrics.",
                  ],
                  ["Resend", "Sending the weekly digest and unsubscribe links", "Email address, digest content."],
                  ["Google", "Optional sign-in and Gmail feedback notifications", "Authentication information and, when feedback notifications are configured, feedback messages and contact details."],
                ]}
              />
              <p>
                We do not sell personal data. We do not share it with advertisers or data brokers. We may disclose data
                if a law requires it, or to protect the rights and safety of users, and we will tell you unless the law
                forbids it. Content you post publicly &mdash; a review, or a submission with a public credit &mdash; is
                visible to everyone.
              </p>
              <p>
                Aggregated, de-identified numbers may be published, for example &ldquo;1,200 students viewed this page
                last week&rdquo;. They never identify you.
              </p>
            </Section>

            <Section id="transfers" title="Where it is processed">
              <p>
                Our providers may store data outside India, including in the United States and the European Union. Where
                required, transfers rely on standard contractual clauses or an equivalent safeguard. If you need the
                specifics for a compliance review, email us and we will tell you which region your data sits in.
              </p>
            </Section>

            <Section id="retention" title="How long we keep it">
              <ul className="flex list-disc flex-col gap-2 pl-5">
                <li>Account and profile: while your account exists.</li>
                <li>Bookmarks, reviews, votes, submissions: while the account exists, or until you delete the item.</li>
                <li>
                  Click events: kept to produce the &ldquo;most clicked&rdquo; sort and aggregate statistics; raw rows
                  are removed once they are no longer needed for those counts.
                </li>
                <li>
                  What happened when you claimed an offer: 180 days after your last answer, then deleted in the next
                  weekly clean-up, or sooner if you remove it on the offer&rsquo;s page.
                </li>
                <li>Offer reports and notes: while we need them to explain what we decided about a listing.</li>
                <li>Page-level analytics are aggregate only; retention follows our hosting provider&rsquo;s policy.</li>
                <li>Server logs: per our hosting provider&rsquo;s retention, typically 30 days.</li>
                <li>
                  Digest emails: until you unsubscribe. We keep the unsubscribe record so we do not email you again.
                </li>
                <li>Deletion requests: completed within 30 days, with a short backup window after that.</li>
              </ul>
            </Section>

            <Section id="security" title="Security">
              <p>
                Traffic is encrypted in transit with HTTPS/TLS. The database enforces row-level security, and
                application tables are not reachable through Supabase&rsquo;s public data API. Production access is
                limited to the maintainer. We do not store passwords, card numbers, or government identifiers, which
                removes the highest-value targets.
              </p>
              <p>
                No system is perfect. If you find a security issue, email{" "}
                <a className="underline underline-offset-2" href={`mailto:${SECURITY_EMAIL}`}>
                  {SECURITY_EMAIL}
                </a>{" "}
                and please do not test it against other people&rsquo;s accounts.
              </p>
            </Section>

            <Section id="rights" title="Your rights">
              <p>Under India&rsquo;s DPDP Act, and under GDPR/UK GDPR where it applies, you can ask to:</p>
              <ul className="flex list-disc flex-col gap-2 pl-5">
                <li>know what we hold about you and receive a copy;</li>
                <li>correct anything that is wrong;</li>
                <li>delete your account and the data attached to it;</li>
                <li>withdraw consent, for example by turning off the digest or clearing your eligibility profile;</li>
                <li>object to processing that relies on legitimate interest;</li>
                <li>nominate someone to exercise your rights if you die or become incapacitated (DPDP Act);</li>
                <li>
                  complain to a regulator: the Data Protection Board of India, or your local EU/UK supervisory
                  authority.
                </li>
              </ul>
              <p>
                Email{" "}
                <a className="underline underline-offset-2" href={`mailto:${PRIVACY_EMAIL}`}>
                  {PRIVACY_EMAIL}
                </a>{" "}
                from the address on your account. We respond within 30 days. We may ask you to confirm you control the
                account; we will not ask for more than that.
              </p>
              <p>
                There is no self-serve &ldquo;delete account&rdquo; button yet. Email us and we will delete the account
                and its rows manually.
              </p>
            </Section>

            <Section id="minors" title="Minors">
              <p>
                StudentStack is aimed at students, including high-school students. If you are under 18, please use it
                with the knowledge and consent of a parent or guardian, and do not submit personal documents. We do not
                knowingly allow anyone under 13 to create an account. If you believe a child under 13 has created one,
                email us and we will delete it.
              </p>
            </Section>

            <Section id="analytics-choice" title="Analytics and tracking choices">
              <p>
                Our analytics are cookieless and aggregate, so there is no cross-site advertising profile to opt out of.
                If we ever add optional analytics that identify individuals, we will ask for consent first and honour
                Global Privacy Control and Do Not Track signals.
              </p>
            </Section>

            <Section id="changes" title="Changes to this page">
              <p>
                If a change matters &mdash; a new provider, a new cookie, a new category of data &mdash; we will email
                registered users and update the date at the top before the change takes effect. Continuing to use
                StudentStack after an update means you accept the updated page.
              </p>
            </Section>

            <Section id="contact" title="Contact">
              <p>
                Privacy, access, correction, and deletion:{" "}
                <a className="underline underline-offset-2" href={`mailto:${PRIVACY_EMAIL}`}>
                  {PRIVACY_EMAIL}
                </a>
                .
                <br />
                Security vulnerabilities:{" "}
                <a className="underline underline-offset-2" href={`mailto:${SECURITY_EMAIL}`}>
                  {SECURITY_EMAIL}
                </a>
                .
                <br />
                Grievance Officer under the DPDP Act: reachable at the privacy address above. We respond within 30 days.
              </p>
              <p>
                See also the{" "}
                <Link className="underline underline-offset-2" href="/api-docs">
                  API documentation
                </Link>{" "}
                and the{" "}
                <Link className="underline underline-offset-2" href="/directory">
                  directory
                </Link>
                .
              </p>
            </Section>
          </article>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
