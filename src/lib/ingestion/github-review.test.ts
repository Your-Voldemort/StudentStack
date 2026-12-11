import { describe, expect, it } from "vitest";
import { diffEntries } from "./github-review";
import { parseAwesomeGrants, parseHackHq } from "./sources/github-opportunities";

describe("GitHub opportunity changes", () => {
  const entry = { externalId: "1", name: "Internship", description: "Student program", deadline: new Date("2027-03-01Z") };

  it("ignores JSONB field order and round-tripped dates; identifies actual changes by stable ID", () => {
    const stored = JSON.parse(JSON.stringify({ deadline: entry.deadline, description: entry.description, name: entry.name, externalId: "1" }));
    expect(diffEntries({ "1": stored }, { "1": entry })).toEqual([]);
    const updated = { ...entry, deadline: new Date("2027-04-01Z") };
    expect(diffEntries({ "1": stored }, { "1": updated })).toEqual([{ kind: "changed", id: "1", entry: updated }]);
    expect(diffEntries(null, { "1": entry })).toEqual([{ kind: "added", id: "1", entry }]);
    expect(diffEntries({ "1": stored }, {})).toEqual([{ kind: "removed", id: "1", entry: stored }]);
  });

  it("keeps only student-eligible grants and never guesses a recurring deadline", () => {
    const grant = { name: "Grant", url: "https://school.edu/grant", deadline: "October (annually)" };
    const parsed = parseAwesomeGrants(JSON.stringify({ grants: [
      { ...grant, audience: ["Faculty"] }, { ...grant, audience: ["Students / PhD"], type: ["Fellowships"] },
    ] }));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ kind: "fellowship", deadline: null });
    expect(parsed[0].description).toContain("October (annually)");
  });

  it("reads open HackHQ application links and explicit deadlines, ignoring closed rows", () => {
    const parsed = parseHackHq([
      "| Status | Hackathon | Application | Deadline |", "| --- | --- | --- | --- |",
      '| 🔥 **[CLOSING SOON]** | Weekend code | <a href="https://school.edu/apply"><img></a> | Jan 15, 2027 |',
      "| Closed | Past event | [Apply](https://past.test) | — |",
    ].join("\n"));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].deadline?.toISOString()).toBe("2027-01-15T23:59:59.000Z");
    expect(parsed[0].url).toBe("https://school.edu/apply");
  });
});
