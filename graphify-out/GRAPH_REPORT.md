# Graph Report - .  (2026-12-09)

## Corpus Check
- 286 files · ~226,445 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1354 nodes · 2969 edges · 112 communities (69 shown, 43 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 48 edges (avg confidence: 0.74)
- Token cost: unavailable (agent usage was not reported)

## Community Hubs (Navigation)
- Bookmarks and Profiles
- Directory and Presets
- Admin and Reviews
- Flagship Link Health
- Deadlines and Calendars
- Homepage and Editing
- Shared Dependencies
- Flagship Data Normalization
- Weekly Digest
- TypeScript Configuration
- Markdown Parsing
- Application Layouts
- RSS Deadline Ingestion
- Product and Moderation
- UI Component Configuration
- Authentication and Sign-in
- Public Resource APIs
- Resource Detail Pages
- External Data Ingestion
- Resource Editing Form
- Eligibility and Filtering
- Ingestion Dashboard
- Project Scripts
- User Reports
- Resource Dialogs
- Comparison Metadata
- Loading and ID Cards
- GitHub Data Sources
- Development Dependencies
- API Documentation
- Opportunity Desk
- Admin Resource Actions
- Resource Cards
- IP Address Security
- Admin and Click Tracking
- Input Components
- Command Tag Filters
- Ingestion Execution
- Submission Validation
- Submission Pages
- Submission Forms
- Bookmarks and Popovers
- Database Schema
- Ingestion Moderation
- Ingestion Queries
- Duplicate Matching
- Supabase Client
- 3D Metallic Card
- Promotional Graphic
- Directory Filters
- Package Metadata
- Pagination
- CI Pipeline
- Database Seeding
- Visual Design Principles
- Homepage Copy
- Contribution Verification
- Calendar and Bookmarks
- Leather Sleeve Images
- Shiny Button
- Badges
- Project Instructions
- Content Design Rules
- eslint
- eslint config mjs
- eslint config next
- Dependabot Weekly Dependency Updates
- Dependency Review Policy
- jsdom
- next config ts
- tailwindcss
- tailwindcss postcss
- testing library jest dom
- testing library react
- types node
- types react dom
- types three
- vitest
- postcss config mjs
- The Grinder
- Helpful Review Votes
- Black leather sleeve product image
- Logo dark color scheme adaptation
- Dark mode adaptive icon colors
- vercel json
- GitHub Sponsorship
- pnpm Build and Dependency Controls
- The Contributor
- The Explorer
- The Moderator
- The Planner
- Fresh Data Dynamic Rendering
- RLS and Server Action Authorization
- Document icon with folded corner and text lines
- Globe icon
- Next js logo
- White triangular graphic
- Browser window icon
- Side by side Comparisons
- For You Personalized Sort
- Public Resource API

## God Nodes (most connected - your core abstractions)
1. `createServerSupabaseClient()` - 35 edges
2. `Resource` - 30 edges
3. `DirectoryClient()` - 25 edges
4. `getSiteUrl()` - 22 edges
5. `getCategories()` - 20 edges
6. `scripts` - 19 edges
7. `hasDatabase()` - 19 edges
8. `db` - 16 edges
9. `verifyAdmin` - 16 edges
10. `r()` - 16 edges

## Surprising Connections (you probably didn't know these)
- `The Real Numbers Rule` --semantically_similar_to--> `Real Content over Decoration`  [INFERRED] [semantically similar]
  DESIGN.md → PRODUCT.md
- `applyFlagship()` --indirect_call--> `r()`  [INFERRED]
  scripts/flagship.ts → src/lib/ingestion/classify-match.test.ts
- `normalizeStudentResources()` --indirect_call--> `r()`  [INFERRED]
  scripts/student-resources.ts → src/lib/ingestion/classify-match.test.ts
- `main()` --calls--> `flagshipsNeedingRefresh()`  [EXTRACTED]
  scripts/check-flagship-dates.ts → src/lib/flagship-freshness.ts
- `main()` --calls--> `adminEmails()`  [EXTRACTED]
  scripts/create-admin.ts → src/lib/admin/roles.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Student and automated candidates enter human moderation** — readme_ingestion, readme_submissions, product_moderation_gate, product_moderator [EXTRACTED 1.00]
- **Scheduled freshness and deadline communications** — readme_vercel_cron, readme_link_health, readme_ingestion, readme_weekly_digest [EXTRACTED 1.00]
- **Eligibility and saved deadline tracking** — readme_accountless_eligibility, readme_bookmarks, readme_deadline_feeds, progress_personal_calendar_token [INFERRED 0.75]

## Communities (112 total, 43 thin omitted)

### Community 0 - "Bookmarks and Profiles"
Cohesion: 0.05
Nodes (68): GET(), getUser, GET(), getUser, signedOutBody, BookmarkActionResult, currentUserId(), enableCalendarFeed() (+60 more)

### Community 1 - "Directory and Presets"
Cohesion: 0.05
Nodes (71): ComparePage(), DirectoryPage(), generateMetadata(), getCachedResources, PresetPage(), DirectoryClient(), DURATION_LABELS, EMPTY_FUSE (+63 more)

### Community 2 - "Admin and Reviews"
Cohesion: 0.06
Nodes (49): main(), signOutAdmin(), login(), GET(), GET(), get(), getUser, currentUser() (+41 more)

### Community 3 - "Flagship Link Health"
Cohesion: 0.08
Nodes (40): main(), GET(), FlagshipRefreshList(), ResourceEligibility, BrokenLink, buildBrokenLinksMessage(), buildNewSubmissionMessage(), getSubmissionsWebhookUrl() (+32 more)

### Community 4 - "Deadlines and Calendars"
Cohesion: 0.10
Nodes (32): RFC-5545, DeadlineCard(), DeadlinesList(), URGENCY_BADGE, URGENCY_CLASS, DeadlinesPage(), metadata, GET() (+24 more)

### Community 5 - "Homepage and Editing"
Cohesion: 0.12
Nodes (35): EditResourcePage(), GET(), COST_LABELS, FEATURED_SLUGS, Home(), PASS_COLORS, submitResource(), apiFilterConditions() (+27 more)

### Community 6 - "Shared Dependencies"
Cohesion: 0.05
Nodes (41): class-variance-authority, cmdk, cn, drizzle-orm, fuse.js, lucide-react, motion, next (+33 more)

### Community 7 - "Flagship Data Normalization"
Cohesion: 0.10
Nodes (34): applyFlagship(), flagshipToResource(), CATEGORY_ICONS, COST_TYPE_MAP, deriveCreditCardRequired(), deriveDuration(), deriveVerificationNeeded(), NormalizedCategory (+26 more)

### Community 8 - "Weekly Digest"
Cohesion: 0.11
Nodes (31): GET(), RFC-8058, POST(), RFC-8058, metadata, unsubscribe(), UnsubscribePage(), buildDigestHtml() (+23 more)

### Community 9 - "TypeScript Configuration"
Cohesion: 0.07
Nodes (28): dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+20 more)

