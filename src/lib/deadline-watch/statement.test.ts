import { describe, expect, it } from "vitest";
import { readStatement, statementKey } from "./statement";
import { WATCHED_DEADLINES } from "./watchlist";

const LABEL = "Closing date:";
const page = (body: string) => `<!doctype html><html><head><title>${LABEL} 1 May 2020</title></head><body><nav>Apply</nav>${body}</body></html>`;
const read = (body: string, label = LABEL) => readStatement(page(body), label);

describe("readStatement", () => {
  // Shapes copied from the three watched pages.
  it.each([
    [
      WATCHED_DEADLINES[0].label,
      `<p>The <strong>Knight-Hennessy Scholars</strong> application deadline is <strong>October 6, 2026, 1:00pm Pacific Time</strong>. The KHS application deadline is the same for all applicants.</p><p>by December 1, 2026</p>`,
      { text: "The Knight-Hennessy Scholars application deadline is October 6, 2026, 1:00pm Pacific Time.", date: "2026-10-06", statesTime: true },
    ],
    [
      WATCHED_DEADLINES[1].label,
      `<h3><b>Closing&nbsp;date:</b> 23:59, Indian Standard Time, 23 July 2026</h3>`,
      { text: "Closing date: 23:59, Indian Standard Time, 23 July 2026", date: "2026-07-23", statesTime: true },
    ],
    [
      WATCHED_DEADLINES[2].label,
      `<ul><li>Priority Deadline: 29th November, 2026</li><li>Round 1 Deadline: 10th January, 2027</li><li>Round 2 Deadline: 21st March, 2027</li></ul>`,
      { text: "Round 2 Deadline: 21st March, 2027", date: "2027-03-21", statesTime: false },
    ],
  ])("reads “%s”", (label, body, expected) => expect(read(body, label)).toEqual({ ok: true, ...expected }));

  it("handles other date styles, a label in its own block, and “p.m.”", () => {
    expect(read("<p>Closing date: 2027-01-05</p>")).toMatchObject({ ok: true, date: "2027-01-05" });
    expect(read("<dt>Closing date:</dt><dd>5 Jan 2027</dd>")).toMatchObject({ ok: true, text: "Closing date: 5 Jan 2027" });
    expect(read("<p>Closing date: Jan 5, 2027 at 5:00 p.m. Pacific time. Results in May 2027.</p>")).toMatchObject({
      ok: true,
      text: "Closing date: Jan 5, 2027 at 5:00 p.m. Pacific time.",
      statesTime: true,
    });
    expect(read(`<p>Closing date: 5 Jan 2027</p><footer>Closing date: 5  JAN 2027.</footer>`)).toMatchObject({ ok: true });
  });

  it.each<[string, string, string]>([
    ["several dates", "<p>Closing date: 5 January 2027 or 9 March 2027</p>", "several_dates"],
    ["a full date and a partial one", "<p>Closing date: 5 January 2027 (UK: 9 March)</p>", "several_dates"],
    ["a range", "<p>Closing date: 1–23 July 2027</p>", "several_dates"],
    ["the label twice with different dates", "<p>Closing date: 5 January 2027</p><p>Closing date: 9 March 2027</p>", "several_statements"],
    ["no year", "<p>Closing date: 5 January</p>", "no_date"],
    ["no date yet", "<p>Closing date: to be announced</p>", "no_date"],
    ["an impossible date", "<p>Closing date: 31 February 2027</p>", "no_date"],
    ["day and month in numbers", "<p>Closing date: 03/04/2027</p>", "unclear_date"],
    ["no label, though the page has dates", "<p>Interviews: 5 January 2027</p>", "no_statement"],
    ["a label only inside a script", `<script>var x = "Closing date: 5 January 2027"</script>`, "no_statement"],
    ["a sign-in page", `<form><input name="p" type="password"></form>`, "login_wall"],
  ])("is inconclusive for %s", (_name, body, reason) => expect(read(body)).toMatchObject({ ok: false, reason }));

  it("recognises a bot challenge served as a normal page", () => {
    const challenge = `<html><head><title>Just a moment...</title></head><body><h1>Verify you are human</h1><p>Ray ID 5 January 2027</p></body></html>`;
    expect(readStatement(challenge, LABEL)).toEqual({ ok: false, reason: "blocked" });
  });

  it("keeps the evidence short and treats markup in it as text", () => {
    const result = read(`<p>Closing date: 5 January 2027 &lt;script&gt;alert(1)&lt;/script&gt; ${"x".repeat(900)}</p>`);
    expect(result.ok && result.text.length).toBe(300);
    expect(result.ok && result.text).toContain("<script>alert(1)</script>");
  });

  it("ignores changes a reader wouldn't notice", () => {
    expect(statementKey("Closing  date: “5 Jan 2027”.")).toBe(statementKey('closing date: "5 Jan 2027"'));
    expect(statementKey("Closing date: 5 Jan 2027")).not.toBe(statementKey("Closing date: 6 Jan 2027"));
  });
});

it("has a safe watchlist", () => {
  expect(new Set(WATCHED_DEADLINES.map((w) => w.slug)).size).toBe(WATCHED_DEADLINES.length);
  for (const w of WATCHED_DEADLINES) {
    expect(new URL(w.url).protocol).toBe("https:");
    expect(w.label.trim().length).toBeGreaterThan(8);
  }
});
