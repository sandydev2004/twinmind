import dns from "dns/promises";
import * as cheerio from "cheerio";
import { safeFetchText } from "@/lib/security/ssrf";
import type { VerificationMethod } from "@/lib/types/database";

export interface VerificationResult {
  verified: boolean;
  method: VerificationMethod;
  message: string;
}

/**
 * Verifies domain ownership before full website scanning is enabled.
 * Supports:
 * 1. dns_txt   -> TXT record containing token on root hostname or _twinmind.<hostname>
 * 2. meta_tag  -> <meta name="twinmind-verification" content="<token>">
 * 3. well_known -> https://<hostname>/.well-known/twinmind-verification.txt containing token
 */
export async function verifyWebsiteOwnership(params: {
  origin: string;
  hostname: string;
  token: string;
  method: VerificationMethod;
}): Promise<VerificationResult> {
  const { origin, hostname, token, method } = params;

  try {
    if (method === "dns_txt") {
      const candidates = [`_twinmind.${hostname}`, hostname];
      for (const host of candidates) {
        try {
          const records = await dns.resolveTxt(host);
          const flattened = records.map((parts) => parts.join("").trim());
          if (flattened.some((val) => val === token || val.includes(token))) {
            return {
              verified: true,
              method,
              message: `Verified via DNS TXT record on ${host}.`,
            };
          }
        } catch {
          // Try next candidate
        }
      }
      return {
        verified: false,
        method,
        message: `DNS TXT record containing "${token}" was not found on _twinmind.${hostname} or ${hostname}. DNS changes can take a few minutes to propagate.`,
      };
    }

    if (method === "meta_tag") {
      const res = await safeFetchText(origin, {
        allowedOrigin: origin,
        timeoutMs: 10000,
        maxBytes: 1024 * 1024,
      });
      if (res.status >= 400) {
        return {
          verified: false,
          method,
          message: `Website returned HTTP ${res.status} while checking meta tag.`,
        };
      }
      const $ = cheerio.load(res.bodyText);
      const found = $("meta[name='twinmind-verification']")
        .toArray()
        .some((el) => $(el).attr("content")?.trim() === token);

      return found
        ? {
            verified: true,
            method,
            message: "Verified via HTML meta tag on your homepage.",
          }
        : {
            verified: false,
            method,
            message: `Meta tag <meta name="twinmind-verification" content="${token}"> was not found on ${origin}.`,
          };
    }

    // well_known
    const wellKnownUrl = `${origin}/.well-known/twinmind-verification.txt`;
    const res = await safeFetchText(wellKnownUrl, {
      allowedOrigin: origin,
      timeoutMs: 10000,
      maxBytes: 64 * 1024,
      accept: "text/plain",
    });

    if (res.status >= 400) {
      return {
        verified: false,
        method,
        message: `Verification file not reachable at ${wellKnownUrl} (HTTP ${res.status}).`,
      };
    }

    const found = res.bodyText.trim().includes(token);
    return found
      ? {
          verified: true,
          method,
          message: `Verified via ${wellKnownUrl}.`,
        }
      : {
          verified: false,
          method,
          message: `The file at ${wellKnownUrl} did not contain the expected verification token.`,
        };
  } catch (err) {
    return {
      verified: false,
      method,
      message:
        err instanceof Error
          ? err.message
          : "Ownership verification failed due to a network error.",
    };
  }
}