### Community 10 - "Markdown Parsing"
Cohesion: 0.13
Nodes (23): cleanText(), firstLink(), ListedLink, MarkdownLink, parseLinkList(), parseMarkdownTables(), splitRow(), AYUSH (+15 more)

### Community 11 - "Application Layouts"
Cohesion: 0.10
Nodes (13): AdminLayout(), AdminLoginForm(), metadata, geistMono, geistSans, metadata, metadata, SiteFooter() (+5 more)

### Community 12 - "RSS Deadline Ingestion"
Cohesion: 0.16
Nodes (21): topTags(), decodeEntities(), ENTITIES, extractDeadline(), fetchText(), firstDate(), monthIndex(), MONTHS (+13 more)

### Community 13 - "Product and Moderation"
Cohesion: 0.08
Nodes (25): StudentStack Initial Agent Brief, Contributor Guide, Moderation Gate, Out-linking Directory, Self-reported Eligibility, StudentStack Product, Local-first Eligibility Sync, Flagship Freshness Rules (+17 more)

### Community 14 - "UI Component Configuration"
Cohesion: 0.08
Nodes (24): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+16 more)

### Community 15 - "Authentication and Sign-in"
Cohesion: 0.15
Nodes (17): GET(), siteOrigin(), callbackUrl(), EmailSignInState, signInWithEmail(), signInWithGoogle(), signOut(), SUBMISSION_FIELDS (+9 more)

