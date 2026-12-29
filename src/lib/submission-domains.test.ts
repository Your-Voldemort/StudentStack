import { describe, expect, it } from "vitest";
import type { PendingSubmission } from "@/lib/resources";
import { groupByDomain, MAX_DOMAIN_BATCH, parseBatchIds } from "./submission-domains";
import { submissionHost } from "./submissions";

const pending = (id: number, url: string | null, submittedBy: string | null = "user-1"): PendingSubmission => ({
  id,
  url,
  submittedBy,
  name: `Offer ${id}`,
  tagline: null,
  description: "Details",
  costType: "free",
  region: "Global",
  categoryName: "Tools",
  createdAt: new Date("2026-12-01"),
});

describe("submissionHost", () => {
  it.each([
    ["https://Example.COM/a?b=c", "example.com"],
    ["http://www.example.com:8080/", "example.com"],
    ["https://example.com./x", "example.com"],
    ["https://promo.example.com/", "promo.example.com"],
    ["https://example.com@evil.test/", "evil.test"],
    ["https://notexample.com/?u=example.com", "notexample.com"],
    ["https://bücher.example/", "xn--bcher-kva.example"],
    ["not a url", null],
    [null, null],
  ])("%s -> %s", (url, host) => {
    expect(submissionHost(url)).toBe(host);
  });
});

describe("groupByDomain", () => {
  it("groups exact domains, keeps subdomains apart, and leaves reports out", () => {
    const groups = groupByDomain([
      pending(1, "https://example.com/a"),
      pending(2, "https://promo.example.com/a"),
      pending(3, "https://www.example.com/b"),
      pending(4, "https://example.com/reported", null),
      pending(5, null),
    ]);
    expect(groups.map((g) => [g.domain, g.submissions.map((s) => s.id)])).toEqual([
      ["example.com", [1, 3]],
      ["promo.example.com", [2]],
    ]);
  });
});

describe("parseBatchIds", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));

  it("accepts 1 to the maximum, without duplicates", () => {
    expect(parseBatchIds(["4", "4", "7"])).toEqual([4, 7]);
    expect(parseBatchIds(ids(MAX_DOMAIN_BATCH))).toHaveLength(MAX_DOMAIN_BATCH);
  });

  it.each([[[]], [["x"]], [["1", "-2"]], [["1.5"]], [[""]], [ids(MAX_DOMAIN_BATCH + 1)]])("rejects %j", (values) => {
    expect(parseBatchIds(values)).toBeNull();
  });
});
