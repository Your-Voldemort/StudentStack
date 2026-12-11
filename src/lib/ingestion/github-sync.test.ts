import { describe, expect, it, vi } from "vitest";
import { isDue, readGithubFile } from "./github-sync";

const file = { name: "tracker:test", repo: "owner/list", branch: "dev", path: "data/list.json", intervalMinutes: 15 };
const sha = "a".repeat(40);
const date = "2026-12-10T19:32:52Z";
const previous = { sha, etag: '"old"', lastCheckedAt: new Date(date) };
const revision = () => Response.json([{ sha, commit: { committer: { date } } }], { headers: { ETag: '"new"' } });

describe("GitHub Actions file sync", () => {
  it("selects daily sources only when due, and fast sources on each scheduled tick", () => {
    const now = new Date("2026-12-11T19:31:00Z");
    expect(isDue(1440, previous.lastCheckedAt, now)).toBe(false);
    expect(isDue(1440, undefined, now)).toBe(true);
    expect(isDue(1440, previous.lastCheckedAt, new Date("2026-12-11T19:33:00Z"))).toBe(true);
    expect(isDue(15, now, now)).toBe(true);
  });

  it("sends the saved validator and skips the download on either 304 or unchanged SHA", async () => {
    for (const res of [new Response(null, { status: 304 }), revision()]) {
      const request = vi.fn<typeof fetch>().mockResolvedValue(res);
      expect((await readGithubFile(file, previous, request)).changed).toBe(false);
      expect(request).toHaveBeenCalledTimes(1);
      expect(request.mock.calls[0][1]?.headers).toMatchObject({ "If-None-Match": previous.etag });
    }
  });

  it("fetches the exact revision, preserves a legitimate zero, and does not send credentials to raw storage", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(revision()).mockResolvedValueOnce(new Response("[]"));
    const result = await readGithubFile({ ...file, count: (body) => JSON.parse(body).length }, undefined, request);
    expect(result).toMatchObject({ changed: true, sha, sourceUpdatedAt: new Date(date), listingCount: 0, etag: '"new"' });
    expect(request.mock.calls[1][0]).toBe(`https://raw.githubusercontent.com/owner/list/${sha}/data/list.json`);
    expect(request.mock.calls[1][1]?.headers).not.toHaveProperty("Authorization");
  });

  it("fails a broken source without producing a replacement snapshot", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(revision()).mockResolvedValueOnce(new Response("no rows"));
    await expect(readGithubFile({ ...file, parse: () => [] }, undefined, request)).rejects.toThrow("No recognizable");
    await expect(readGithubFile(file, previous, async () => new Response(null, { status: 429 }))).rejects.toThrow("429");
  });
});
