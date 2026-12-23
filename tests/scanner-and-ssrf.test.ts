import { describe, it, expect, vi } from "vitest";
import {
  isBlockedIp,
  validateWebsiteUrlSyntax,
  assertSafeUrl,
  safeFetchText,
} from "@/lib/security/ssrf";
import { parseRobotsTxt, isPathAllowedByRobots } from "@/lib/scanner/robots";
import {
  extractPageContent,
  removeRepeatedBoilerplate,
  chunkText,
} from "@/lib/scanner/chunker";
import { crawlWebsiteDomain } from "@/lib/scanner/crawler";

describe("SSRF & URL Validation", () => {
  it("blocks localhost, private IPv4, link-local, metadata, and IPv4-mapped IPv6", () => {
    expect(isBlockedIp("127.0.0.1")).toBe(true);
    expect(isBlockedIp("10.0.0.5")).toBe(true);
    expect(isBlockedIp("172.16.0.1")).toBe(true);
    expect(isBlockedIp("192.168.1.10")).toBe(true);
    expect(isBlockedIp("169.254.169.254")).toBe(true);
    expect(isBlockedIp("100.64.0.1")).toBe(true);
    expect(isBlockedIp("0.0.0.0")).toBe(true);
    expect(isBlockedIp("::1")).toBe(true);
    expect(isBlockedIp("fc00::1")).toBe(true);
    expect(isBlockedIp("fd00:ec2::254")).toBe(true);
    expect(isBlockedIp("fe80::1")).toBe(true);
    expect(isBlockedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedIp("::ffff:7f00:1")).toBe(true);
  });

  it("allows valid public IPv4 and IPv6 addresses", () => {
    expect(isBlockedIp("93.184.216.34")).toBe(false);
    expect(isBlockedIp("8.8.8.8")).toBe(false);
    expect(isBlockedIp("2606:2800:220:1:248:1893:25c8:1946")).toBe(false);
  });

  it("rejects dangerous URL schemes, credentials, ports, and localhost hostnames", () => {
    expect(() => validateWebsiteUrlSyntax("file:///etc/passwd")).toThrow();
    expect(() => validateWebsiteUrlSyntax("javascript:alert(1)")).toThrow();
    expect(() => validateWebsiteUrlSyntax("http://localhost:3000")).toThrow();
    expect(() => validateWebsiteUrlSyntax("http://metadata.google.internal")).toThrow();
    expect(() => validateWebsiteUrlSyntax("https://user:pass@example.com")).toThrow();
    expect(() => validateWebsiteUrlSyntax("https://example.com:8080")).toThrow();
    expect(() => validateWebsiteUrlSyntax("http://169.254.169.254/latest/meta-data")).toThrow();
  });

  it("accepts and normalizes valid public domains", () => {
    const res = validateWebsiteUrlSyntax("example.com/about#team");
    expect(res.normalizedOrigin).toBe("https://example.com");
    expect(res.hostname).toBe("example.com");
    expect(res.url.hash).toBe("");
  });

  it("blocks domains whose DNS resolves to a private IP", async () => {
    await expect(
      assertSafeUrl("https://evil.example.com", {
        resolver: {
          lookup: async () => [{ address: "127.0.0.1", family: 4 }],
        },
      })
    ).rejects.toThrow(/private or restricted/i);
  });

  it("blocks cross-origin redirects when allowedOrigin is enforced", async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "https://attacker.example.org/steal" },
      })
    );

    await expect(
      safeFetchText("https://verified.example.com/", {
        allowedOrigin: "https://verified.example.com",
        fetchImpl: mockFetch as unknown as typeof fetch,
        resolver: {
          lookup: async () => [{ address: "93.184.216.34", family: 4 }],
        },
      })
    ).rejects.toThrow(/leaves the verified website domain/i);
  });
});

describe("robots.txt Parser", () => {
  it("prioritizes TwinMindBot rules and respects Allow vs Disallow specificity", () => {
    const robots = `
      User-agent: *
      Disallow: /private/
      Sitemap: https://example.com/sitemap.xml

      User-agent: TwinMindBot
      Disallow: /admin/
      Disallow: /api/
      Allow: /api/public/
      Crawl-delay: 1
    `;
    const rules = parseRobotsTxt(robots);
    expect(rules.sitemaps).toEqual(["https://example.com/sitemap.xml"]);
    expect(rules.crawlDelayMs).toBe(1000);
    expect(isPathAllowedByRobots("/about", rules)).toBe(true);
    expect(isPathAllowedByRobots("/admin/settings", rules)).toBe(false);
    expect(isPathAllowedByRobots("/api/secret", rules)).toBe(false);
    expect(isPathAllowedByRobots("/api/public/docs", rules)).toBe(true);
  });
});

