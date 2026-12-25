# Contributing to StudentStack

Thanks for helping improve the directory. For a bug, include the route, steps to
reproduce, and expected behavior. Before starting a larger change, open an issue
to discuss the scope and check existing issues and pull requests for duplicates.

## Set up a local checkout

1. Fork the repository and clone your fork.
2. Create a branch for your change.
3. Install Node.js LTS and pnpm. The package manager version is recorded in
   [`package.json`](package.json).
4. Run `pnpm install --frozen-lockfile` from the repository root.

Read [README.md](README.md) for the architecture and full Supabase setup.
[PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md), and
[student-resources-prd.md](student-resources-prd.md) describe product decisions;
[PROGRESS.md](PROGRESS.md) records implementation decisions.

## Configure the app

Copy `.env.example` to `.env.local` and fill in the values for **your development
Supabase project**. Do not commit `.env.local`, credentials, or exported user data.

| Variable | Used for |
| --- | --- |
| `POSTGRES_URL` | App database connection, using the transaction pooler on port 6543 |
| `POSTGRES_URL_NON_POOLING` | Drizzle commands, using the session pooler on port 5432 |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public client API key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for the admin creation script |
| `ADMIN_EMAIL` | Account(s) allowed into the admin dashboard, comma-separated |
| `CRON_SECRET` | Authentication for the link-health cron endpoint |
| `SUBMISSIONS_WEBHOOK_URL` | Optional webhook pinged when a student submits an offer; falls back to `LINK_HEALTH_WEBHOOK_URL` |
| `RESEND_API_KEY` | Optional: Resend API key for the weekly digest email |
| `DIGEST_FROM_EMAIL` | Optional: verified sender address for the weekly digest |
| `DIGEST_SECRET` | Optional: signs digest unsubscribe links (defaults to `CRON_SECRET`) |
| `APIFY_TOKEN` | Optional: enables the paid Apify ingestion sources |
| `GITHUB_TOKEN` | Optional: raises the GitHub API rate limit for ingestion change detection |

Use the Supavisor pooler host as described in the README. The direct Supabase
database host may require IPv6 connectivity.

Run `pnpm db:push` to apply the schema to your development database, then
`pnpm dev` to start the app at <http://localhost:3000>.

You can also run `pnpm dev` before setting anything up. Without `POSTGRES_URL` the
app serves mock data, and without the two Supabase variables the pages that need
sign-in (`/submit`, `/my-list`, `/onboarding`) show a "Sign-in isn't set up here"
notice instead of the sign-in form.

### Seed data and migrations

`offers.json` is intentionally ignored by Git. If you need the seeded directory,
ask a maintainer how to obtain the input and place it at the repository root before
running `pnpm db:seed`.

`student_resources.json` is optional and also ignored by Git. When it's present at the
repository root, `pnpm db:seed` adds its net-new rows. The curated flagship
opportunities in `src/lib/flagship-opportunities.ts` are always seeded. If you update a
program's dates there, use only dates from the program's official page and update its
`source` and `verifiedOn` fields.

The admin dashboard's "Curated programs to re-check" section, and the weekly
link-health webhook message when `LINK_HEALTH_WEBHOOK_URL` is set, list the entries
whose dates need attention, each with the reason and a link to its `source`. To clear an
entry, open that page and then:

- if a new cycle is announced, update `opensAt`, `deadline`, and `recurrence` if the
  month moved;
- if nothing new is published yet, leave the old dates as they are (they show as a
  past cycle);
- in either case, set `verifiedOn` to the day you checked. A re-verified entry stays off
  the list until its usual opening month comes round again or 180 days pass.

The rules are in `src/lib/flagship-freshness.ts`.

### Claim guides

The "How to claim" sections on `/r/[slug]` come from `src/lib/claim-guides.ts`, keyed by
resource slug. Resources without an entry show no section.

- **Add or update:** follow the provider's official pages yourself, write only what they
  say, link each page in `sources`, and set `checkedOn` to the day you checked. Do not use
  forum posts, or another product's terms.
- **Re-check:** after 180 days a guide shows an "out of date" notice. Compare every step and
  note with its sources, then update `checkedOn`. A passing link-health check is not enough.
- **Remove:** delete the entry if the offer ends or you can no longer confirm the steps.

In the PR, list the sources and the date you checked for each guide.

