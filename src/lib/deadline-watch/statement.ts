import { decodeEntities } from "@/lib/ingestion/rss";
import { isCalendarDate } from "@/lib/time-zones";

// Reads one labelled deadline sentence from a page (issue #143). It never
// guesses: anything but a single, complete date is inconclusive.

export type StatementProblem =
  | "blocked" // a bot check or "access denied" page
  | "login_wall"
  | "no_statement" // the label isn't on the page
  | "several_statements" // the label introduces different texts
  | "no_date" // no full date after the label, or one without a year
  | "several_dates"
  | "unclear_date"; // 03/04/2027 could be March or April

export type Statement =
  | { ok: true; text: string; date: string; statesTime: boolean }
  | { ok: false; reason: StatementProblem; text?: string };

const MAX_STATEMENT = 300;

function pageLines(html: string): string[] {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(head|script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/?(?:p|div|li|ul|ol|h[1-6]|br|hr|tr|td|th|table|section|article|header|footer|main|nav|dt|dd|dl)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Ignores differences a reader wouldn't notice: case, spacing, quote style, final punctuation. */
export function statementKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[\s.;,]+$/, "")
    .trim();
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";
const FULL_DATE = new RegExp(
  `\\b(?:(\\d{4})-(\\d{2})-(\\d{2})|${DAY}\\s+(?:of\\s+)?${MONTH},?\\s+(\\d{4})|${MONTH}\\s+${DAY},?\\s+(\\d{4}))\\b`,
  "gi",
);
const PARTIAL_DATE = new RegExp(`\\b(?:${MONTH}\\s+${DAY}|${DAY}\\s+(?:of\\s+)?${MONTH}|${MONTH}\\s+\\d{4})\\b`, "i");
// "1-23 July 2026": the first day of a range sits in front of the full date.
const RANGE_START = /\b\d{1,2}(?:st|nd|rd|th)?\s*(?:[-–—&]|to|and|or)\s*§/i;
const NUMERIC_DATE = /\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/;
const CLOCK_TIME = /\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}\s*[ap]\.?m\b|\bnoon\b|\bmidnight\b/i;

function readDate(text: string): { date: string } | { problem: StatementProblem } {
  if (NUMERIC_DATE.test(text)) return { problem: "unclear_date" };
  const found = new Set<string>();
  const rest = text.replace(FULL_DATE, (_all, y1, m1, d1, d2, m2, y2, m3, d3, y3) => {
    const month = m1 ? Number(m1) : MONTHS.indexOf((m2 ?? m3).slice(0, 3).toLowerCase()) + 1;
    const [year, day] = [y1 ?? y2 ?? y3, d1 ?? d2 ?? d3];
    found.add(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    return "§";
  });
  if (found.size > 1 || (found.size === 1 && (PARTIAL_DATE.test(rest) || RANGE_START.test(rest)))) {
    return { problem: "several_dates" };
  }
  const [date] = found;
  return date && isCalendarDate(date) ? { date } : { problem: "no_date" };
}

const BOT_CHECK =
  /just a moment|verify(?:ing)? (?:that )?you are (?:a )?human|are you a robot|captcha|enable javascript and cookies|access denied|request blocked|unusual traffic/i;

export function readStatement(html: string, label: string): Statement {
  const lines = pageLines(html);
  const wanted = statementKey(label);
  const texts = new Map<string, string>();
  lines.forEach((line, i) => {
    const at = line.toLowerCase().indexOf(label.toLowerCase());
    const start = at >= 0 ? at : statementKey(line) === wanted ? 0 : -1;
    if (start < 0) return;
    let text = line.slice(start);
    // Some pages put the label and the date in separate blocks.
    if (statementKey(text) === wanted && lines[i + 1]) text = `${text} ${lines[i + 1]}`;
    // Stop at the end of the sentence, but not after "1:00 p.m. Pacific".
    text = text.split(/(?<![ap]\.m\.)(?<=[.!?])\s+(?=[A-Z])/)[0].slice(0, MAX_STATEMENT);
    texts.set(statementKey(text), text);
  });

  if (texts.size === 0) {
    if (BOT_CHECK.test(html)) return { ok: false, reason: "blocked" };
    if (/<input[^>]+type=["']?password/i.test(html)) return { ok: false, reason: "login_wall" };
    return { ok: false, reason: "no_statement" };
  }
  const [text] = texts.values();
  if (texts.size > 1) return { ok: false, reason: "several_statements", text: [...texts.values()].join(" | ").slice(0, MAX_STATEMENT) };
  const result = readDate(text);
  if ("problem" in result) return { ok: false, reason: result.problem, text };
  return { ok: true, text, date: result.date, statesTime: CLOCK_TIME.test(text) };
}
