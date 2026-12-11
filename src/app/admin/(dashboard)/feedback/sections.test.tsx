import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PgDialect } from "drizzle-orm/pg-core";
import { fakeDb } from "@/test/fake-db";
import FeedbackInbox from "./page";

vi.mock("@/db", async () => ({
  db: (await import("@/test/fake-db")).fakeDb.db,
  schema: await import("@/db/schema"),
}));
vi.mock("@/lib/admin/auth", () => ({ verifyAdmin: vi.fn().mockResolvedValue({ email: "admin@example.com" }) }));
vi.mock("./actions", () => ({ updateFeedbackStatus: vi.fn() }));

beforeEach(() => fakeDb.reset());

describe("feedback sections", () => {
  it("shows collapsed cards and actions in the inbox", async () => {
    fakeDb.queue([{ id: 1, subject: "Issue", category: "Bug", createdAt: new Date("2026-01-01"), name: "Person", email: "p@example.com", phone: null, message: "Details" }]);
    const html = renderToStaticMarkup(await FeedbackInbox({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("<details");
    expect(html).not.toContain("<details open");
    expect(html).toContain("Mark resolved");
    expect(html).toContain("Save for later");
    expect(html).toContain("Delete");
    expect(new PgDialect().sqlToQuery(fakeDb.call(0, "where")!.args[0] as never).params).toEqual(["inbox"]);
  });

  it("scopes pagination to the selected section and offers restoration", async () => {
    fakeDb.queue(Array.from({ length: 21 }, (_, id) => ({ id, subject: "Issue", category: "Bug", createdAt: new Date("2026-01-01"), name: "Person", email: "p@example.com", phone: null, message: "Details" })));
    const html = renderToStaticMarkup(await FeedbackInbox({ searchParams: Promise.resolve({ section: "deleted", page: "2" }) }));
    expect(html).toContain("Restore to inbox");
    expect(html).toContain("section=deleted&amp;page=1");
    expect(html).toContain("section=deleted&amp;page=3");
    expect(new PgDialect().sqlToQuery(fakeDb.call(0, "where")!.args[0] as never).params).toEqual(["deleted"]);
  });
});