### Verification facts

`resources.verification_details` holds what a provider's own page says about verifying as a
student. Admins edit it under "Verification facts" on the resource form, and it shows on
`/r/[slug]` and in the API as `verificationDetails`. The rules are in
`src/lib/verification-details.ts`.

- **Use the official page only.** Record its URL and the day you checked it. Never copy facts
  from another provider, a forum, or the older `verificationNeeded` field, whose `none` value
  only means that no requirement was found.
- **Unknown is not "none".** Leave anything the page doesn't say blank. Use "Source says no
  verification is required" only when it says exactly that.
- **Email domains** belong to that one provider. `.edu` means any address ending that way;
  `example.edu` means only that domain.
- **Clear** the facts by setting the status to "Not reviewed".
- **Seeding** adds the facts in `PILOT_VERIFICATION` to newly created rows only. It never
  changes them on a row that exists, so enter those in `/admin`.
- **Never collect** students' email addresses, IDs, or documents.

**Matching.** `src/lib/eligibility.ts` compares these facts with the student's profile, so a wrong
fact hides or shows offers. An accepted domain list is per offer: `.ac.uk` on one offer says
nothing about another, and country or a familiar ending is never used as a guess. If the facts
don't settle it, the offer stays visible as "Can't check". Offers nobody has reviewed, and profiles
saved before these questions existed (no `version: 2`), still match on `verificationNeeded`.
Profiles store the email domain only, never the address, and a match never means the provider will
approve the student.

**Deploy:** apply migration `0014` before the new code. Every resource query reads the new
column, so without it the site falls back to sample data. Existing rows start as not reviewed.
**Roll back:** deploy the old code first; it ignores the column. Only then, if you need to,
export the column and run `ALTER TABLE "resources" DROP COLUMN "verification_details";`. Dropping
it deletes the facts admins entered.

### Checkout requirements

`resources.checkout_constraints` holds what a provider's own page says about the account or store
region, or the currency, needed to pay. Admins edit it under "Checkout requirements" on the resource
form. It shows on `/r/[slug]`, in "My list", and in the API as `checkoutConstraints`. The rules are
in `src/lib/checkout-constraints.ts`.

- **Not availability.** `regions`, `regionLocked` and `eligibility.countries` say where an offer is
  open. Never fill one in from the other. Checkout facts never hide an offer; a student whose profile
  country differs only sees a "Can't check" line.
- **Official page only,** with its URL and the day you checked it, separately for region and currency.
  A price shown in one currency is not a rule that you must pay in it.
- **Blank means not reviewed.** Set a part to "Not reviewed" to clear it.
- **Never** suggest changing an account's region or getting around a provider's rules in a note.
- **Seeding** adds `PILOT_CHECKOUT` to newly created rows only and never changes an existing one.

**Deploy:** apply migration `0015` before the new code, for the same reason as `0014` above.
**Roll back:** deploy the old code first, then, if you need to, export the column and run
`ALTER TABLE "resources" DROP COLUMN "checkout_constraints";`.

### Application fees and reports

**Fees.** `resources.application_fee` holds what a provider's own page says about paying to apply.
Admins edit it under "Application fee" on the resource form; the rules are in
`src/lib/application-fee.ts`. Use the official page only. "Not reviewed" is never shown as free to
apply. Seeding adds `PILOT_FEES` to newly created rows only. The answer contributors give on
`/submit` is a hint for reviewers and is never published.

**Reports.** Students report a problem from a card or `/r/[slug]`, and admins review it on
`/admin/reports`.

- One open row per resource and problem type in `resource_reports`. Repeats raise its count and keep
  up to five different notes, so a burst can't fill the queue.
- Three or more reports only move an item up the list ("Review first"). Nothing is hidden, labelled,
  or published automatically, and a fee alone is not evidence of fraud.
- An admin dismisses the report, confirms it, opens the listing for editing, or hides the listing with
  a reason. Closed reports record who decided what, when, and why.
- A hidden listing has `approved = false` and a `hidden_reason`. Restore it from `/admin/reports`.
- Never show notes, counts, or accusations on a public page or in the API.
- Reports sent before this change are still in the `/admin` queue as unapproved resources. They can
  only be dismissed there.

