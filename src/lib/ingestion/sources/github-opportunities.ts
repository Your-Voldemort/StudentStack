import { normalizeUrl } from "@/lib/submissions";
import { cleanText, firstLink, parseMarkdownTables } from "../markdown";
import { extractDeadline } from "../rss";
import type { CandidateFields } from "../types";

// Validate without rewriting the URL: existing GitHub candidate IDs include
// its original spelling, and an application link may need its fragment.
export function isListingUrl(value: unknown): value is string {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value) || /[\s\\<>]/.test(value) || !normalizeUrl(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password && !url.hostname.endsWith(".");
}

function explicitDeadline(value: string): Date | null {
  // In these files a "deadline" cell can also be an entire paragraph about
  // a cohort or multiple different calls. Only a single date is actionable.
  const date = value.replace(/\s*\(\d{4} (?:cycle|intake)\)$/i, "").trim();
  if (!/^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|[A-Za-z]+\.? \d{1,2}(?:st|nd|rd|th)?,? \d{4}|\d{1,2}(?:st|nd|rd|th)? [A-Za-z]+\.?,? \d{4})$/i.test(date)) return null;
  return extractDeadline(date);
}

export function parseHackHq(body: string): CandidateFields[] {
  const rows = parseMarkdownTables(body).flat().filter((r) => "Hackathon" in r && "Application" in r && "Status" in r);
  if (!rows.length) throw new Error("HackHQ hackathon table missing or empty");
  const result: CandidateFields[] = [];
  for (const row of rows) {
    const status = cleanText(row.Status).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").toLowerCase();
    if (!["open", "closing soon", "opens soon", "upcoming"].includes(status)) continue;
    const url = (row.Application.match(/<a\s+[^>]*?\bhref\s*=\s*["']([^"']+)["']/i)?.[1]
      ?? firstLink(row.Application)?.url)?.replace(/&amp;/g, "&");
    const name = cleanText(row.Hackathon);
    if (!name || !isListingUrl(url)) continue;
    const prize = cleanText(row.Prize ?? "");
    const location = cleanText(row.Location ?? "");
    const format = cleanText(row.Format ?? "");
    result.push({
      externalId: `hackhq:${url}`, url, name,
      description: [`Hackathon listed as ${status} by HackHQ.`, format && `Format: ${format}.`, location && `Location: ${location}.`].filter(Boolean).join(" "),
      kind: "program", categorySlug: "development-tools", tags: ["Hackathon"],
      amount: /^(?:|tba|tbd|n\/a|[-—])$/i.test(prize) ? null : prize,
      provider: cleanText(row.Host ?? "") || null,
      deadline: explicitDeadline(cleanText(row.Deadline ?? "")),
    });
  }
  return result;
}

const strings = (value: unknown): string[] => Array.isArray(value)
  ? value.filter((item): item is string => typeof item === "string")
  : [];

export function parseAwesomeGrants(body: string): CandidateFields[] {
  const data = JSON.parse(body);
  if (!Array.isArray(data?.grants)) throw new Error("Expected awesome-grants object with a grants array");
  const result: CandidateFields[] = [];
  for (const grant of data.grants) {
    if (!grant || !strings(grant.audience).some((a) => /\b(?:students?|ph\.?d|undergraduates?|doctoral candidates?)\b/i.test(a))) continue;
    if (typeof grant.name !== "string" || !grant.name.trim() || !isListingUrl(grant.url)) continue;
    const name = grant.name.trim();
    const types = strings(grant.type);
    const credit = types.includes("Compute Credits");
    const provider = typeof grant.organization === "string" ? grant.organization.trim() || null : null;
    const regions = strings(grant.region);
    const timing = typeof grant.deadline === "string" ? grant.deadline.trim() : "";
    result.push({
      externalId: `awesome-grants:${grant.url}`, name, url: grant.url, provider,
      description: [
        `Funding opportunity for students${provider ? ` from ${provider}` : ""}.`,
        regions.length && `Region: ${regions.join(", ")}.`,
        timing && `Application timing: ${timing}.`,
      ].filter(Boolean).join(" "),
      amount: typeof grant.amount === "string" ? grant.amount.trim() || null : null,
      kind: credit ? "perk" : /internship/i.test(name) ? "internship" : types.includes("Fellowships") ? "fellowship" : "scholarship",
      categorySlug: "learning-and-education", tags: ["Student Funding"],
      costType: credit ? "credits" : "scholarship",
      deadline: explicitDeadline(timing),
    });
  }
  return result;
}
