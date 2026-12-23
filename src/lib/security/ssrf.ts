import dns from "dns/promises";
import net from "net";

export interface DnsResolver {
  lookup(hostname: string): Promise<Array<{ address: string; family: number }>>;
}

const defaultDnsResolver: DnsResolver = {
  async lookup(hostname: string) {
    return dns.lookup(hostname, { all: true, verbatim: true });
  },
};

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
  "metadata.internal",
  "metadata",
  "instance-data",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".home.arpa",
];

function parseIpv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num << 8) | n;
  }
  return num >>> 0;
}

function inCidr4(ipInt: number, base: string, prefixLen: number): boolean {
  const baseInt = parseIpv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Returns true when an IPv4 or IPv6 address is private, loopback, link-local,
 * cloud metadata, multicast, CGNAT, reserved, or otherwise non-routable on the public internet.
 */
export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const zoneIdx = ip.indexOf("%");
  const cleanIp = zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip;
  const family = net.isIP(cleanIp);

  if (family === 0) return true;

  if (family === 4) {
    const int = parseIpv4ToInt(cleanIp);
    if (int === null) return true;
    const blockedRanges: Array<[string, number]> = [
      ["0.0.0.0", 8], // Current network / unspecified
      ["10.0.0.0", 8], // RFC1918
      ["100.64.0.0", 10], // CGNAT / Tailscale
      ["127.0.0.0", 8], // Loopback
      ["169.254.0.0", 16], // Link-local & AWS/GCP/Azure metadata
      ["172.16.0.0", 12], // RFC1918
      ["192.0.0.0", 24], // IETF protocol assignments
      ["192.0.2.0", 24], // TEST-NET-1
      ["192.168.0.0", 16], // RFC1918
      ["198.18.0.0", 15], // Benchmarking
      ["198.51.100.0", 24], // TEST-NET-2
      ["203.0.113.0", 24], // TEST-NET-3
      ["224.0.0.0", 4], // Multicast
      ["240.0.0.0", 4], // Reserved
    ];
    return blockedRanges.some(([base, len]) => inCidr4(int, base, len));
  }

  // IPv6 checks
  if (cleanIp === "::" || cleanIp === "::1") return true;

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (cleanIp.startsWith("::ffff:")) {
    const tail = cleanIp.slice(7);
    if (net.isIP(tail) === 4) {
      return isBlockedIp(tail);
    }
    const hexMatch = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isBlockedIp(v4);
    }
    return true;
  }

  // Expand first hextet safely
  const firstHextet = cleanIp.split(":")[0];
  const first = firstHextet ? parseInt(firstHextet, 16) : 0;
  if (Number.isNaN(first)) return true;

  // fc00::/7 (Unique local address), fe80::/10 (Link-local), ff00::/8 (Multicast)
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xff00) === 0xff00) return true;
  // AWS EC2 IPv6 metadata endpoint fd00:ec2::254 is already covered by fc00::/7
  return false;
}

export interface ValidatedUrlResult {
  url: URL;
  normalizedOrigin: string;
  hostname: string;
}

export function validateWebsiteUrlSyntax(rawUrl: string): ValidatedUrlResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("Please enter a website URL.");
  }

  // Reject explicit non-HTTP(S) schemes before normalizing bare domains
  if (/^(javascript|data|file|ftp|ftps|vbscript|about|blob|chrome|gopher|ldap|ldaps|dict):/i.test(trimmed)) {
    throw new Error("Only http:// and https:// URLs are allowed.");
  }

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
  const withScheme = hasExplicitScheme ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error("Invalid website URL format.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// URLs are allowed.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs containing credentials are not allowed.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) {
    throw new Error("Website URL must include a valid hostname.");
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((s) => hostname.endsWith(s))
  ) {
    throw new Error("Private, local, and metadata hostnames are blocked for security.");
  }

  if (net.isIP(hostname) !== 0 && isBlockedIp(hostname)) {
    throw new Error("Private or loopback IP addresses are blocked for security.");
  }

  // Allow only standard HTTP/HTTPS ports to avoid probing internal services
  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new Error("Only standard web ports (80 and 443) are allowed.");
  }

  parsed.hash = "";

  return {
    url: parsed,
    normalizedOrigin: parsed.origin,
    hostname,
  };
}

export async function assertSafeUrl(
  rawUrl: string,
  options?: { allowedOrigin?: string; resolver?: DnsResolver }
): Promise<ValidatedUrlResult> {
  const result = validateWebsiteUrlSyntax(rawUrl);

  if (options?.allowedOrigin && result.normalizedOrigin !== options.allowedOrigin) {
    throw new Error("URL leaves the verified website domain.");
  }

  if (net.isIP(result.hostname) !== 0) {
    if (isBlockedIp(result.hostname)) {
      throw new Error("Target IP address is not allowed.");
    }
    return result;
  }

  const resolver = options?.resolver ?? defaultDnsResolver;
  let records: Array<{ address: string; family: number }>;
  try {
    records = await resolver.lookup(result.hostname);
  } catch {
    throw new Error("Could not resolve website hostname. Check the domain and try again.");
  }

  if (!records || records.length === 0) {
    throw new Error("Website hostname did not resolve to any IP address.");
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error("Target domain resolves to a private or restricted IP address.");
    }
  }

  return result;
}

export interface SafeFetchOptions {
  allowedOrigin?: string;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
  accept?: string;
  fetchImpl?: typeof fetch;
  resolver?: DnsResolver;
}

export interface SafeFetchResponse {
  finalUrl: string;
  status: number;
  contentType: string;
  bodyText: string;
}

/**
 * Fetches an external HTTP(S) URL with SSRF protection, manual redirect validation,
 * timeouts, and response size caps.
 */
export async function safeFetchText(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResponse> {
  const {
    allowedOrigin,
    timeoutMs = 10000,
    maxBytes = 2 * 1024 * 1024,
    maxRedirects = 4,
    userAgent = "TwinMindBot/1.0 (+https://twinmind.ai/bot)",
    accept = "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8",
    fetchImpl = fetch,
    resolver,
  } = options;

  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = await assertSafeUrl(currentUrl, { allowedOrigin, resolver });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(validated.url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": userAgent,
          Accept: accept,
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          throw new Error("Redirect response missing Location header.");
        }
        if (hop === maxRedirects) {
          throw new Error("Too many redirects while fetching website.");
        }
        currentUrl = new URL(location, validated.url).toString();
        continue;
      }

      const contentType = response.headers.get("content-type") || "";
      const contentLength = Number(response.headers.get("content-length") || "0");
      if (contentLength > maxBytes) {
        throw new Error("Page exceeds maximum allowed size.");
      }

      const reader = response.body?.getReader();
      let bodyText = "";
      if (reader) {
        const decoder = new TextDecoder("utf-8", { fatal: false });
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.byteLength;
          if (received > maxBytes) {
            await reader.cancel();
            throw new Error("Page response exceeded maximum allowed size.");
          }
          bodyText += decoder.decode(value, { stream: true });
        }
        bodyText += decoder.decode();
      } else {
        const text = await response.text();
        if (text.length > maxBytes) {
          throw new Error("Page response exceeded maximum allowed size.");
        }
        bodyText = text;
      }

      return {
        finalUrl: validated.url.toString(),
        status: response.status,
        contentType,
        bodyText,
      };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error("Website request timed out.");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("Exceeded redirect limit.");
}