**Deploy:** apply migration `0016` before the new code, for the same reason as `0014` above.
**Roll back:** restore every hidden listing first. The old code would show them as new submissions, and
its "Reject" button deletes. Then deploy the old code. Export the data before dropping
`resource_reports` or the `application_fee`, `submitter_fee_answer`, `hidden_reason` and
`hidden_at` columns.

### Deadline dates and times

`resources.deadline` is a timestamp, but its clock time is real only when
`resources.deadline_details` says so. The rules are in `src/lib/deadlines.ts`; use its helpers rather
than formatting or comparing `deadline` yourself.

| Precision | When | Shown as | Closes |
| --- | --- | --- | --- |
| `time` | The source gives a time and zone | Date, time and zone; a timed calendar event | At that instant |
| `date` | The source gives a date only | Date; an all-day event | When the date has ended everywhere: 12:00 UTC the next day |
| none (`NULL`) | Nobody has checked, including every older row | Same as `date`, marked "not confirmed" | Same as `date` |

- **Adding a time:** on the resource form, enter the date, time and zone exactly as the official page
  writes them, with its URL and the day you checked. Never work a time out from the stored timestamp.
- **Time zones:** use a region (`America/New_York`), which handles daylight saving, or an offset if the
  source gives one. EST and IST are refused because they mean several things. "Anywhere on Earth" is
  `-12:00`.
- **Curated programs:** set `deadlinePrecision` next to `deadline` in
  `src/lib/flagship-opportunities.ts`. Remove it when you change the date without checking the time.
- **Seeding** keeps details an admin confirmed for the same date, and drops them when a new cycle's
  date arrives. Imported candidates never get a time automatically.
- **Weekly email:** lists open deadlines from today (UTC) to seven days ahead.

**Deploy:** apply migration `0017` before the new code, for the same reason as `0014` above. It only
adds a column, so every existing deadline keeps its date and starts as not confirmed.
**Roll back:** deploy the old code first; it ignores the column. Export it before running
`ALTER TABLE "resources" DROP COLUMN "deadline_details";`.

### Deadline watch

Twice a week, the `/api/cron/ingest-resources` job also reads the official pages in
`src/lib/deadline-watch/watchlist.ts` and compares each deadline sentence with the last good one. A
change waits on `/admin/deadline-watch`. **It never edits a date, status, feed or file by itself.**
It shares the ingestion schedule (Mondays and Thursdays, 04:00 UTC) because hosting plans limit how
many cron jobs a project can have.

**Adding a page.** Only add a provider's own public page for a program we already list. Open it and
check that it states one full date, with the year, after a fixed label. Copy that label exactly.
Leave out pages with no year, several rounds under one label, a sign-in, a PDF, or a date that only
appears with JavaScript. Never add a link that someone submitted.

**What a check does**

| Result | Meaning | Last good text |
| --- | --- | --- |
| Baseline | First successful read, or a new address in the list | Saved. No alert |
| Unchanged | Same sentence, ignoring case and spacing | Kept |
| Changed | A different sentence with one full date | Replaced in the same step that queues the change |
| Inconclusive | Blocked, failed, or not exactly one full date | Kept, and tried again next run |

If saving fails, nothing is stored and the next run finds the change again. Overlapping runs take
turns, and the same text is never queued twice.

**Reviewing.** Open the official page and compare it yourself; the quoted text is evidence, not an
instruction. If the date is right, edit the listing and enter a time only with its zone. For a curated
program, also update `deadline`, `deadlinePrecision` and `verifiedOn` in
`src/lib/flagship-opportunities.ts`. Then mark the item as reviewed. Dismiss it if nothing needs to
change. If a page stays inconclusive, fix its label or remove it from the list.

**Deploy:** apply migration `0018` before the new code. It adds two tables and changes no existing one.
**Roll back:** deploy the old code, then drop `deadline_observations` and `deadline_watch_sources` if
you no longer need the review history.

### Claim outcome reports

Signed-in students can say what happened when they tried to claim an offer. The rules and limits are in
`src/lib/claim-outcomes.ts`; rows are in `claim_outcomes`.

- **Keep it separate.** Never use these reports to change or calculate anything else: approval, status,
  deadlines, `lastVerifiedAt`, verification facts, eligibility, ranking, ratings, or "got it" counts.
  Reviews and bookmarks are never turned into reports.
- **Collect little.** One outcome from a fixed list. No note, country, verification method, email
  domain, or proof. A breakdown by country or method was tried and dropped: shown next to the overall
  result, it could reveal exact answers in small groups.
