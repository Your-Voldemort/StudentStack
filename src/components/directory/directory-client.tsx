"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Fuse from "fuse.js";
import { X, LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { applyFilters, countByCategory, countByKind, countByRegion, demoteBroken, searchPlaceholder, statusRank, topTags, type DirectoryFilters, type RegionFilter } from "@/lib/directory-filters";
import type { Category, Resource, ResourceKind } from "@/lib/resources";
import { FilterPanel } from "./filter-panel";
import { MobileFilterSheet } from "./mobile-filter-sheet";
import { ResourceCard } from "./resource-card";
import { ShortcutsHelp } from "./shortcuts-help";
import { FilterAnnouncer } from "./filter-announcer";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { hasSignals, sortForYou } from "@/lib/personalization";
import { useViewerProfile } from "./use-viewer-profile";
import { EligibilitySheet } from "./eligibility-sheet";
import { isEligible } from "@/lib/eligibility";
import styles from "./directory.module.css";

type SortMode = "for-you" | "recommended" | "name" | "recent" | "free-first";

const PAGE_SIZE = 30;
const STORAGE_KEY = "studentstack:last-filters";

const VERIFICATION_LABELS: Record<string, string> = {
  none: "No verification",
  edu_email: ".edu email",
  github_student_pack: "GitHub Student Pack",
  student_id: "Student ID upload",
};

const DURATION_LABELS: Record<string, string> = {
  one_time: "One-time",
  one_year: "1 year",
  while_student: "While student",
  lifetime: "Lifetime",
};

function parseListParam(param: string | null): string[] {
  return param ? param.split(",").filter(Boolean) : [];
}

// Phase 1 opportunity-kind chips (issue #81). The "Scholarships" chip covers
// both scholarships and fellowships, matching the directory copy
// ("Scholarships & Fellowships").
const KIND_CHIPS: { key: string; label: string; kinds: ResourceKind[] }[] = [
  { key: "all", label: "All", kinds: [] },
  { key: "perk", label: "Perks", kinds: ["perk"] },
  { key: "scholarship", label: "Scholarships", kinds: ["scholarship", "fellowship"] },
  { key: "internship", label: "Internships", kinds: ["internship"] },
  { key: "mentorship", label: "Mentorship", kinds: ["mentorship"] },
  { key: "program", label: "Programs", kinds: ["program"] },
];

const KNOWN_KINDS = new Set<string>(KIND_CHIPS.flatMap((c) => c.kinds));

function parseKindParam(param: string | null): string[] {
  return parseListParam(param).filter((k) => KNOWN_KINDS.has(k));
}

function sameKindSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((k) => b.includes(k));
}

const KIND_VALUE_LABELS: Record<string, string> = {
  perk: "Perks",
  scholarship: "Scholarships",
  fellowship: "Fellowships",
  internship: "Internships",
  mentorship: "Mentorship",
  program: "Programs",
};

function kindSelectionLabel(kinds: string[]): string {
  const chip = KIND_CHIPS.find((c) => c.key !== "all" && sameKindSet(c.kinds, kinds));
  if (chip) return chip.label;
  return kinds.map((k) => KIND_VALUE_LABELS[k] ?? k).join(", ");
}

function replaceDirectoryUrl(nextUrl: string, router: ReturnType<typeof useRouter>) {
  if (typeof window !== "undefined" && typeof window.history?.replaceState === "function") {
    window.history.replaceState(window.history.state, "", nextUrl);
  } else {
    router.replace(nextUrl, { scroll: false });
  }
}

const EMPTY_FUSE = { search: () => [] } as unknown as Fuse<Resource>;
const fuseInstances = new WeakMap<Resource[], Fuse<Resource>>();

function getOrCreateFuse(resources: Resource[]): Fuse<Resource> {
  const existing = fuseInstances.get(resources);
  if (existing) return existing;
  const instance = new Fuse(resources, {
    keys: ["name", "tagline", "description", "tags"],
    threshold: 0.4,
    ignoreLocation: true,
  });
  fuseInstances.set(resources, instance);
  return instance;
}

