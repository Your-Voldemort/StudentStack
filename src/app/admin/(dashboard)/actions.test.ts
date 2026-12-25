import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyAdmin } from "@/lib/admin/auth";
import { fakeDb } from "@/test/fake-db";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { approveSubmission, createResource, rejectSubmission, updateResource } from "./actions";

vi.mock("@/db", async () => {
  const { fakeDb } = await import("@/test/fake-db");
  return { db: fakeDb.db, schema: await import("@/db/schema") };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: vi.fn() }));
vi.mock("@/lib/ingestion/queries", () => ({ markCandidateReviewed: vi.fn() }));

const idle = { errors: [] };
const facts = {
  verificationOutcome: "required",
  verificationRequirements: "academic_email",
  verificationSourceUrl: "https://example.com/students",
  verificationCheckedOn: "2026-12-25",
};
const stored = {
  outcome: "required",
  requirements: ["academic_email"],
  sourceUrl: "https://example.com/students",
  checkedOn: "2026-12-25",
};

const checkout = {
  checkoutAccountRule: "countries",
  checkoutCountries: "de",
  checkoutAccountSourceUrl: "https://example.com/account",
  checkoutAccountCheckedOn: "2026-12-25",
  checkoutCurrencyRule: "",
};
const storedCheckout = {
  account: { rule: "countries", countries: ["DE"], sourceUrl: "https://example.com/account", checkedOn: "2026-12-25" },
};

function form(over: Record<string, string> = {}) {
  const fd = new FormData();
  const fields = { name: "Offer", description: "Details", url: "https://example.com", categoryId: "1", costType: "free", verificationNeeded: "none", status: "active", ...over };
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("approving and rejecting submissions", () => {
  const where = () => new PgDialect().sqlToQuery(fakeDb.call(0, "where")!.args[0] as SQL).sql;

  it("never publishes an old report, and never touches a hidden listing", async () => {
    await approveSubmission(5);
    expect(where()).toContain("not ('report' = any(");
    expect(where()).toContain('"hidden_reason" is null');
    fakeDb.reset();
    await rejectSubmission(5);
    expect(fakeDb.methods(0)[0]).toBe("delete");
    expect(where()).toContain('"hidden_reason" is null');
  });
});

// Create and update must both apply the same rules.
const cases = [
  ["createResource", "values", (fd: FormData) => createResource(idle, fd)],
  ["updateResource", "set", (fd: FormData) => updateResource(7, idle, fd)],
] as const;

beforeEach(() => {
  fakeDb.reset();
  vi.clearAllMocks();
  vi.mocked(verifyAdmin).mockResolvedValue({ email: "admin@example.com" });
});

describe.each(cases)("%s verification facts", (_name, method, save) => {
  const written = () => fakeDb.call(0, method)!.args[0] as Record<string, unknown>;

  it("writes nothing for someone who isn't an admin", async () => {
    vi.mocked(verifyAdmin).mockRejectedValue(new Error("NEXT_REDIRECT:/admin/login"));
    await expect(save(form(facts))).rejects.toThrow("/admin/login");
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("returns the problem and writes nothing for invalid facts", async () => {
    const result = await save(form({ ...facts, verificationSourceUrl: "http://example.com" }));
    expect(result.errors).toEqual([expect.stringContaining("official page")]);
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("saves valid facts and leaves the older field as entered", async () => {
    await expect(save(form(facts))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written()).toMatchObject({ verificationDetails: stored, verificationNeeded: "none" });
  });

  it("saves and clears checkout requirements without touching availability", async () => {
    await expect(save(form({ ...checkout, region: "IN" }))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written()).toMatchObject({ checkoutConstraints: storedCheckout, region: "IN", eligibility: null });
    expect(written()).not.toHaveProperty("regions");
    expect(written()).not.toHaveProperty("regionLocked");
    fakeDb.reset();
    await expect(save(form({ ...checkout, checkoutAccountRule: "" }))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written().checkoutConstraints).toBeNull();
    fakeDb.reset();
    await expect(save(form())).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written().checkoutConstraints).toBeUndefined();
  });

  it("saves and clears the application fee, and rejects a bad one", async () => {
    const fee = { feeOutcome: "required", feeAmount: "500", feeCurrency: "INR", feeSourceUrl: "https://example.com/fee", feeCheckedOn: "2026-12-25" };
    await expect(save(form(fee))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written().applicationFee).toEqual({ outcome: "required", amount: 500, currency: "INR", sourceUrl: "https://example.com/fee", checkedOn: "2026-12-25" });
    fakeDb.reset();
    await expect(save(form({ ...fee, feeOutcome: "" }))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written().applicationFee).toBeNull();
    fakeDb.reset();
    expect((await save(form({ ...fee, feeCurrency: "" }))).errors).toHaveLength(1);
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("saves a confirmed deadline as its exact instant, and rejects half of one", async () => {
    const deadline = {
      deadline: "2026-12-01", deadlinePrecision: "time", deadlineTime: "23:59", deadlineTimeZone: "America/New_York",
      deadlineSourceUrl: "https://example.com/dates", deadlineCheckedOn: "2026-12-25",
    };
    await expect(save(form(deadline))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written().deadline).toEqual(new Date("2026-12-02T04:59:00Z"));
    expect(written().deadlineDetails).toMatchObject({ precision: "time", date: "2026-12-01", time: "23:59" });
    fakeDb.reset();
    expect((await save(form({ ...deadline, deadlineTimeZone: "" }))).errors).toHaveLength(1);
    expect(fakeDb.queries).toHaveLength(0);
    await expect(save(form({ deadline: "2026-12-01" }))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written()).toMatchObject({ deadline: new Date("2026-12-01T00:00:00Z"), deadlineDetails: null });
  });

  it("reports verification and checkout problems together and writes nothing", async () => {
    const result = await save(form({ ...facts, ...checkout, verificationSourceUrl: "", checkoutCountries: "UK" }));
    expect(result.errors).toHaveLength(2);
    expect(result.errors[1]).toContain("“UK” is not a code we know");
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("clears the facts, or leaves them alone when the form didn't include them", async () => {
    await expect(save(form({ ...facts, verificationOutcome: "" }))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written().verificationDetails).toBeNull();
    fakeDb.reset();
    await expect(save(form())).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(written().verificationDetails).toBeUndefined();
  });
});