- **Public view.** Only `summarizeClaims()` output may reach a page, and none of it is in the API. It
  needs 10 students in the last 180 days. Outcomes with fewer
  than 3 reports are left out, totals are rounded down to a multiple of 5, and shares are words ("Most", "Many", "A few"). Percentages, or other cutoffs, can
  reveal exact counts in small groups. A test tries every combination, so keep it passing.
- **One per student.** Answering again replaces the row. An account can report on 20 offers a day.
- **Moderation.** `/admin/claim-outcomes` lists the newest reports under an account code, never a user
  ID or email. Remove one report or all from an account; the offer stays as it is. Being negative is not
  a reason to remove a report.
- **Retention.** The weekly link-health cron deletes reports older than 180 days. When you delete an
  account on request, also delete its `claim_outcomes` rows by `user_id`.

**Deploy:** apply migration `0019` before the new code. It adds one table and changes no existing one.
**Roll back:** deploy the old code, then drop `claim_outcomes`. Don't keep it: without the new code
nothing deletes old reports and students can't remove theirs.

**Seeding deletes and reloads the resources and categories tables. Only run it
against a disposable development database, not a shared or production database.**

For schema changes, `pnpm db:generate` creates migration files under `drizzle/`.
Review those files before using `pnpm db:migrate` to apply them to your development
database. `pnpm db:check` checks generated migration consistency; it is not a
database connectivity test. `pnpm db:studio` opens the database browser.

### Submission limits and batch review

Two separate limits apply to `/submit`: five offers waiting for review, and 10 attempts per
account in 60 minutes (`src/lib/submission-limit.ts`).

- **What counts:** a send that passes the form's own checks. Typos don't use an attempt. All
  10 can be used at once, and the count starts over 60 minutes after the first.
- **Storage:** one row per account in `submission_attempts`, overwritten in place and updated
  in a single statement, so parallel requests share one count. Apply the migration before
  deploying the code.
- **If the database fails:** the submission is refused with a "try again" message.
- **No IP limit:** the app can't tell whether forwarding headers come from a trusted proxy on
  every host, so it doesn't use them. Submitting needs an account, and IP addresses are not stored.

`/admin/submissions` groups waiting submissions by domain. `www.example.com` counts as
`example.com`; any other subdomain is separate. An admin previews up to 25, picks which to
reject, and confirms. Approved offers, reports, and anything sent after the preview are never
touched. The counts are context for the reviewer, not a verdict.

## Verify a change

Run these checks from the repository root:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
```

Vitest discovers `src/**/*.test.{ts,tsx}` and uses jsdom with
[`vitest.setup.ts`](vitest.setup.ts). Put regression tests next to the affected
code and avoid requiring live services for unit tests. For code that queries
the database, mock `@/db` with the in-memory fake in
[`src/test/fake-db.ts`](src/test/fake-db.ts) (see `src/lib/resources.test.ts`). Coverage thresholds are
configured in [`vitest.config.ts`](vitest.config.ts). Use `pnpm test:watch` during
development.

For changes affecting application behavior, also run:

```sh
pnpm build
pnpm exec playwright install
pnpm test:e2e
```

Playwright discovers tests under `e2e/`, starts the production server with
`pnpm start`, and exercises desktop and mobile browser projects defined in
[`playwright.config.ts`](playwright.config.ts). Build first; `pnpm start` does
not create a production build. The suite runs without credentials: the app falls
back to mock data, and the admin sign-in test is skipped unless
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set.
To run one browser, pass `--project`, for example `pnpm test:e2e --project=chromium`.

If a check is blocked by missing credentials, seed input, or browser dependencies,
say so in the PR. Do not mark it as passing. Upstream CI may require repository
secrets that are not available to a fork.

## Submit a pull request

Keep the change focused on one issue and explain the user-facing effect. Push
your branch to your fork, then open a PR against this repository's default branch.
Use the [PR template](.github/pull_request_template.md): link the issue, describe
the change, list the commands and results you verified, and leave unchecked any
checks you did not run. Include screenshots for visible interface changes.

Do not include generated reports, build output, `node_modules`, or local
configuration in the diff. Include dependency lockfile changes only when changing
dependencies. Respond to review feedback with updates on the same branch.