### Community 16 - "Public Resource APIs"
Cohesion: 0.19
Nodes (16): GET(), get(), mockGet, GET(), parseLimitParam(), parsePageParam(), canned, get() (+8 more)

### Community 17 - "Resource Detail Pages"
Cohesion: 0.17
Nodes (17): Column, COLUMNS, generateMetadata(), getCachedResourceBySlug, jsonLd(), pageDescription(), ResourcePage(), reviewDate (+9 more)

### Community 18 - "External Data Ingestion"
Cohesion: 0.21
Nodes (19): apifySources(), CHALLENGE_KINDS, ChallengeRow, challengeSource(), clip(), FLAGSHIP_INTERNSHIP_COMPANIES, HackathonRow, hackathonSource() (+11 more)

### Community 19 - "Resource Editing Form"
Cohesion: 0.17
Nodes (15): NewResourcePage(), COST_TYPES, DURATION_OPTIONS, ResourceForm(), STATUS_OPTIONS, VERIFICATION_OPTIONS, RESOURCE_KIND_VALUES, ELIGIBILITY_LEVELS (+7 more)

### Community 20 - "Eligibility and Filtering"
Cohesion: 0.16
Nodes (13): COUNTRIES, EligibilityForm(), EligibilitySheet(), SHORTCUTS, Dialog(), DialogContent(), DialogDescription(), DialogFooter() (+5 more)

### Community 21 - "Ingestion Dashboard"
Cohesion: 0.14
Nodes (16): buildIngestionHref(), CandidateCard(), candidateFacts(), COST_TYPES, dateOnly, dateTime, DuplicateCard(), HEALTH_CLASS (+8 more)

### Community 22 - "Project Scripts"
Cohesion: 0.11
Nodes (19): scripts, build, check:flagship-dates, db:check, db:generate, db:migrate, db:push, db:seed (+11 more)

### Community 23 - "User Reports"
Cohesion: 0.14
Nodes (11): POST(), REPORT_KIND_LABEL, REPORT_KINDS, ReportKind, post(), target, REPORT_OPTIONS, ReportBrokenLink() (+3 more)

### Community 24 - "Resource Dialogs"
Cohesion: 0.19
Nodes (13): COST_BADGE_STYLE, DURATION_LABELS, ResourceDetailDialog(), VERIFICATION_LABELS, COST_BADGE_STYLE, faviconUrl(), ResourceIcon(), ResourceRow() (+5 more)

### Community 25 - "Comparison Metadata"
Cohesion: 0.19
Nodes (12): generateMetadata(), GET(), COMPARISON_SETS, ComparisonSet, comparisonSetsForResource(), getComparisonSet(), buildLlmsTxt(), listedSlugs (+4 more)

### Community 26 - "Loading and ID Cards"
Cohesion: 0.14
Nodes (9): IdCard(), MetallicCard3D, Zone, HomePreloader(), PassCardSkeleton(), ReadyWindow, useAutonomousProgress(), WordmarkShimmerLoader() (+1 more)

### Community 27 - "GitHub Data Sources"
Cohesion: 0.21
Nodes (13): brabble, scholars4dev, ayushPrograms, deepanshuPrograms, eduPerks, githubStudentPack, latestCommitSha(), file (+5 more)

### Community 28 - "Development Dependencies"
Cohesion: 0.12
Nodes (17): dotenv-cli, drizzle-kit, devDependencies, dotenv-cli, drizzle-kit, @playwright/test, tsx, @types/react (+9 more)

