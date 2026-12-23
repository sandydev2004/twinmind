import * as cheerio from "cheerio";
import { safeFetchText, type DnsResolver } from "@/lib/security/ssrf";
import { isPathAllowedByRobots, parseRobotsTxt, type RobotsRules } from "@/lib/scanner/robots";
import {
  chunkText,
  extractPageContent,
  removeRepeatedBoilerplate,
} from "@/lib/scanner/chunker";
import { generateEmbeddings } from "@/lib/ai/gemini";
import { isGeminiConfigured } from "@/lib/env";
import { getCurrentPeriodYm } from "@/lib/utils";
import type { ScanStatus, Website } from "@/lib/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface CrawlPageResult {
  url: string;
  title: string;
  text: string;
  lines: string[];
  contentHash: string;
  httpStatus: number;
  status: "scanned" | "failed" | "skipped";
  errorMessage?: string;
}

export interface CrawlSummary {
  pagesDiscovered: number;
  pagesScanned: number;
  pagesFailed: number;
  pages: CrawlPageResult[];
  robotsFound: boolean;
}

export interface CrawlOptions {
  maxPages: number;
  timeoutMs?: number;
  delayMs?: number;
  fetchImpl?: typeof fetch;
  resolver?: DnsResolver;
  onProgress?: (update: {
    status: ScanStatus;
    progress: number;
    pagesDiscovered: number;
    pagesScanned: number;
    pagesFailed: number;
  }) => Promise<void> | void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractSitemapUrls(xml: string, allowedOrigin: string): { urls: string[]; nestedSitemaps: string[] } {
  const $ = cheerio.load(xml, { xmlMode: true });
  const urls: string[] = [];
  const nestedSitemaps: string[] = [];

  $("url > loc").each((_, el) => {
    const loc = $(el).text().trim();
    try {
      const parsed = new URL(loc);
      if (parsed.origin === allowedOrigin) {
        parsed.hash = "";
        urls.push(parsed.toString());
      }
    } catch {
      // ignore invalid
    }
  });

  $("sitemap > loc").each((_, el) => {
    const loc = $(el).text().trim();
    try {
      const parsed = new URL(loc);
      if (parsed.origin === allowedOrigin) {
        nestedSitemaps.push(parsed.toString());
      }
    } catch {
      // ignore invalid
    }
  });

  return { urls, nestedSitemaps };
}

/**
 * Pure crawl stage (SSRF-safe, robots.txt-aware, sitemap + link discovery).
 * Exported directly so unit/integration tests can verify it without Supabase.
 */
export async function crawlWebsiteDomain(
  origin: string,
  entryUrl: string,
  options: CrawlOptions
): Promise<CrawlSummary> {
  const maxPages = Math.min(Math.max(1, options.maxPages), 100);
  const timeoutMs = options.timeoutMs ?? 10000;
  const baseDelayMs = options.delayMs ?? 250;

  await options.onProgress?.({
    status: "initializing",
    progress: 5,
    pagesDiscovered: 1,
    pagesScanned: 0,
    pagesFailed: 0,
  });

  // 1. Fetch & parse robots.txt
  let robotsRules: RobotsRules = {
    allow: [],
    disallow: [],
    sitemaps: [],
    crawlDelayMs: 0,
  };
  let robotsFound = false;

  try {
    const robotsRes = await safeFetchText(`${origin}/robots.txt`, {
      allowedOrigin: origin,
      timeoutMs,
      maxBytes: 256 * 1024,
      accept: "text/plain",
      fetchImpl: options.fetchImpl,
      resolver: options.resolver,
    });
    if (robotsRes.status >= 200 && robotsRes.status < 300) {
      robotsRules = parseRobotsTxt(robotsRes.bodyText);
      robotsFound = true;
    }
  } catch {
    // Missing or unreachable robots.txt is allowed; continue cautiously.
  }

  const politenessDelay = Math.max(baseDelayMs, robotsRules.crawlDelayMs);

  // 2. Discover URLs from sitemaps
  await options.onProgress?.({
    status: "discovering",
    progress: 12,
    pagesDiscovered: 1,
    pagesScanned: 0,
    pagesFailed: 0,
  });

  const queue: string[] = [];
  const discovered = new Set<string>();
  const enqueue = (candidate: string) => {
    try {
      const parsed = new URL(candidate);
      if (parsed.origin !== origin) return;
      parsed.hash = "";
      const key = parsed.toString().replace(/\/+$/, "") || origin;
      if (discovered.has(key)) return;
      if (!isPathAllowedByRobots(`${parsed.pathname}${parsed.search}`, robotsRules)) {
        return;
      }
      discovered.add(key);
      if (queue.length < maxPages * 2) {
        queue.push(parsed.toString());
      }
    } catch {
      // ignore invalid
    }
  };

  enqueue(entryUrl);
  enqueue(`${origin}/`);

  const sitemapQueue = Array.from(
    new Set([
      ...robotsRules.sitemaps.filter((s) => {
        try {
          return new URL(s).origin === origin;
        } catch {
          return false;
        }
      }),
      `${origin}/sitemap.xml`,
    ])
  );
  const visitedSitemaps = new Set<string>();

  while (sitemapQueue.length > 0 && visitedSitemaps.size < 5 && discovered.size < maxPages * 2) {
    const sitemapUrl = sitemapQueue.shift()!;
    if (visitedSitemaps.has(sitemapUrl)) continue;
    visitedSitemaps.add(sitemapUrl);

    try {
      const res = await safeFetchText(sitemapUrl, {
        allowedOrigin: origin,
        timeoutMs,
        maxBytes: 1024 * 1024,
        accept: "application/xml,text/xml;q=0.9,*/*;q=0.1",
        fetchImpl: options.fetchImpl,
        resolver: options.resolver,
      });
      if (res.status >= 200 && res.status < 300 && res.bodyText.includes("<")) {
        const { urls, nestedSitemaps } = extractSitemapUrls(res.bodyText, origin);
        urls.forEach(enqueue);
        nestedSitemaps.forEach((s) => {
          if (!visitedSitemaps.has(s)) sitemapQueue.push(s);
        });
      }
    } catch {
      // Sitemap optional
    }
  }

  // 3. Crawl pages sequentially with politeness delay
  const results: CrawlPageResult[] = [];
  const seenHashes = new Set<string>();
  let scanned = 0;
  let failed = 0;
  let idx = 0;

  while (idx < queue.length && scanned + failed < maxPages) {
    const currentUrl = queue[idx++];

    if (idx > 1 && politenessDelay > 0) {
      await sleep(politenessDelay);
    }

    const progress = 15 + Math.round(((scanned + failed) / Math.max(1, Math.min(queue.length, maxPages))) * 45);
    await options.onProgress?.({
      status: "extracting",
      progress: Math.min(progress, 60),
      pagesDiscovered: discovered.size,
      pagesScanned: scanned,
      pagesFailed: failed,
    });

    try {
      const res = await safeFetchText(currentUrl, {
        allowedOrigin: origin,
        timeoutMs,
        maxBytes: 2 * 1024 * 1024,
        fetchImpl: options.fetchImpl,
        resolver: options.resolver,
      });

      if (res.status >= 400) {
        failed++;
        results.push({
          url: currentUrl,
          title: currentUrl,
          text: "",
          lines: [],
          contentHash: "",
          httpStatus: res.status,
          status: "failed",
          errorMessage: `HTTP ${res.status}`,
        });
        continue;
      }

      if (res.contentType && !/html|xml|text/i.test(res.contentType)) {
        results.push({
          url: currentUrl,
          title: currentUrl,
          text: "",
          lines: [],
          contentHash: "",
          httpStatus: res.status,
          status: "skipped",
          errorMessage: `Unsupported content-type: ${res.contentType}`,
        });
        continue;
      }

      const extracted = extractPageContent(res.bodyText, res.finalUrl, origin);
      extracted.links.forEach(enqueue);

      if (extracted.text.length < 40) {
        results.push({
          url: res.finalUrl,
          title: extracted.title,
          text: "",
          lines: [],
          contentHash: extracted.contentHash,
          httpStatus: res.status,
          status: "skipped",
          errorMessage: "Insufficient readable text content.",
        });
        continue;
      }

      if (seenHashes.has(extracted.contentHash)) {
        results.push({
          url: res.finalUrl,
          title: extracted.title,
          text: "",
          lines: [],
          contentHash: extracted.contentHash,
          httpStatus: res.status,
          status: "skipped",
          errorMessage: "Duplicate page content.",
        });
        continue;
      }
      seenHashes.add(extracted.contentHash);

      scanned++;
      results.push({
        url: res.finalUrl,
        title: extracted.title,
        text: extracted.text,
        lines: extracted.lines,
        contentHash: extracted.contentHash,
        httpStatus: res.status,
        status: "scanned",
      });
    } catch (err) {
      failed++;
      results.push({
        url: currentUrl,
        title: currentUrl,
        text: "",
        lines: [],
        contentHash: "",
        httpStatus: 0,
        status: "failed",
        errorMessage: err instanceof Error ? err.message : "Failed to fetch page.",
      });
    }
  }

  return {
    pagesDiscovered: discovered.size,
    pagesScanned: scanned,
    pagesFailed: failed,
    pages: results,
    robotsFound,
  };
}

/**
 * Runs a full end-to-end website scan and persists pages, chunks, embeddings, and usage logs.
 */
export async function runFullWebsiteScan(
  supabaseAdmin: SupabaseClient,
  website: Website
): Promise<{
  status: "completed" | "failed";
  pagesDiscovered: number;
  pagesScanned: number;
  pagesFailed: number;
  chunksCreated: number;
  embeddingsGenerated: boolean;
  error?: string;
}> {
  const updateState = async (patch: Record<string, unknown>) => {
    await supabaseAdmin.from("websites").update(patch).eq("id", website.id);
  };

  try {
    if (!website.verified_at) {
      throw new Error("Website ownership must be verified before scanning.");
    }

    await updateState({
      scan_status: "initializing",
      scan_progress: 5,
      scan_error: null,
    });

    const crawl = await crawlWebsiteDomain(website.normalized_origin, website.url, {
      maxPages: website.max_pages || 25,
      onProgress: async (progress) => {
        await updateState({
          scan_status: progress.status,
          scan_progress: progress.progress,
          pages_discovered: progress.pagesDiscovered,
          pages_scanned: progress.pagesScanned,
          pages_failed: progress.pagesFailed,
        });
      },
    });

    // Processing stage: remove repeated cross-page boilerplate
    await updateState({
      scan_status: "processing",
      scan_progress: 65,
      pages_discovered: crawl.pagesDiscovered,
      pages_scanned: crawl.pagesScanned,
      pages_failed: crawl.pagesFailed,
    });

    const scannedOnly = crawl.pages.filter((p) => p.status === "scanned");
    const cleanedScanned = removeRepeatedBoilerplate(scannedOnly);
    const cleanedByUrl = new Map(cleanedScanned.map((p) => [p.url, p]));

    // Chunk pages
    const allChunks: Array<{
      pageUrl: string;
      pageTitle: string;
      chunkIndex: number;
      content: string;
      tokenCount: number;
    }> = [];

    for (const page of cleanedScanned) {
      const chunks = chunkText(page.text);
      for (const chunk of chunks) {
        allChunks.push({
          pageUrl: page.url,
          pageTitle: page.title,
          chunkIndex: chunk.index,
          content: chunk.content,
          tokenCount: chunk.tokenCount,
        });
      }
    }

    if (allChunks.length === 0) {
      throw new Error(
        "No indexable public content was found on this website. Check that pages return readable HTML and are allowed by robots.txt."
      );
    }

    // Generate embeddings (requires GEMINI_API_KEY)
    await updateState({
      scan_status: "embedding",
      scan_progress: 78,
    });

    let embeddings: number[][] | null = null;
    if (isGeminiConfigured()) {
      embeddings = await generateEmbeddings(
        allChunks.map((c) => `${c.pageTitle}\n${c.content}`)
      );
    }

    // Persist website pages and knowledge chunks cleanly
    await updateState({
      scan_status: "indexing",
      scan_progress: 90,
    });

    // Clear previous pages & chunks (cascade) before inserting fresh snapshot
    await supabaseAdmin.from("knowledge_chunks").delete().eq("website_id", website.id);
    await supabaseAdmin.from("website_pages").delete().eq("website_id", website.id);

    const nowIso = new Date().toISOString();
    const pageIdByUrl = new Map<string, string>();

    const pageRows = crawl.pages.map((p) => {
      const cleaned = cleanedByUrl.get(p.url);
      const chunkCount = allChunks.filter((c) => c.pageUrl === p.url).length;
      return {
        website_id: website.id,
        owner_id: website.owner_id,
        url: p.url,
        title: p.title,
        content_hash: p.contentHash || null,
        char_count: (cleaned?.text || p.text).length,
        chunk_count: chunkCount,
        http_status: p.httpStatus || null,
        status: p.status,
        error_message: p.errorMessage || null,
        last_crawled_at: nowIso,
      };
    });

    if (pageRows.length > 0) {
      const { data: insertedPages, error: pageErr } = await supabaseAdmin
        .from("website_pages")
        .insert(pageRows)
        .select("id, url");

      if (pageErr) {
        throw new Error(`Failed to store scanned pages: ${pageErr.message}`);
      }
      for (const row of insertedPages || []) {
        pageIdByUrl.set(row.url, row.id);
      }
    }

    // Insert chunks in batches
    const BATCH_SIZE = 50;
    for (let i = 0; i < allChunks.length; i += BATCH_SIZE) {
      const slice = allChunks.slice(i, i + BATCH_SIZE).map((chunk, offset) => {
        const globalIdx = i + offset;
        return {
          website_id: website.id,
          page_id: pageIdByUrl.get(chunk.pageUrl) ?? null,
          owner_id: website.owner_id,
          chunk_index: chunk.chunkIndex,
          content: chunk.content,
          token_count: chunk.tokenCount,
          source_url: chunk.pageUrl,
          source_title: chunk.pageTitle,
          metadata: {
            embedded: Boolean(embeddings && embeddings[globalIdx]),
          },
          embedding: embeddings ? embeddings[globalIdx] : null,
        };
      });

      const { error: chunkErr } = await supabaseAdmin
        .from("knowledge_chunks")
        .insert(slice);

      if (chunkErr) {
        throw new Error(`Failed to store knowledge chunks: ${chunkErr.message}`);
      }
    }

    // Compute next scheduled scan
    let nextScanAt: string | null = null;
    if (website.rescan_schedule !== "manual") {
      const next = new Date();
      if (website.rescan_schedule === "daily") next.setDate(next.getDate() + 1);
      else if (website.rescan_schedule === "weekly") next.setDate(next.getDate() + 7);
      else if (website.rescan_schedule === "monthly") next.setMonth(next.getMonth() + 1);
      nextScanAt = next.toISOString();
    }

    await updateState({
      scan_status: "completed",
      scan_progress: 100,
      scan_error: embeddings
        ? null
        : "Pages indexed, but GEMINI_API_KEY is not configured so vector embeddings were skipped.",
      pages_discovered: crawl.pagesDiscovered,
      pages_scanned: crawl.pagesScanned,
      pages_failed: crawl.pagesFailed,
      last_scan_at: nowIso,
      next_scan_at: nextScanAt,
    });

    // Record usage logs
    await supabaseAdmin.from("usage_logs").insert([
      {
        user_id: website.owner_id,
        website_id: website.id,
        event_type: "scan_page",
        quantity: Math.max(1, crawl.pagesScanned),
        period_ym: getCurrentPeriodYm(),
      },
      ...(embeddings
        ? [
            {
              user_id: website.owner_id,
              website_id: website.id,
              event_type: "embedding",
              quantity: embeddings.length,
              period_ym: getCurrentPeriodYm(),
            },
          ]
        : []),
    ]);

    return {
      status: "completed",
      pagesDiscovered: crawl.pagesDiscovered,
      pagesScanned: crawl.pagesScanned,
      pagesFailed: crawl.pagesFailed,
      chunksCreated: allChunks.length,
      embeddingsGenerated: Boolean(embeddings),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Website scan failed.";
    await updateState({
      scan_status: "failed",
      scan_progress: 0,
      scan_error: message,
    });
    return {
      status: "failed",
      pagesDiscovered: 0,
      pagesScanned: 0,
      pagesFailed: 0,
      chunksCreated: 0,
      embeddingsGenerated: false,
      error: message,
    };
  }
}
