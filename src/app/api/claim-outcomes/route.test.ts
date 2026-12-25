import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getOwnClaimReport } from "@/lib/claim-outcome-store";
import { GET } from "./route";

const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => ({ auth: { getUser } }) }));
vi.mock("@/lib/claim-outcome-store", () => ({ getOwnClaimReport: vi.fn() }));
const get = (id = "3") => GET(new NextRequest(`http://localhost/api/claim-outcomes?resourceId=${id}`));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
});
afterEach(() => vi.unstubAllEnvs());

it("returns only the signed-in student's own report, uncached", async () => {
  vi.mocked(getOwnClaimReport).mockResolvedValue("worked");
  const res = await get();
  expect(await res.json()).toEqual({ signedIn: true, outcome: "worked" });
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(getOwnClaimReport).toHaveBeenCalledWith("user-1", 3);
});

it("tells signed-out visitors nothing", async () => {
  getUser.mockResolvedValue({ data: { user: null } });
  expect(await (await get()).json()).toEqual({ signedIn: false, outcome: null });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  expect(await (await get()).json()).toEqual({ signedIn: false, outcome: null });
  expect(getOwnClaimReport).not.toHaveBeenCalled();
});

it("rejects a bad id, and doesn't pretend there is no report when loading fails", async () => {
  expect((await get("abc")).status).toBe(400);
  vi.mocked(getOwnClaimReport).mockRejectedValue(new Error("db"));
  expect((await get()).status).toBe(503);
});
