import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("drizzle/0011_organic_red_hulk.sql", "utf8");

describe("feedback migration privacy", () => {
  it("enables RLS without granting a public policy", () => {
    expect(migration).toMatch(/ALTER TABLE "feedback" ENABLE ROW LEVEL SECURITY/i);
    expect(migration).not.toMatch(/CREATE\s+POLICY/i);
  });

  it.each(["anon", "authenticated"])("revokes table and sequence privileges from %s", (role) => {
    expect(migration).toMatch(new RegExp(`REVOKE ALL PRIVILEGES ON TABLE public\\.feedback FROM [^;]*\\b${role}\\b`, "i"));
    expect(migration).toMatch(new RegExp(`REVOKE ALL PRIVILEGES ON SEQUENCE public\\.feedback_id_seq FROM [^;]*\\b${role}\\b`, "i"));
  });
});
