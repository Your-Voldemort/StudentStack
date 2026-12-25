// Server-side SSRF guards for fetching user-controlled URLs.
// Import only from server code (server actions, API routes, cron handlers) —
// this module pulls in node:dns.

import { promises as dns, type LookupAddress } from "node:dns";
import { isBlockedIp, METADATA_HOSTNAMES } from "./ip-ranges";

export { isBlockedIp };

function stripBrackets(host: string): string {
  return host.replace(/^\[|\]$/g, "");
}

// DNS seam: tests override `resolveHost` (e.g. via vi.spyOn) instead of
// module-mocking the node:dns builtin.
export const dnsResolver = {
  resolveHost(hostname: string): Promise<LookupAddress[]> {
    return dns.lookup(hostname, { all: true });
  },
};

/** Why the guard refused a URL. Only `dns_error` can be a passing fault. */
export type UrlRejectionReason = "invalid_url" | "blocked_address" | "dns_error";

export class UrlRejectedError extends Error {
  constructor(
    readonly reason: UrlRejectionReason,
    message: string,
  ) {
    super(message);
    this.name = "UrlRejectedError";
  }
}

// Null when `hostname` resolves exclusively to public IP addresses.
async function hostnameRejection(hostname: string): Promise<UrlRejectionReason | null> {
  const host = stripBrackets(hostname).toLowerCase();
  if (METADATA_HOSTNAMES.has(host)) return "blocked_address";
  let addresses: LookupAddress[];
  try {
    // For IP literals, lookup returns the literal itself — still screened
    // by isBlockedIp below, so 127.0.0.1 / ::1 / 169.254.169.254 never pass.
    addresses = await dnsResolver.resolveHost(host);
  } catch {
    return "dns_error";
  }
  if (addresses.length === 0) return "dns_error";
  return addresses.some((a) => isBlockedIp(a.address)) ? "blocked_address" : null;
}

/**
 * True when `hostname` resolves exclusively to public IP addresses.
 * Fails closed: DNS errors, empty answers, metadata hostnames, or any
 * resolved address in a blocked range all return false.
 */
export async function hostnameIsPublic(hostname: string): Promise<boolean> {
  return (await hostnameRejection(hostname)) === null;
}

/**
 * Validate a user-controlled URL for server-side fetching. Throws a
 * UrlRejectedError when the URL is not http(s) or its hostname does not
 * resolve to a public IP. Returns the normalized URL string on success.
 */
export async function assertPublicUrl(raw: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UrlRejectedError("invalid_url", "SSRF guard: not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UrlRejectedError("invalid_url", "SSRF guard: only http(s) URLs may be fetched server-side");
  }
  const rejection = await hostnameRejection(url.hostname);
  if (rejection) {
    throw new UrlRejectedError(rejection, `SSRF guard: ${url.hostname} does not resolve to a public address`);
  }
  return url.toString();
}

export function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}