### Community 29 - "API Documentation"
Cohesion: 0.18
Nodes (9): ApiDocsPage(), metadata, PARAMS, metadata, generateStaticParams(), robots(), sitemap(), getAllResourceSlugs() (+1 more)

### Community 30 - "Opportunity Desk"
Cohesion: 0.21
Nodes (15): DMY, extractDeadline(), field(), KEYWORDS, mapOpportunityDeskItem(), MDY, MONTHS, OpportunityDeskItem (+7 more)

### Community 31 - "Admin Resource Actions"
Cohesion: 0.30
Nodes (14): approveSubmission(), createResource(), deleteResource(), parseTags(), refreshPublicPages(), rejectSubmission(), updateResource(), updateResourceStatus() (+6 more)

### Community 32 - "Resource Cards"
Cohesion: 0.17
Nodes (7): COST_LABEL, faviconUrl(), ResourceCard, ResourceIcon(), mockResource, RatingInput(), RatingStars()

### Community 33 - "IP Address Security"
Cohesion: 0.31
Nodes (11): IPV4_BLOCKED, ipv4ToInt(), IPV6_BLOCKED, ipv6InSubnet(), ipv6ToBigInt(), isBlockedIp(), METADATA_HOSTNAMES, assertPublicUrl() (+3 more)

### Community 34 - "Admin and Click Tracking"
Cohesion: 0.24
Nodes (8): findUserId(), main(), normalizeAll(), main(), POST(), click(), client, db

### Community 35 - "Input Components"
Cohesion: 0.21
Nodes (7): InputGroup(), InputGroupAddon(), inputGroupAddonVariants, InputGroupButton(), inputGroupButtonVariants, Input(), Textarea()

### Community 36 - "Command Tag Filters"
Cohesion: 0.26
Nodes (6): Command(), CommandEmpty(), CommandGroup(), CommandInput(), CommandItem(), CommandList()

### Community 37 - "Ingestion Execution"
Cohesion: 0.23
Nodes (8): CandidateRow, IngestionRunResult, RunOptions, SourceRunSummary, now, CandidateFields, IngestionSource, RawCandidate

### Community 38 - "Submission Validation"
Cohesion: 0.26
Nodes (10): LIMITS, normalizeUrl(), slugify(), SUBMISSION_COST_TYPES, SubmissionField, SubmissionValue, cats, fieldError() (+2 more)

### Community 39 - "Submission Pages"
Cohesion: 0.24
Nodes (9): metadata, SIGN_IN_ERRORS, submissionStatus(), SubmitPage(), submittedDate, SubmitForm(), SignInUnavailable(), getSubmissionsByUser() (+1 more)

### Community 40 - "Submission Forms"
Cohesion: 0.24
Nodes (9): COST_OPTIONS, describedBy(), Field(), FieldChrome, initialState, REGION_OPTIONS, Select(), SubmitFormInner() (+1 more)

### Community 41 - "Bookmarks and Popovers"
Cohesion: 0.25
Nodes (5): BookmarkButton(), useBookmarks(), Popover(), PopoverContent(), PopoverTrigger()

### Community 43 - "Database Schema"
Cohesion: 0.18
Nodes (9): bookmarks, categories, clickEvents, ingestionCandidates, ingestionSources, profiles, resources, reviews (+1 more)

### Community 44 - "Ingestion Moderation"
Cohesion: 0.44
Nodes (7): approveCandidate(), rejectAllFromSource(), rejectCandidate(), baseCandidate, getCandidateById(), markCandidateReviewed(), rejectPendingFromSource()

### Community 45 - "Ingestion Queries"
Cohesion: 0.42
Nodes (7): GET(), getExistingCandidateKeys(), getPendingCandidateUrlKeys(), getSourceStates(), insertCandidates(), saveSourceRuns(), SourceState

### Community 46 - "Duplicate Matching"
Cohesion: 0.36
Nodes (8): classifyMatch(), hostOf(), MatchResult, normalizeName(), SHARED_HOSTS, existing, runIngestion(), urlMatchKey()

