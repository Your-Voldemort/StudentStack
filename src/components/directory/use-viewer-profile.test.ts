import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncEligibility } from "@/app/onboarding/actions";
import { useViewerProfile } from "./use-viewer-profile";

vi.mock("@/app/onboarding/actions", () => ({ syncEligibility: vi.fn().mockResolvedValue({ ok: true }) }));

const KEY = "studentstack:eligibility:v1";
const remote = { country: "GB", field: "CSE", emailDomain: "ox.ac.uk", version: 2 };

function profileApi(signedIn: boolean) {
  const body = { signedIn, profile: signedIn ? { branch: "CSE", year: null } : null, eligibility: signedIn ? remote : null };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => body }));
}

beforeEach(() => {
  // vitest.setup.ts replaces localStorage with a stub that stores nothing.
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

describe("useViewerProfile", () => {
  it("pulls the synced answers and clears them everywhere", async () => {
    profileApi(true);
    const { result } = renderHook(() => useViewerProfile());
    await waitFor(() => expect(result.current.eligibility).toEqual(remote));

    act(() => result.current.saveEligibility(null));
    expect(syncEligibility).toHaveBeenCalledWith(null);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(result.current).toMatchObject({ eligibility: null, signals: null, eligibleOnly: false });
  });

  it("keeps a signed-out student's answers in the browser", async () => {
    profileApi(false);
    const { result } = renderHook(() => useViewerProfile());
    await act(async () => {});
    act(() => result.current.saveEligibility({ country: "GB", emailDomain: "ox.ac.uk", version: 2 }));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ country: "GB", emailDomain: "ox.ac.uk", version: 2 });
    act(() => result.current.saveEligibility(null));
    expect(syncEligibility).not.toHaveBeenCalled();
  });
});
