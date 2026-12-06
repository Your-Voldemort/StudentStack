import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { fakeDb } from "@/test/fake-db";
import { verifyAdmin } from "@/lib/admin/auth";
import {
  getCandidateById,
  markCandidateReviewed,
  rejectPendingFromSource,
  type PendingCandidate,
} from "@/lib/ingestion/queries";
import { approveCandidate, rejectAllFromSource, rejectCandidate } from "./actions";

vi.mock("@/db", async () => {
  const { fakeDb } = await import("@/test/fake-db");
  return { db: fakeDb.db, schema: await import("@/db/schema") };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: vi.fn() }));
vi.mock("@/lib/ingestion/queries", () => ({
  getCandidateById: vi.fn(),
  markCandidateReviewed: vi.fn(),
  rejectPendingFromSource: vi.fn(),
}));

const baseCandidate: PendingCandidate = {
  id: 42,
  sourceName: "opportunity-desk",
  externalId: "ext-42",
  name: "Acme Cloud Fellowship 2026",
  tagline: "Free cloud credits for students",
  description: "Full fellowship details.",
  url: "https://acme.example.com/fellowship",
  categorySlug: "cloud-and-hosting",
  tags: ["Cloud", "Fellowship"],
  region: "Global",
  costType: "scholarship",
  kind: "fellowship",
  deadline: new Date("2026-12-15T00:00:00Z"),
  opensAt: null,
  amount: "$5,000",
  provider: "Acme",
  matchType: "new",
  matchedResourceId: null,
  status: "pending",
  rawPayload: "{}",
  createdAt: new Date("2026-11-01T00:00:00Z"),
  reviewedAt: null,
};

beforeEach(() => {
  fakeDb.reset();
  vi.clearAllMocks();
  vi.mocked(verifyAdmin).mockResolvedValue({ email: "admin@example.com" });
});

describe("approveCandidate", () => {
  it("inserts the resource, marks candidate approved, and revalidates pages", async () => {
    vi.mocked(getCandidateById).mockResolvedValue(baseCandidate);
    fakeDb.queue([]);

    const fd = new FormData();
    fd.set("categoryId", "3");
    fd.set("costType", "scholarship");

    await approveCandidate(42, fd);

    expect(verifyAdmin).toHaveBeenCalledTimes(1);
    expect(fakeDb.queries).toHaveLength(1);
    const valuesCall = fakeDb.call(0, "values");
    expect(valuesCall?.args[0]).toMatchObject({
      slug: "acme-cloud-fellowship-2026",
      name: "Acme Cloud Fellowship 2026",
      categoryId: 3,
      costType: "scholarship",
      kind: "fellowship",
      status: "active",
    });
    expect(markCandidateReviewed).toHaveBeenCalledWith(42, "approved");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/ingestion");
    expect(revalidatePath).toHaveBeenCalledWith("/directory");
  });

  it("ignores non-pending or missing candidates", async () => {
    vi.mocked(getCandidateById).mockResolvedValue(undefined);
    const fd = new FormData();
    fd.set("categoryId", "3");
    await approveCandidate(99, fd);
    expect(fakeDb.queries).toHaveLength(0);
    expect(markCandidateReviewed).not.toHaveBeenCalled();

    vi.mocked(getCandidateById).mockResolvedValue({ ...baseCandidate, status: "rejected" });
    await approveCandidate(42, fd);
    expect(fakeDb.queries).toHaveLength(0);
    expect(markCandidateReviewed).not.toHaveBeenCalled();
  });

  it("ignores invalid categoryId", async () => {
    vi.mocked(getCandidateById).mockResolvedValue(baseCandidate);
    const fd = new FormData();
    fd.set("categoryId", "0");
    await approveCandidate(42, fd);
    expect(fakeDb.queries).toHaveLength(0);
    expect(markCandidateReviewed).not.toHaveBeenCalled();
  });
});

describe("rejectCandidate & rejectAllFromSource", () => {
  it("rejects a single candidate and revalidates /admin/ingestion", async () => {
    await rejectCandidate(42);
    expect(verifyAdmin).toHaveBeenCalledTimes(1);
    expect(markCandidateReviewed).toHaveBeenCalledWith(42, "rejected");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/ingestion");
  });

  it("rejects all pending candidates from a source", async () => {
    await rejectAllFromSource("opportunity-desk");
    expect(verifyAdmin).toHaveBeenCalledTimes(1);
    expect(rejectPendingFromSource).toHaveBeenCalledWith("opportunity-desk");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/ingestion");
  });
});
