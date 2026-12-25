import { assertPublicUrl, isRedirectStatus, UrlRejectedError } from "@/lib/ssrf";

// Fetches one allowlisted page (issue #143). Every hop must stay on the same
// site over https and resolve to a public address.

export type FetchProblem =
  | "http_status"
  | "redirected_away"
  | "too_many_redirects"
  | "refused_address"
  | "not_html"
  | "too_large"
  | "timeout"
  | "network_error";

export type FetchedPage = { ok: true; html: string } | { ok: false; reason: FetchProblem; httpStatus?: number };

const MAX_REDIRECTS = 5;
export const MAX_PAGE_BYTES = 2_000_000;
const TIMEOUT_MS = 20_000; // for the whole chain, body included

const site = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, "");

async function readBounded(res: Response): Promise<string | null> {
  if (Number(res.headers.get("content-length")) > MAX_PAGE_BYTES) return null;
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return html + decoder.decode();
    size += value.byteLength;
    if (size > MAX_PAGE_BYTES) {
      void reader.cancel().catch(() => {});
      return null;
    }
    html += decoder.decode(value, { stream: true });
  }
}

export async function fetchOfficialPage(url: string, timeoutMs = TIMEOUT_MS): Promise<FetchedPage> {
  const home = new URL(url);
  const signal = AbortSignal.timeout(timeoutMs);
  let current = home;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (current.protocol !== "https:" || site(current) !== site(home)) return { ok: false, reason: "redirected_away" };
      await assertPublicUrl(current.toString());
      const res = await fetch(current, {
        // Followed by hand so that every hop passes the checks above.
        redirect: "manual",
        signal,
        headers: { "User-Agent": "StudentStackBot/1.0 (+https://studentstack.vercel.app)", Accept: "text/html" },
      });
      const location = isRedirectStatus(res.status) ? res.headers.get("location") : null;
      if (location) {
        void res.body?.cancel().catch(() => {});
        current = new URL(location, current);
        continue;
      }
      if (res.status !== 200) {
        void res.body?.cancel().catch(() => {});
        return { ok: false, reason: "http_status", httpStatus: res.status };
      }
      if (!/^\s*(text\/html|application\/xhtml\+xml)/i.test(res.headers.get("content-type") ?? "")) {
        void res.body?.cancel().catch(() => {});
        return { ok: false, reason: "not_html" };
      }
      const html = await readBounded(res);
      return html === null ? { ok: false, reason: "too_large" } : { ok: true, html };
    }
    return { ok: false, reason: "too_many_redirects" };
  } catch (error) {
    if (error instanceof UrlRejectedError) {
      return { ok: false, reason: error.reason === "dns_error" ? "network_error" : "refused_address" };
    }
    const timedOut = signal.aborted || (error instanceof Error && error.name === "TimeoutError");
    return { ok: false, reason: timedOut ? "timeout" : "network_error" };
  }
}