### Community 47 - "Supabase Client"
Cohesion: 0.24
Nodes (4): config, proxy(), mockCreateClient, run()

### Community 48 - "3D Metallic Card"
Cohesion: 0.36
Nodes (8): checkWebGL(), createBackTexture(), createFrontTexture(), createRoundedFaceGeometry(), createStudioEnvMap(), MetallicCard3D(), MetallicCard3DProps, Zone

### Community 50 - "Promotional Graphic"
Cohesion: 0.33
Nodes (7): StudentStack featured promotional graphic, Free software, cloud credits, scholarships and stipends, 600+ student offers in one searchable list, Student pass card illustration, StudentStack, Dark two-column promotional layout with stacked colorful cards, studentstack-beta.vercel.app

### Community 51 - "Directory Filters"
Cohesion: 0.29
Nodes (6): COST_EXTRA, COST_TYPES, FilterPanel(), PLATFORM_TAGS, TagFilter(), RegionFilter

### Community 52 - "Package Metadata"
Cohesion: 0.33
Nodes (5): license, name, packageManager, private, version

### Community 53 - "Pagination"
Cohesion: 0.53
Nodes (4): normalizePagination(), paginate(), Paginated, items

### Community 55 - "CI Pipeline"
Cohesion: 0.50
Nodes (5): CI Build, CI Pipeline, CI Preview and Production Deployment, CI E2E Tests, CI Security Audit

### Community 56 - "Database Seeding"
Cohesion: 0.50
Nodes (4): Raw Offer Data Normalization, Disposable Database Seeding Warning, Resource Seeding Pipeline, Supabase PostgreSQL and Auth

### Community 57 - "Visual Design Principles"
Cohesion: 0.50
Nodes (4): Category Wallet, The One Amber Rule, The Student Pass, Student Pass Card

### Community 59 - "Contribution Verification"
Cohesion: 0.67
Nodes (3): Contribution Verification, Pull Request Checklist, Fake Database for Unit Tests

### Community 60 - "Calendar and Bookmarks"
Cohesion: 0.67
Nodes (3): Personal Calendar Token, Bookmarks and Application Tracker, Global and Personal Deadline Feeds

### Community 61 - "Leather Sleeve Images"
Cohesion: 0.67
Nodes (3): Black stitched leather sleeve, Black leather StudentStack sleeve with stitched edges and central opening, StudentStack wordmark and purple S emblem

## Knowledge Gaps
- **371 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `config` (+366 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **43 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Resource` connect `Resource Detail Pages` to `Resource Cards`, `Directory and Presets`, `Bookmarks and Profiles`, `Deadlines and Calendars`, `Ingestion Execution`, `Homepage and Editing`, `Submission Validation`, `Duplicate Matching`, `Resource Editing Form`, `Ingestion Dashboard`, `User Reports`, `Resource Dialogs`, `Comparison Metadata`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Why does `createServerSupabaseClient()` connect `Admin and Reviews` to `Bookmarks and Profiles`, `Homepage and Editing`, `Submission Pages`, `Ingestion Moderation`, `Authentication and Sign-in`, `Admin Resource Actions`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Why does `db` connect `Admin and Click Tracking` to `Bookmarks and Profiles`, `Admin and Reviews`, `Flagship Link Health`, `Homepage and Editing`, `Weekly Digest`, `Ingestion Moderation`, `Ingestion Queries`, `Authentication and Sign-in`, `User Reports`, `Admin Resource Actions`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `DirectoryClient()` (e.g. with `r()` and `tag()`) actually correct?**
  _`DirectoryClient()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _371 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Bookmarks and Profiles` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._
- **Should `Directory and Presets` be split into smaller, more focused modules?**
  _Cohesion score 0.050817160367722165 - nodes in this community are weakly interconnected._

> Extraction accounting: semantic agent token usage was not provided by the harness; token cost is unavailable. SQL structural extraction omitted 10 files because tree_sitter_sql was unavailable.