describe("Content Extraction & Chunker", () => {
  it("strips nav/footer/script noise and keeps same-origin links", () => {
    const html = `
      <html>
        <head><title>Pricing - Acme</title></head>
        <body>
          <nav><a href="/about">About</a><a href="https://other.com">Other</a></nav>
          <main>
            <h1>Simple Pricing</h1>
            <p>Our Starter plan is free forever and includes full documentation support for growing teams.</p>
          </main>
          <footer>Copyright 2026 Acme Inc.</footer>
          <script>window.evil = true;</script>
        </body>
      </html>
    `;
    const page = extractPageContent(html, "https://acme.example.com/pricing", "https://acme.example.com");
    expect(page.title).toBe("Pricing - Acme");
    expect(page.text).toContain("Simple Pricing");
    expect(page.text).not.toContain("Copyright 2026");
    expect(page.text).not.toContain("window.evil");
    expect(page.links).toContain("https://acme.example.com/about");
    expect(page.links.some((l) => l.includes("other.com"))).toBe(false);
  });

  it("removes repeated cross-page boilerplate lines", () => {
    const pages = [
      { lines: ["Subscribe to our newsletter", "Page one unique text about billing"], text: "" },
      { lines: ["Subscribe to our newsletter", "Page two unique text about shipping"], text: "" },
      { lines: ["Subscribe to our newsletter", "Page three unique text about returns"], text: "" },
    ];
    const cleaned = removeRepeatedBoilerplate(pages);
    expect(cleaned[0].text).not.toContain("Subscribe to our newsletter");
    expect(cleaned[0].text).toContain("Page one unique text");
  });

  it("splits long text into bounded chunks with overlap", () => {
    const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} explains an important product policy clearly.`).join(" ");
    const chunks = chunkText(long, { maxChars: 400, overlapChars: 60 });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.content.length <= 480)).toBe(true);
    expect(chunks.every((c) => c.tokenCount > 0)).toBe(true);
  });
});

describe("Website Crawler Pipeline", () => {
  it("discovers sitemap pages, respects robots.txt, and skips disallowed paths", async () => {
    const pages: Record<string, { body: string; type: string; status?: number }> = {
      "https://shop.example.com/robots.txt": {
        type: "text/plain",
        body: "User-agent: *\nDisallow: /checkout\nSitemap: https://shop.example.com/sitemap.xml",
      },
      "https://shop.example.com/sitemap.xml": {
        type: "application/xml",
        body: `
          <urlset>
            <url><loc>https://shop.example.com/</loc></url>
            <url><loc>https://shop.example.com/shipping</loc></url>
            <url><loc>https://shop.example.com/checkout</loc></url>
          </urlset>
        `,
      },
      "https://shop.example.com/": {
        type: "text/html",
        body: `<html><head><title>Home</title></head><body><main><h1>Welcome to Shop</h1><p>We sell high quality coffee makers with two year warranty coverage worldwide.</p><a href="/checkout">Checkout</a></main></body></html>`,
      },
      "https://shop.example.com/shipping": {
        type: "text/html",
        body: `<html><head><title>Shipping</title></head><body><main><h1>Shipping Info</h1><p>Free shipping on orders above $50. Standard delivery arrives in 3 to 5 business days.</p></main></body></html>`,
      },
      "https://shop.example.com/checkout": {
        type: "text/html",
        body: `<html><body><p>Private checkout page should never be crawled</p></body></html>`,
      },
    };

    const mockFetch = vi.fn(async (url: string) => {
      const hit = pages[url];
      if (!hit) return new Response("Not Found", { status: 404 });
      return new Response(hit.body, {
        status: hit.status ?? 200,
        headers: { "content-type": hit.type },
      });
    });

    const summary = await crawlWebsiteDomain("https://shop.example.com", "https://shop.example.com/", {
      maxPages: 10,
      delayMs: 0,
      fetchImpl: mockFetch as unknown as typeof fetch,
      resolver: { lookup: async () => [{ address: "93.184.216.34", family: 4 }] },
    });

    expect(summary.robotsFound).toBe(true);
    expect(summary.pagesScanned).toBe(2);
    expect(summary.pages.some((p) => p.url.includes("/checkout"))).toBe(false);
    expect(summary.pages.some((p) => p.url.includes("/shipping"))).toBe(true);
  });
});
