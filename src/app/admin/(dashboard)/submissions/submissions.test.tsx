import { render, screen, within } from "@testing-library/react";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyAdmin } from "@/lib/admin/auth";
import { getContributorHistory, getPendingSubmissions, type PendingSubmission } from "@/lib/resources";
import { fakeDb } from "@/test/fake-db";
import { rejectDomainSubmissions } from "./actions";
import DomainReviewPage from "./page";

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
vi.mock("@/lib/resources", () => ({ getPendingSubmissions: vi.fn(), getContributorHistory: vi.fn() }));

const page = "NEXT_REDIRECT:/admin/submissions?domain=example.com";

function form(ids: (number | string)[], confirm = true) {
  const fd = new FormData();
  for (const id of ids) fd.append("id", String(id));
  if (confirm) fd.set("confirm", "yes");
  return fd;
}

beforeEach(() => {
  fakeDb.reset();
  vi.clearAllMocks();
  vi.mocked(verifyAdmin).mockResolvedValue({ email: "admin@example.com" });
});

describe("rejectDomainSubmissions", () => {
  it("does nothing for someone who isn't an admin", async () => {
    vi.mocked(verifyAdmin).mockRejectedValue(new Error("NEXT_REDIRECT:/admin/login"));
    await expect(rejectDomainSubmissions("example.com", form([1]))).rejects.toThrow("/admin/login");
    expect(fakeDb.queries).toHaveLength(0);
  });

  it.each([
    ["no confirmation", form([1], false)],
    ["nothing selected", form([])],
    ["a bad id", form(["1 or 1=1"])],
    ["too many", form(Array.from({ length: 26 }, (_, i) => i + 1))],
  ])("changes nothing with %s", async (_name, data) => {
    await expect(rejectDomainSubmissions("example.com", data)).rejects.toThrow(`${page}&error=confirm`);
    expect(fakeDb.queries).toHaveLength(0);
  });

  it("deletes only rows still on that exact domain, and reports how many", async () => {
    fakeDb.queue(
      [
        { id: 1, url: "https://www.example.com/a" },
        { id: 2, url: "https://promo.example.com/a" },
        { id: 3, url: "https://notexample.com/" },
      ],
      [{ id: 1 }],
    );
    await expect(rejectDomainSubmissions("example.com", form([1, 2, 3, 4]))).rejects.toThrow(`${page}&rejected=1`);

    for (const [i, ids] of [[0, [1, 2, 3, 4]], [1, [1]]] as const) {
      const { sql, params } = new PgDialect().sqlToQuery(fakeDb.call(i, "where")!.args[0] as SQL);
      expect(params).toEqual([...ids, false]);
      expect(sql).toContain('"approved" = ');
      expect(sql).toContain('"submitted_by" is not null');
    }
    expect(fakeDb.methods(1)[0]).toBe("delete");
  });

  it("is safe to repeat once the rows are gone", async () => {
    fakeDb.queue([]);
    await expect(rejectDomainSubmissions("example.com", form([1]))).rejects.toThrow(`${page}&rejected=0`);
    expect(fakeDb.queries).toHaveLength(1);
  });
});

describe("DomainReviewPage", () => {
  const submission = (id: number, url: string, submittedBy: string | null = "u1"): PendingSubmission => ({
    id, url, submittedBy, name: `Offer ${id}`, tagline: null, description: "Details", costType: "free",
    region: "Global", categoryName: "Tools", createdAt: new Date("2026-12-01"),
  });
  const open = async (query: Record<string, string>) =>
    render(await DomainReviewPage({ searchParams: Promise.resolve(query) }));

  beforeEach(() => {
    vi.mocked(getContributorHistory).mockResolvedValue(new Map([["u1", { approved: 4, pending: 2 }]]));
  });

  it("previews one domain with contributor context and a required confirmation", async () => {
    vi.mocked(getPendingSubmissions).mockResolvedValue([
      submission(1, "https://example.com/a"),
      submission(2, "https://promo.example.com/a"),
      submission(3, "https://example.com/report", null),
    ]);
    const { container } = await open({ domain: "example.com" });
    const list = within(container.querySelector("form")!);
    expect(list.getByRole("heading").textContent).toBe("example.com: 1 waiting");
    expect(list.getByRole("checkbox", { name: /Offer 1.*4 approved and 2 waiting/ })).toHaveProperty("checked", true);
    expect(list.queryByText("Offer 2")).toBeNull();
    expect(list.queryByText("Offer 3")).toBeNull();
    const confirm = list.getByRole("checkbox", { name: /Permanently reject/ }) as HTMLInputElement;
    expect([confirm.required, confirm.checked]).toEqual([true, false]);
  });

  it("offers at most one batch at a time", async () => {
    vi.mocked(getPendingSubmissions).mockResolvedValue(
      Array.from({ length: 30 }, (_, i) => submission(i + 1, "https://example.com/a")),
    );
    const { container } = await open({ domain: "example.com" });
    expect(container.querySelectorAll('input[name="id"]')).toHaveLength(25);
    expect(screen.getByText(/Showing the newest 25/)).not.toBeNull();
  });

  it("reports results, errors, and an empty queue", async () => {
    vi.mocked(getPendingSubmissions).mockResolvedValue([]);
    await open({ domain: "example.com", rejected: "1" });
    expect(screen.getByRole("status").textContent).toBe("Rejected 1 submission.");
    expect(screen.getByText("No submissions from example.com are waiting.")).not.toBeNull();
    await open({ error: "confirm" });
    expect(screen.getByRole("alert").textContent).toMatch(/Nothing was rejected/);
  });
});
