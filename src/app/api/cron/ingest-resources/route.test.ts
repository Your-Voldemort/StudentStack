import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runDeadlineWatch } from "@/lib/deadline-watch/run";
import { runIngestion } from "@/lib/ingestion/run-ingestion";
import { GET } from "./route";

vi.mock("@/lib/deadline-watch/run", () => ({ runDeadlineWatch: vi.fn() }));
vi.mock("@/lib/resources", () => ({ getAllResources: vi.fn(async () => []) }));
vi.mock("@/lib/ingestion/sources", () => ({ getSources: () => [] }));
vi.mock("@/lib/ingestion/run-ingestion", () => ({ runIngestion: vi.fn() }));
vi.mock("@/lib/ingestion/queries", () => ({
  getExistingCandidateKeys: vi.fn(async () => new Set()),
  getPendingCandidateUrlKeys: vi.fn(async () => new Set()),
  getSourceStates: vi.fn(async () => []),
  saveCronIngestion: vi.fn(async () => ({ sources: [], queued: 2 })),
}));

const get = (authorization?: string) =>
  GET(new Request("http://localhost/api/cron/ingest-resources", { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "s3cret");
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(runIngestion).mockResolvedValue({ toInsert: [], summary: [] });
  vi.mocked(runDeadlineWatch).mockResolvedValue({ changed: 1 } as Awaited<ReturnType<typeof runDeadlineWatch>>);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("runs neither job without the secret", async () => {
  expect((await get()).status).toBe(401);
  expect((await get("Bearer wrong")).status).toBe(401);
  vi.stubEnv("CRON_SECRET", "");
  expect((await get("Bearer undefined")).status).toBe(401);
  expect(runDeadlineWatch).not.toHaveBeenCalled();
  expect(runIngestion).not.toHaveBeenCalled();
});

it("reports both jobs, and neither stops the other", async () => {
  expect(await (await get("Bearer s3cret")).json()).toEqual({ sources: [], queued: 2, deadlineWatch: { changed: 1 } });
  vi.mocked(runDeadlineWatch).mockRejectedValueOnce(new Error("watch"));
  expect(await (await get("Bearer s3cret")).json()).toEqual({ sources: [], queued: 2, deadlineWatch: null });
  vi.mocked(runDeadlineWatch).mockClear();
  vi.mocked(runIngestion).mockRejectedValueOnce(new Error("ingest"));
  await expect(get("Bearer s3cret")).rejects.toThrow("ingest");
  expect(runDeadlineWatch).toHaveBeenCalledOnce();
});
