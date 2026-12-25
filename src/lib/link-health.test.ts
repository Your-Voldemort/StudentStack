import type { DeadlineDetails } from "@/db/schema";
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  checkUrl,
  classifyHttpStatus,
  deadlineRollover,
  isRejectedUrl,
  resolveStatusTransition,
  runWithConcurrency,
  type CheckResult,
} from '@/lib/link-health';
import { UrlRejectedError } from '@/lib/ssrf';

const mockAssertPublicUrl = vi.hoisted(() => vi.fn());

// Mock the SSRF guard at the module boundary (unit behavior of the guard
// itself is covered in ssrf.test.ts); the redirect-hop tests below drive
// per-URL allow/block decisions through this mock.
vi.mock('@/lib/ssrf', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ssrf')>()),
  assertPublicUrl: mockAssertPublicUrl,
}));

function redirectResponse(location: string) {
  return {
    status: 302,
    ok: false,
    headers: { get: (name: string) => (name.toLowerCase() === 'location' ? location : null) },
  } as unknown as Response;
}

describe('link-health.ts', () => {
  describe('classifyHttpStatus', () => {
    it.each([200, 204, 206])('treats %i as healthy', (status) => {
      expect(classifyHttpStatus(status)).toEqual({ outcome: 'healthy', httpStatus: status });
    });

    it.each([404, 410])('treats %i as definitively broken', (status) => {
      expect(classifyHttpStatus(status)).toEqual({ outcome: 'broken', httpStatus: status });
    });

    it.each([304, 400, 401, 403, 405, 408, 429, 451, 500, 502, 503, 504])('treats %i as inconclusive', (status) => {
      expect(classifyHttpStatus(status)).toEqual({ outcome: 'inconclusive', reason: 'http_status', httpStatus: status });
    });
  });

  describe('checkUrl', () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
      vi.restoreAllMocks();
      // By default every URL passes the SSRF guard; individual tests tighten it.
      mockAssertPublicUrl.mockImplementation(async (raw: string) => raw);
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it('is healthy when HEAD request succeeds with 200', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
      } as Response);
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/valid');

      expect(result).toEqual({ outcome: 'healthy', httpStatus: 200 });
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://example.com/valid',
        expect.objectContaining({
          method: 'HEAD',
          redirect: 'manual',
        })
      );
    });

    it('falls back to GET when HEAD returns 405 Method Not Allowed', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          status: 405,
          ok: false,
        } as Response)
        .mockResolvedValueOnce({
          status: 200,
          ok: true,
        } as Response);
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/no-head');

      expect(result).toEqual({ outcome: 'healthy', httpStatus: 200 });
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        'https://example.com/no-head',
        expect.objectContaining({ method: 'HEAD' })
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        'https://example.com/no-head',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('falls back to GET when HEAD returns 501 Not Implemented', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          status: 501,
          ok: false,
        } as Response)
        .mockResolvedValueOnce({
          status: 200,
          ok: true,
        } as Response);
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/unsupported-head');

      expect(result).toEqual({ outcome: 'healthy', httpStatus: 200 });
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        'https://example.com/unsupported-head',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('falls back to GET when HEAD throws network error', async () => {
      const mockFetch = vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Network connection reset'))
        .mockResolvedValueOnce({
          status: 200,
          ok: true,
        } as Response);
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/head-network-error');

      expect(result).toEqual({ outcome: 'healthy', httpStatus: 200 });
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        'https://example.com/head-network-error',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('is inconclusive when both HEAD and GET fail with network errors', async () => {
      const mockFetch = vi
        .fn()
        .mockRejectedValueOnce(new Error('Connection failed'))
        .mockRejectedValueOnce(new Error('Connection failed again'));
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/down');

      expect(result).toEqual({ outcome: 'inconclusive', reason: 'network_error' });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('is broken when the endpoint returns 404', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        status: 404,
        ok: false,
      } as Response);
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/missing');

      expect(result).toEqual({ outcome: 'broken', httpStatus: 404 });
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('is inconclusive when fetch aborts due to timeout', async () => {
      const timeoutError = new Error('The operation was aborted');
      timeoutError.name = 'TimeoutError';
      const mockFetch = vi.fn().mockRejectedValue(timeoutError);
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/timeout', 100);

      expect(result).toEqual({ outcome: 'inconclusive', reason: 'timeout' });
    });

    it('refuses to fetch a blocked URL without any network request', async () => {
      mockAssertPublicUrl.mockRejectedValueOnce(new UrlRejectedError('blocked_address', 'blocked'));
      const mockFetch = vi.fn();
      globalThis.fetch = mockFetch;

      const result = await checkUrl('http://169.254.169.254/latest/meta-data/iam/security-credentials/');

      expect(result).toEqual({ outcome: 'inconclusive', reason: 'blocked_address' });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('does not fetch when DNS fails, and calls it inconclusive', async () => {
      mockAssertPublicUrl.mockRejectedValueOnce(new UrlRejectedError('dns_error', 'no DNS'));
      const mockFetch = vi.fn();
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://does-not-exist.invalid/offer');

      expect(result).toEqual({ outcome: 'inconclusive', reason: 'dns_error' });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('follows a redirect to another public URL', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce(redirectResponse('https://example.com/final'))
        .mockResolvedValueOnce({ status: 200, ok: true } as Response);
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/short');

      expect(result).toEqual({ outcome: 'healthy', httpStatus: 200 });
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenNthCalledWith(2, 'https://example.com/final', expect.anything());
    });

    it('blocks a redirect hop to a non-public URL', async () => {
      mockAssertPublicUrl.mockImplementation(async (raw: string) => {
        if (raw.includes('169.254.169.254')) throw new UrlRejectedError('blocked_address', 'blocked');
        return raw;
      });
      const mockFetch = vi.fn().mockResolvedValueOnce(redirectResponse('http://169.254.169.254/x'));
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/redirect-to-metadata');

      expect(result).toEqual({ outcome: 'inconclusive', reason: 'blocked_address' });
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('stops at the redirect limit and calls it inconclusive', async () => {
      const mockFetch = vi.fn().mockResolvedValue(redirectResponse('https://example.com/loop'));
      globalThis.fetch = mockFetch;

      const result = await checkUrl('https://example.com/loop');

      expect(result).toEqual({ outcome: 'inconclusive', reason: 'too_many_redirects' });
      // initial request + MAX_REDIRECTS (5) redirect hops = 6 fetches
      expect(mockFetch).toHaveBeenCalledTimes(6);
    });

    it.each([
      [404, { outcome: 'broken', httpStatus: 404 }],
      [405, { outcome: 'inconclusive', reason: 'http_status', httpStatus: 405 }],
    ])('uses the GET answer when HEAD is unsupported and GET returns %i', async (status, expected) => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({ status: 405 } as Response)
        .mockResolvedValueOnce({ status } as Response);
      globalThis.fetch = mockFetch;

      expect(await checkUrl('https://example.com/no-head')).toEqual(expected);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('re-validates redirects during the GET fallback', async () => {
      mockAssertPublicUrl.mockImplementation(async (raw: string) => {
        if (raw.includes('10.0.0.5')) throw new UrlRejectedError('blocked_address', 'blocked');
        return raw;
      });
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({ status: 405 } as Response)
        .mockResolvedValueOnce(redirectResponse('http://10.0.0.5/x'));
      globalThis.fetch = mockFetch;

      expect(await checkUrl('https://example.com/no-head')).toEqual({ outcome: 'inconclusive', reason: 'blocked_address' });
      expect(mockFetch.mock.calls.map(([target]) => target)).not.toContain('http://10.0.0.5/x');
    });

    it('is inconclusive when a redirect has an unusable Location', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(redirectResponse('http://['));
      expect(await checkUrl('https://example.com/bad')).toEqual({ outcome: 'inconclusive', reason: 'http_status', httpStatus: 302 });
    });
  });

  describe('isRejectedUrl', () => {
    it('flags unsafe and malformed URLs, not passing faults', () => {
      expect(isRejectedUrl({ outcome: 'inconclusive', reason: 'blocked_address' })).toBe(true);
      expect(isRejectedUrl({ outcome: 'inconclusive', reason: 'invalid_url' })).toBe(true);
      expect(isRejectedUrl({ outcome: 'inconclusive', reason: 'dns_error' })).toBe(false);
      expect(isRejectedUrl({ outcome: 'broken', httpStatus: 404 })).toBe(false);
    });
  });

  describe('resolveStatusTransition (issue #139)', () => {
    const healthy: CheckResult = { outcome: 'healthy', httpStatus: 200 };
    const gone: CheckResult = { outcome: 'broken', httpStatus: 404 };
    const unsure: CheckResult = { outcome: 'inconclusive', reason: 'http_status', httpStatus: 429 };

    it.each([
      ['keeps an active resource active on the first definitive failure', 'active', 0, gone, 'active', 1],
      ['marks it broken, not expired, on the second', 'active', 1, gone, 'broken', 2],
      ['never expires a broken resource, however often it fails', 'broken', 7, gone, 'broken', 8],
      ['keeps an active resource active when inconclusive, and resets the count', 'active', 1, unsure, 'active', 0],
      ['keeps a broken resource broken when inconclusive', 'broken', 2, unsure, 'broken', 0],
      ['heals a broken resource', 'broken', 2, healthy, 'active', 0],
      ['resets the count of an active resource on success', 'active', 1, healthy, 'active', 0],
      ['does not reactivate an expired resource on success', 'expired', 0, healthy, 'expired', 0],
    ] as const)('%s', (_name, previousStatus, consecutiveFailures, result, status, failures) => {
      expect(resolveStatusTransition({ previousStatus, consecutiveFailures, result })).toEqual({
        status,
        consecutiveFailures: failures,
      });
    });
  });

  describe('runWithConcurrency', () => {
    it('processes all items in the list', async () => {
      const items = [1, 2, 3, 4, 5];
      const processed: number[] = [];

      await runWithConcurrency(items, 2, async (item) => {
        processed.push(item);
      });

      expect(processed).toHaveLength(items.length);
      expect(processed.sort((a, b) => a - b)).toEqual(items);
    });

    it('handles empty input array without invoking worker', async () => {
      const worker = vi.fn();

      await runWithConcurrency([], 3, worker);

      expect(worker).not.toHaveBeenCalled();
    });

    it('handles array when item count is smaller than concurrency limit', async () => {
      const items = ['alpha', 'beta'];
      const processed: string[] = [];

      await runWithConcurrency(items, 10, async (item) => {
        processed.push(item);
      });

      expect(processed).toEqual(items);
    });

    it('ensures active concurrent executions never exceed specified limit', async () => {
      const items = Array.from({ length: 12 }, (_, i) => i + 1);
      const concurrencyLimit = 3;
      let currentActive = 0;
      let peakActive = 0;

      await runWithConcurrency(items, concurrencyLimit, async () => {
        currentActive += 1;
        if (currentActive > peakActive) {
          peakActive = currentActive;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
        currentActive -= 1;
      });

      expect(peakActive).toBeLessThanOrEqual(concurrencyLimit);
      expect(currentActive).toBe(0);
    });
  });

  describe('self check block', () => {
    it('executes self check assertions when executed directly', async () => {
      const originalArgv = process.argv[1];
      try {
        process.argv[1] = 'src/lib/link-health.ts';
        vi.resetModules();
        const dynamicPath: string = './link-health';
        await import(/* @vite-ignore */ dynamicPath);
      } finally {
        process.argv[1] = originalArgv;
      }
    });
  });
});

describe("deadlineRollover (issue #83)", () => {
  const now = Date.UTC(2026, 9, 20);
  const past = new Date(now - 2 * 86_400_000);
  const future = new Date(now + 86_400_000);

  it("expires a past one-off deadline", () => {
    expect(deadlineRollover({ deadline: past, recurrence: null, status: "active" }, now)).toEqual({ action: "expire" });
  });

  it("waits for a date to end everywhere, but closes a confirmed time at once (issue #142)", () => {
    const row = { recurrence: null, status: "active" as const };
    const noon = new Date("2026-10-20T12:00:00Z");
    const roll = (deadlineDetails: DeadlineDetails | null, now: string) =>
      deadlineRollover({ ...row, deadline: noon, deadlineDetails }, Date.parse(now));
    expect(roll(null, "2026-10-20T12:00:01Z")).toBeNull();
    expect(roll(null, "2026-10-21T11:59:59Z")).toBeNull();
    expect(roll(null, "2026-10-21T12:00:00Z")).toEqual({ action: "expire" });
    const source = { date: "2026-10-20", sourceUrl: "https://example.com", checkedOn: "2026-10-01" };
    expect(roll({ precision: "date", ...source }, "2026-10-21T11:59:59Z")).toBeNull();
    const exact: DeadlineDetails = { precision: "time", time: "08:00", timeZone: "America/New_York", ...source };
    expect(roll(exact, "2026-10-20T11:59:59Z")).toBeNull();
    expect(roll(exact, "2026-10-20T12:00:01Z")).toEqual({ action: "expire" });
  });

  it("clears a past deadline that recurs", () => {
    expect(deadlineRollover({ deadline: past, recurrence: "Feb", status: "broken" }, now)).toEqual({ action: "clear_deadline" });
  });

  it("leaves future, missing, and already-expired deadlines alone", () => {
    expect(deadlineRollover({ deadline: future, recurrence: null, status: "active" }, now)).toBeNull();
    expect(deadlineRollover({ deadline: null, recurrence: null, status: "active" }, now)).toBeNull();
    expect(deadlineRollover({ deadline: past, recurrence: null, status: "expired" }, now)).toBeNull();
    expect(deadlineRollover({ deadline: past, recurrence: "  ", status: "active" }, now)).toEqual({ action: "expire" });
  });
});
