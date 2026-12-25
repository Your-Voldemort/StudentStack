import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dnsResolver } from "@/lib/ssrf";
import { MAX_PAGE_BYTES, fetchOfficialPage } from "./fetch-page";

const URL_ = "https://www.example.org/dates";
const fetchMock = vi.fn();
const html = (body = "<p>ok</p>", headers: Record<string, string> = {}) =>
  new Response(body, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(dnsResolver, "resolveHost").mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchOfficialPage", () => {
  it("returns the page, following redirects on the same site by hand", async () => {
    fetchMock.mockResolvedValueOnce(redirect("https://example.org/new")).mockResolvedValueOnce(html("<p>hi</p>"));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: true, html: "<p>hi</p>" });
    expect(fetchMock.mock.calls.every(([, init]) => init.redirect === "manual" && init.signal)).toBe(true);
    expect(dnsResolver.resolveHost).toHaveBeenCalledTimes(2);
  });

  it.each(["https://evil.example/", "https://login.example.org/", "http://www.example.org/dates", "http://169.254.169.254/latest"])(
    "never follows a redirect to %s",
    async (to) => {
      fetchMock.mockResolvedValueOnce(redirect(to));
      expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "redirected_away" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("checks the address again on every hop", async () => {
    vi.mocked(dnsResolver.resolveHost)
      .mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }])
      .mockResolvedValueOnce([{ address: "127.0.0.1", family: 4 }]);
    fetchMock.mockResolvedValueOnce(redirect("/internal"));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "refused_address" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops a redirect loop", async () => {
    fetchMock.mockImplementation(async () => redirect("/again"));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "too_many_redirects" });
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it.each([403, 404, 429, 503])("reports HTTP %i", async (status) => {
    fetchMock.mockResolvedValueOnce(new Response("no", { status }));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "http_status", httpStatus: status });
  });

  it("refuses anything but a web page, and pages that are too large", async () => {
    fetchMock.mockResolvedValueOnce(new Response("%PDF", { headers: { "content-type": "application/pdf" } }));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "not_html" });
    fetchMock.mockResolvedValueOnce(html("x", { "content-length": String(MAX_PAGE_BYTES + 1) }));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "too_large" });
    // No length given: stop reading once the limit is passed.
    let sent = 0;
    const cancel = vi.fn();
    const endless = new ReadableStream({ pull: (c) => (sent++, c.enqueue(new Uint8Array(500_000))), cancel });
    fetchMock.mockResolvedValueOnce(new Response(endless, { headers: { "content-type": "text/html" } }));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "too_large" });
    expect(cancel).toHaveBeenCalled();
    expect(sent).toBeLessThan(8);
  });

  it("gives up after the time limit, and reports other failures without details", async () => {
    fetchMock.mockImplementationOnce(
      (_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
    );
    expect(await fetchOfficialPage(URL_, 20)).toEqual({ ok: false, reason: "timeout" });
    fetchMock.mockRejectedValueOnce(new Error("secret host details"));
    expect(await fetchOfficialPage(URL_)).toEqual({ ok: false, reason: "network_error" });
  });
});
