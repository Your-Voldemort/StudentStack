import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ values: vi.fn(), notify: vi.fn(), after: vi.fn() }));
vi.mock("@/db", () => ({ db: { insert: () => ({ values: mocks.values }) }, schema: { feedback: {} } }));
vi.mock("@/lib/feedback-email", () => ({ sendFeedbackEmail: mocks.notify }));
vi.mock("next/server", () => ({ after: mocks.after }));
import { POST } from "./route";

const valid = { name: "Ada", email: "ada@example.com", phone: "", subject: "Hello", category: "General feedback", message: "A message" };
let client = 0;
function request(body: unknown, ip = `test-${client++}`) {
  return new Request("http://localhost/api/feedback", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) });
}

beforeEach(() => {
  mocks.values.mockReset().mockResolvedValue(undefined);
  mocks.notify.mockReset().mockResolvedValue(undefined);
  mocks.after.mockReset();
});

describe("feedback endpoint", () => {
  it("saves once before notifying", async () => {
    expect((await POST(request(valid))).status).toBe(200);
    expect(mocks.values).toHaveBeenCalledOnce();
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.after).toHaveBeenCalledOnce();
    await mocks.after.mock.calls[0][0]();
    expect(mocks.notify).toHaveBeenCalledOnce();
    expect(mocks.values.mock.invocationCallOrder[0]).toBeLessThan(mocks.notify.mock.invocationCallOrder[0]);
  });
  it("rejects invalid input without saving or emailing", async () => {
    expect((await POST(request({ ...valid, email: "bad" }))).status).toBe(400);
    expect(mocks.values).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });
  it("reports storage failure without emailing", async () => {
    mocks.values.mockRejectedValueOnce(new Error("secret"));
    expect((await POST(request(valid))).status).toBe(503);
    expect(mocks.notify).not.toHaveBeenCalled();
  });
  it("confirms a saved submission even when notification fails", async () => {
    mocks.notify.mockRejectedValueOnce(new Error("secret"));
    expect((await POST(request(valid))).status).toBe(200);
    await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined();
    expect(mocks.values).toHaveBeenCalledOnce();
  });
  it("keeps success if scheduling notification fails", async () => {
    mocks.after.mockImplementationOnce(() => { throw new Error("secret"); });
    expect((await POST(request(valid))).status).toBe(200);
    expect(mocks.values).toHaveBeenCalledOnce();
  });
  it("rejects oversized chunked bodies as soon as the byte limit is crossed", async () => {
    let canceled = false;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(9000));
        controller.enqueue(new Uint8Array(7001));
      },
      cancel() { canceled = true; },
    });
    const req = new Request("http://localhost/api/feedback", {
      method: "POST", headers: { "x-forwarded-for": `test-${client++}` }, body: stream, duplex: "half",
    } as RequestInit);
    expect((await POST(req)).status).toBe(400);
    expect(canceled).toBe(true);
    expect(mocks.values).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });
  it("limits repeated submissions before saving or emailing", async () => {
    const ip = `limited-${client++}`;
    for (let i = 0; i < 5; i++) expect((await POST(request(valid, ip))).status).toBe(200);
    expect((await POST(request(valid, ip))).status).toBe(429);
    expect(mocks.values).toHaveBeenCalledTimes(5);
    expect(mocks.after).toHaveBeenCalledTimes(5);
  });
});