function readStoredFilters(): Partial<DirectoryFilters> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<DirectoryFilters>) : {};
  } catch {
    return {};
  }
}

export function DirectoryClient({
  resources: allResources,
  categories,
  allTags,
  initialFilters,
}: {
  resources: Resource[];
  categories: Category[];
  allTags: string[];
  initialFilters?: Partial<DirectoryFilters>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Eligibility profile + "Only what I'm eligible for" (issue #84). The
  // toggle narrows the pool every filter, facet count, and search runs on.
  const { signals: profile, eligibility, saveEligibility, eligibleOnly, setEligibleOnly } = useViewerProfile();
  const [eligibilityOpen, setEligibilityOpen] = useState(false);
  const eligibleFilterOn = eligibleOnly && Boolean(eligibility);
  const resources = useMemo(
    () => (eligibleOnly && eligibility ? allResources.filter((r) => isEligible(r, eligibility)) : allResources),
    [allResources, eligibleOnly, eligibility],
  );
  // The hero search form is server-rendered (a plain GET form) with the
  // total in its placeholder. While the eligibility toggle narrows the pool,
  // point its placeholder at the eligible count too, and put the server's
  // text back when the toggle goes off (issue #118).
  useEffect(() => {
    if (!eligibleFilterOn) return;
    const hero = document.querySelector<HTMLInputElement>("input[data-directory-search]");
    if (!hero) return;
    const serverPlaceholder = hero.placeholder;
    hero.placeholder = searchPlaceholder(resources.length, true);
    return () => {
      hero.placeholder = serverPlaceholder;
    };
  }, [eligibleFilterOn, resources.length]);

  // Deliberately NOT reading localStorage here. This component is
  // server-rendered for the initial HTML, and `localStorage` doesn't exist
  // on the server — computing these initial values from it would make the
  // client's first render (before hydration) disagree with the server-
  // rendered markup, a real hydration-mismatch bug (verified: it cascades
  // into React discarding and regenerating this whole subtree). Every
  // field below matches exactly what the server rendered — URL params or
  // `initialFilters` (a plain prop, identical on server and client), never
  // browser-only state. The stored-filter restore happens in a `useEffect`
  // below instead, strictly after hydration completes.
  const [search, setSearch] = useState(searchParams.get("q") ?? initialFilters?.search ?? "");
  const [category, setCategory] = useState<string[]>(
    searchParams.get("category")
      ? parseListParam(searchParams.get("category"))
      : (initialFilters?.category ?? []),
  );
  const [region, setRegion] = useState<RegionFilter>(() => {
    const param = searchParams.get("region");
    if (param === "IN" || param === "Global") return param;
    if (initialFilters?.region === "IN" || initialFilters?.region === "Global") return initialFilters.region;
    return "all";
  });
  const [kind, setKind] = useState<string[]>(
    searchParams.get("kind")
      ? parseKindParam(searchParams.get("kind"))
      : (initialFilters?.kind ?? []),
  );
  const [costType, setCostType] = useState<string[]>(
    searchParams.get("cost") ? parseListParam(searchParams.get("cost")) : (initialFilters?.costType ?? []),
  );
  const [tags, setTags] = useState<string[]>(
    searchParams.get("tags") ? parseListParam(searchParams.get("tags")) : (initialFilters?.tags ?? []),
  );
  const [verificationNeeded, setVerificationNeeded] = useState<string[]>(
    searchParams.get("verification")
      ? parseListParam(searchParams.get("verification"))
      : (initialFilters?.verificationNeeded ?? []),
  );
  const [creditCardRequired, setCreditCardRequired] = useState<string[]>(
    searchParams.get("card")
      ? parseListParam(searchParams.get("card"))
      : (initialFilters?.creditCardRequired ?? []),
  );
  const [duration, setDuration] = useState<string[]>(
    searchParams.get("duration")
      ? parseListParam(searchParams.get("duration"))
      : (initialFilters?.duration ?? []),
  );
const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
const [filterSheetOpen, setFilterSheetOpen] = useState(false);
// null = not chosen yet: "For you" when the student has a branch/year
// profile (issue #34), otherwise "Recommended".
const [sortChoice, setSortChoice] = useState<SortMode | null>(null);
const sort: SortMode = sortChoice ?? (hasSignals(profile) ? "for-you" : "recommended");
const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
const [shortcutsOpen, setShortcutsOpen] = useState(false);
const searchInputRef = useRef<HTMLInputElement>(null);

  const deferredSearch = useDeferredValue(search);

  function syncUrl(next: {
    search?: string;
    category?: string[];
    region?: RegionFilter;
    kind?: string[];
    costType?: string[];
    tags?: string[];
    verificationNeeded?: string[];
    creditCardRequired?: string[];
    duration?: string[];
  }) {
    const params = new URLSearchParams();
    const s = next.search ?? search;
    const c = next.category ?? category;
    const r = next.region ?? region;
    const k = next.kind ?? kind;
    const ct = next.costType ?? costType;
    const t = next.tags ?? tags;
    const v = next.verificationNeeded ?? verificationNeeded;
    const cc = next.creditCardRequired ?? creditCardRequired;
    const d = next.duration ?? duration;
    if (s) params.set("q", s);
    if (c.length) params.set("category", c.join(","));
    if (r !== "all") params.set("region", r);
    if (k.length) params.set("kind", k.join(","));
    if (ct.length) params.set("cost", ct.join(","));
    if (t.length) params.set("tags", t.join(","));
    if (v.length) params.set("verification", v.join(","));
    if (cc.length) params.set("card", cc.join(","));
    if (d.length) params.set("duration", d.join(","));
    const nextUrl = `/directory${params.size ? `?${params}` : ""}`;
    replaceDirectoryUrl(nextUrl, router);
  }

  useEffect(() => {
    const hero = document.querySelector<HTMLInputElement>("input[data-directory-search]");
    if (!hero) return;
    const form = hero.closest("form");
    const onInput = () => {
      setSearch(hero.value);
      syncUrl({ search: hero.value });
    };
    const onSubmit = (e: Event) => {
      e.preventDefault();
      setSearch(hero.value);
      syncUrl({ search: hero.value });
    };
    hero.addEventListener("input", onInput);
    form?.addEventListener("submit", onSubmit);
    return () => {
      hero.removeEventListener("input", onInput);
      form?.removeEventListener("submit", onSubmit);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- syncUrl reads latest state
  }, [category, region, kind, costType, tags, verificationNeeded, creditCardRequired, duration]);

  const hasSearchQuery = Boolean(deferredSearch.trim());
  const fuse = useMemo(
    () => (hasSearchQuery ? getOrCreateFuse(resources) : EMPTY_FUSE),
    [resources, hasSearchQuery],
  );

  const filters: DirectoryFilters = useMemo(
    () => ({
      search: deferredSearch,
      category,
      region,
      kind,
      costType,
      tags,
      verificationNeeded,
      creditCardRequired,
      duration,
    }),
    [deferredSearch, category, region, kind, costType, tags, verificationNeeded, creditCardRequired, duration],
  );

  // Restore remembered filters after mount, only on a bare /directory visit
  // (no preset, no URL params of its own — either always wins over a
  // remembered selection). Must run in an effect, strictly after hydration
  // completes: reading localStorage during the initial render (this
  // component's first pass, before mount) would make that render disagree
  // with the server-rendered markup — the same hydration-mismatch class of
  // bug as ThemeToggle, and for the same reason.
  useEffect(() => {
    if (initialFilters || searchParams.size > 0) return;
    const saved = readStoredFilters();
    if (!saved.search && !saved.category?.length && !saved.region && !saved.kind?.length && !saved.costType?.length &&
        !saved.tags?.length && !saved.verificationNeeded?.length && !saved.creditCardRequired?.length &&
        !saved.duration?.length) {
      return;
    }
    /* eslint-disable react-hooks/set-state-in-effect -- see comment above: must run strictly post-hydration */
    if (saved.search) setSearch(saved.search);
    if (saved.category?.length) setCategory(saved.category);
    if (saved.region && (saved.region === "IN" || saved.region === "Global")) setRegion(saved.region);
    if (saved.kind?.length) setKind(parseKindParam(saved.kind.join(",")));
    if (saved.costType?.length) setCostType(saved.costType);
    if (saved.tags?.length) setTags(saved.tags);
    if (saved.verificationNeeded?.length) setVerificationNeeded(saved.verificationNeeded);
    if (saved.creditCardRequired?.length) setCreditCardRequired(saved.creditCardRequired);
    if (saved.duration?.length) setDuration(saved.duration);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-time restore on mount
  }, []);

  // Persisting to localStorage is synchronizing with an external system
  // (not mirroring React state), which is exactly what useEffect is for —
  // unlike the restore above, this doesn't call any state setter.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
    } catch {
      // storage unavailable (private browsing, quota) — filters still work, just not remembered
    }
  }, [filters]);

  const filtered = useMemo(() => {
    const result = applyFilters(resources, filters, fuse);
    // Issue #76: broken links always sort below active ones and expired
    // sits at the very bottom, regardless of the chosen sort mode.
    const byStatus = (a: Resource, b: Resource) => statusRank(a.status) - statusRank(b.status);
    if (sort === "name") {
      return [...result].sort(
        (a, b) => byStatus(a, b) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    }
    if (sort === "recent") {
      return [...result].sort((a, b) => {
        const aTime = a.lastVerifiedAt ?? 0;
        const bTime = b.lastVerifiedAt ?? 0;
        return byStatus(a, b) || bTime - aTime;
      });
    }
    if (sort === "free-first") {
      return [...result].sort((a, b) => {
        const freeRank = (r: Resource) => (r.costType === "free" ? 0 : 1);
        return (
          byStatus(a, b) ||
          freeRank(a) - freeRank(b) ||
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
        );
      });
    }
    if (sort === "for-you" && hasSignals(profile)) {
      // Ranking boost only: every filtered resource stays in the list.
      return demoteBroken(sortForYou(result, profile));
    }
    // Default directory ordering (and search relevance): demote broken
    // links and expired offers below active ones (issue #76). Stable sort
    // keeps relevance order within each status group.
    return demoteBroken(result);
  }, [resources, filters, fuse, sort, profile]);

  const categoryCounts = useMemo(
    () => countByCategory(applyFilters(resources, filters, fuse, "category")),
    [resources, filters, fuse],
  );

  const regionCounts = useMemo(
    () => countByRegion(applyFilters(resources, filters, fuse, "region")),
    [resources, filters, fuse],
  );

  // Facet counts for the kind chip row: every OTHER active filter applies,
  // the kind selection itself is skipped (issue #81).
  const kindBase = useMemo(
    () => applyFilters(resources, filters, fuse, "kind"),
    [resources, filters, fuse],
  );
  const kindCounts = useMemo(() => countByKind(kindBase), [kindBase]);

  function selectKind(kinds: ResourceKind[]) {
    setKind(kinds);
    syncUrl({ kind: kinds });
  }

  function kindChipCount(chip: (typeof KIND_CHIPS)[number]): number {
    if (chip.key === "all") return kindBase.length;
    return chip.kinds.reduce((sum, k) => sum + (kindCounts[k] ?? 0), 0);
  }

  const activeKindChip =
    kind.length === 0
      ? "all"
      : (KIND_CHIPS.find((c) => c.key !== "all" && sameKindSet(c.kinds, kind))?.key ?? null);

  const topTagList = useMemo(() => topTags(resources, 8), [resources]);

  // Reset pagination when the active filters change. Adjusting state during
  // render (React's documented pattern for this) instead of in a useEffect —
  // an effect here would call setState synchronously on every filter change,
  // which react-hooks/set-state-in-effect flags as a cascading-render risk.
  const filterKey = JSON.stringify([
    category,
    region,
    kind,
    costType,
    tags,
    verificationNeeded,
    creditCardRequired,
    duration,
    deferredSearch,
  ]);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setVisibleCount(PAGE_SIZE);
  }

  const addTag = useCallback(
    (tag: string) => {
      setTags((prev) => {
        if (prev.includes(tag)) return prev;
        const next = [...prev, tag];
        syncUrl({ tags: next });
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- syncUrl uses latest state
    [search, category, region, kind, costType, verificationNeeded, creditCardRequired, duration],
  );

  function removeTag(tag: string) {
    const next = tags.filter((t) => t !== tag);
    setTags(next);
    syncUrl({ tags: next });
  }

  function toggleCategory(slug: string) {
    const next = category.includes(slug) ? category.filter((c) => c !== slug) : [...category, slug];
    setCategory(next);
    syncUrl({ category: next });
  }

  function addOrRemoveTag(tag: string) {
    if (tags.includes(tag)) {
      removeTag(tag);
    } else {
      addTag(tag);
    }
  }

  function toggleCostType(value: string) {
    const next = costType.includes(value)
      ? costType.filter((c) => c !== value)
      : [...costType, value];
    setCostType(next);
    syncUrl({ costType: next });
  }

  function toggleVerificationNeeded(value: string) {
    const next = verificationNeeded.includes(value)
      ? verificationNeeded.filter((v) => v !== value)
      : [...verificationNeeded, value];
    setVerificationNeeded(next);
    syncUrl({ verificationNeeded: next });
  }

  function toggleCreditCardRequired(value: string) {
    const next = creditCardRequired.includes(value)
      ? creditCardRequired.filter((v) => v !== value)
      : [...creditCardRequired, value];
    setCreditCardRequired(next);
    syncUrl({ creditCardRequired: next });
  }

  function toggleDuration(value: string) {
    const next = duration.includes(value) ? duration.filter((v) => v !== value) : [...duration, value];
    setDuration(next);
    syncUrl({ duration: next });
  }

  function clearAll() {
    setSearch("");
    setCategory([]);
    setRegion("all");
    setKind([]);
    setCostType([]);
    setTags([]);
    setVerificationNeeded([]);
    setCreditCardRequired([]);
    setDuration([]);
    const hero = document.querySelector<HTMLInputElement>("input[data-directory-search]");
    if (hero) hero.value = "";
    replaceDirectoryUrl("/directory", router);
  }

  const hasActiveFilters =
    search ||
    category.length > 0 ||
    region !== "all" ||
    kind.length > 0 ||
    costType.length > 0 ||
    tags.length > 0 ||
    verificationNeeded.length > 0 ||
    creditCardRequired.length > 0 ||
    duration.length > 0;

  const activeFilterCount =
    category.length +
    costType.length +
    tags.length +
    verificationNeeded.length +
    creditCardRequired.length +
    duration.length +
    (region !== "all" ? 1 : 0) +
    (kind.length > 0 ? 1 : 0) +
  (search ? 1 : 0);

function moveCardFocus(direction: 1 | -1) {
  const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-resource-card]"));
  if (cards.length === 0) return;
  const active = document.activeElement as HTMLElement | null;
  const index = active ? cards.indexOf(active) : -1;
  const next =
    index === -1
      ? direction === 1
        ? 0
        : cards.length - 1
      : (index + direction + cards.length) % cards.length;
  cards[next].focus();
}

useKeyboardShortcuts({
 "/": (e) => {
  e.preventDefault();
  const mobile = searchInputRef.current;
  if (mobile && mobile.offsetParent !== null) {
    mobile.focus();
  } else {
    // Desktop: the visible search lives in the server-rendered hero.
    document.getElementById("dir-search")?.focus();
  }
},
  f: (e) => {
    e.preventDefault();
    if (window.matchMedia("(max-width: 900px)").matches) {
      setFilterSheetOpen(true);
    } else {
      document.getElementById("directory-filter-panel")?.focus();
    }
  },
  c: (e) => {
    if (!hasActiveFilters) return;
    e.preventDefault();
    clearAll();
  },
  escape: (e) => {
  // Radix dialogs (filter sheet, card details, shortcuts help) handle Escape natively.
  if (document.querySelector('[role="dialog"]')) return;
  const active = document.activeElement as HTMLInputElement | null;
  const heroSearch = document.getElementById("dir-search");
  if (active && (active === searchInputRef.current || active === heroSearch)) {
    // Clear the focused search field, even while typing in it.
    e.preventDefault();
    if (active === searchInputRef.current) {
      setSearch("");
      syncUrl({ search: "" });
    } else {
      active.value = "";
    }
    return;
  }
  e.preventDefault();
  if (search) {
    setSearch("");
    syncUrl({ search: "" });
  }
},
  arrowright: (e) => {
    e.preventDefault();
    moveCardFocus(1);
  },
  arrowleft: (e) => {
    e.preventDefault();
    moveCardFocus(-1);
  },
  enter: (e) => {
    const active = document.activeElement as HTMLElement | null;
    if (active?.hasAttribute("data-resource-card")) {
      const link = active.querySelector<HTMLAnchorElement>("a[href]");
      if (link) {
        e.preventDefault();
        link.click();
      }
    }
  },
  "?": (e) => {
    e.preventDefault();
    setShortcutsOpen(true);
  },
});

// Every active facet filter becomes a removable chip, so the current
  // selection is always visible at a glance, not just implied by the count.
  const filterChips: { key: string; label: string; onRemove: () => void }[] = [
    ...category.map((slug) => ({
      key: `category-${slug}`,
      label: categories.find((c) => c.slug === slug)?.name ?? slug,
      onRemove: () => {
        const next = category.filter((s) => s !== slug);
        setCategory(next);
        syncUrl({ category: next });
      },
    })),
    ...(region !== "all"
      ? [
          {
            key: "region",
            label: `Region: ${region === "IN" ? "India (IN)" : "Global"}`,
            onRemove: () => {
              setRegion("all");
              syncUrl({ region: "all" });
            },
          },
        ]
      : []),
    ...(kind.length > 0
      ? [
          {
            key: "kind",
            label: `Type: ${kindSelectionLabel(kind)}`,
            onRemove: () => selectKind([]),
          },
        ]
      : []),
    ...costType.map((c) => ({
      key: `cost-${c}`,
      label: `Cost: ${c[0].toUpperCase()}${c.slice(1)}`,
      onRemove: () => {
        const next = costType.filter((x) => x !== c);
        setCostType(next);
        syncUrl({ costType: next });
      },
    })),
    ...tags.map((tag) => ({ key: `tag-${tag}`, label: tag, onRemove: () => removeTag(tag) })),
    ...verificationNeeded.map((v) => ({
      key: `verification-${v}`,
      label: `Verification: ${VERIFICATION_LABELS[v] ?? v}`,
      onRemove: () => toggleVerificationNeeded(v),
    })),
    ...creditCardRequired.map((v) => ({
      key: `card-${v}`,
      label: `Card required: ${v === "yes" ? "Yes" : "No"}`,
      onRemove: () => toggleCreditCardRequired(v),
    })),
    ...duration.map((v) => ({
      key: `duration-${v}`,
      label: `Duration: ${DURATION_LABELS[v] ?? v}`,
      onRemove: () => toggleDuration(v),
    })),
  ];

  return (
    <div className={styles.layout}>
      <div className={styles.mobileBar}>
       <input
  ref={searchInputRef}
  placeholder={searchPlaceholder(resources.length, eligibleFilterOn)}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            syncUrl({ search: e.target.value });
          }}
          className={styles.mobileSearch}
          aria-label="Search offers"
        />
        <button
          type="button"
          className={styles.filterBtn}
          onClick={() => setFilterSheetOpen(true)}
          aria-label="Open filter options"
        >
          <SlidersHorizontal className="size-3.5" aria-hidden />
          <span>Filters</span>
          {activeFilterCount > 0 && <span className={styles.filterBadge}>{activeFilterCount}</span>}
        </button>
      </div>

      <MobileFilterSheet
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        resultCount={filtered.length}
        onClearAll={clearAll}
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          syncUrl({ search: v });
        }}
        costType={costType}
        onToggleCostType={(v) => {
          toggleCostType(v);
          setFilterSheetOpen(false);
        }}
        region={region}
        onRegionChange={(next) => {
          setRegion(next);
          syncUrl({ region: next });
          setFilterSheetOpen(false);
        }}
        regionCounts={regionCounts}
        categories={categories}
        categoryCounts={categoryCounts}
        selectedCategories={category}
        onToggleCategory={(slug) => {
          toggleCategory(slug);
          setFilterSheetOpen(false);
        }}
        topTagList={topTagList}
        selectedTags={tags}
        onToggleTag={(tag) => {
          addOrRemoveTag(tag);
          setFilterSheetOpen(false);
        }}
        allTags={allTags}
        onTagsChange={(next) => {
          setTags(next);
          syncUrl({ tags: next });
          setFilterSheetOpen(false);
        }}
        verificationNeeded={verificationNeeded}
        onToggleVerificationNeeded={(v) => {
          toggleVerificationNeeded(v);
          setFilterSheetOpen(false);
        }}
        creditCardRequired={creditCardRequired}
        onToggleCreditCardRequired={(v) => {
          toggleCreditCardRequired(v);
          setFilterSheetOpen(false);
        }}
        duration={duration}
        onToggleDuration={(v) => {
          toggleDuration(v);
          setFilterSheetOpen(false);
        }}
      />

    <div style={{ display: "contents" }}>
      <aside className={styles.sidebar} id="directory-filter-panel" tabIndex={-1}>
        <div>
          <div className={styles.sideHead}>
            <h2 className={styles.sideTitle}>Filters</h2>
            <button type="button" onClick={clearAll} className={styles.resetBtn}>
              Reset
            </button>
          </div>
          <FilterPanel
            search={search}
            onSearchChange={(v) => {
              setSearch(v);
              syncUrl({ search: v });
            }}
            costType={costType}
            onToggleCostType={toggleCostType}
            region={region}
            onRegionChange={(next) => {
              setRegion(next);
              syncUrl({ region: next });
            }}
            regionCounts={regionCounts}
            categories={categories}
            categoryCounts={categoryCounts}
            selectedCategories={category}
            onToggleCategory={toggleCategory}
            topTagList={topTagList}
            selectedTags={tags}
            onToggleTag={addOrRemoveTag}
            allTags={allTags}
            onTagsChange={(next) => {
              setTags(next);
              syncUrl({ tags: next });
            }}
            verificationNeeded={verificationNeeded}
            onToggleVerificationNeeded={toggleVerificationNeeded}
            creditCardRequired={creditCardRequired}
            onToggleCreditCardRequired={toggleCreditCardRequired}
            duration={duration}
            onToggleDuration={toggleDuration}
          />
        </div>
      </aside>

      <div style={{ minWidth: 0 }}>
        <div className={styles.eligibilityBar}>
          <label className={styles.eligibilityToggle}>
            <input
              type="checkbox"
              role="switch"
              checked={eligibleFilterOn}
              onChange={(e) => {
                if (e.target.checked && !eligibility) setEligibilityOpen(true);
                else setEligibleOnly(e.target.checked);
              }}
            />
            Only what I’m eligible for
          </label>
          <button type="button" className={styles.eligibilityEdit} onClick={() => setEligibilityOpen(true)}>
            {eligibility ? "Edit my eligibility" : "Set my eligibility"}
          </button>
        </div>
        <EligibilitySheet
          open={eligibilityOpen}
          onOpenChange={setEligibilityOpen}
          profile={eligibility}
          onSave={(next) => {
            saveEligibility(next);
            setEligibleOnly(Boolean(next));
          }}
        />
        <div className={styles.kindBar} role="group" aria-label="Filter by opportunity type">
          {KIND_CHIPS.map((chip) => {
            const active = activeKindChip === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => selectKind(chip.kinds)}
                className={`${styles.kindChip} ${active ? styles.kindChipActive : ""}`}
              >
                {chip.label}
                <span className={styles.kindCount}>{kindChipCount(chip)}</span>
              </button>
            );
          })}
        </div>
        <div className={styles.resultsHead}>
          <FilterAnnouncer count={filtered.length} />
          <div className={styles.count}>
            {filtered.length} offers
          </div>
          <div className={styles.controls}>
            <label htmlFor="sort-select" style={{ color: "var(--d-muted)", fontSize: "0.88rem" }}>Sort:</label>
            <select
              id="sort-select"
              value={sort}
              onChange={(e) => setSortChoice(e.target.value as SortMode)}
              aria-label="Sort offers"
              className={styles.sort}
            >
              {hasSignals(profile) && <option value="for-you">For you</option>}
              <option value="recommended">Recommended</option>
              <option value="name">Name A-Z</option>
              <option value="recent">Recently verified</option>
              <option value="free-first">Free first</option>
            </select>
            <div className={styles.viewToggle}>
              <button
                type="button"
                className={`${styles.viewBtn} ${viewMode === "grid" ? styles.viewBtnActive : ""}`}
                aria-pressed={viewMode === "grid"}
                aria-label="Grid view"
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                className={`${styles.viewBtn} ${viewMode === "list" ? styles.viewBtnActive : ""}`}
                aria-pressed={viewMode === "list"}
                aria-label="List view"
                onClick={() => setViewMode("list")}
              >
                <List className="h-4 w-4" />
      </button>
  </div>
  <button
    type="button"
    className={styles.viewBtn}
    aria-label="Keyboard shortcuts"
    title="Keyboard shortcuts (?)"
    onClick={() => setShortcutsOpen(true)}
  >
    ?
  </button>
</div>
        </div>

        {filterChips.length > 0 && (
          <div className={styles.chips}>
            {filterChips.map((chip) => (
              <span key={chip.key} className={styles.chip}>
                {chip.label}
                <button
                  type="button"
                  aria-label={`Remove ${chip.label} filter`}
                  onClick={chip.onRemove}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={clearAll}
              className={styles.resetBtn}
            >
              Clear all
            </button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className={styles.empty}>
            <p>No matches found. Try clearing your filters.</p>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearAll} style={{ marginTop: 12 }}>
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div className={`${styles.grid} ${viewMode === "list" ? styles.gridList : ""}`}>
            {filtered.slice(0, visibleCount).map((resource) => (
              <ResourceCard key={resource.id} resource={resource} onTagClick={addTag} eligibility={eligibility} />
            ))}
          </div>
        )}
        {visibleCount < filtered.length && (
          <div className={styles.loadMoreWrap}>
            <button type="button" className={styles.loadMore} onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}>
              Load more offers
            </button>
          </div>
        )}
      </div>
      </div>
      <ShortcutsHelp open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  );
}
