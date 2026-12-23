import * as cheerio from "cheerio";
import crypto from "crypto";

export interface ExtractedPage {
  title: string;
  description: string;
  text: string;
  lines: string[];
  links: string[];
  contentHash: string;
}

const NOISE_SELECTORS = [
  "script",
  "style",
  "noscript",
  "svg",
  "iframe",
  "canvas",
  "template",
  "nav",
  "footer",
  "header",
  "aside",
  "[role='navigation']",
  "[role='banner']",
  "[role='contentinfo']",
  "[aria-hidden='true']",
  ".cookie-banner",
  ".cookie-consent",
  "#cookie-banner",
  "#cookie-consent",
  ".navbar",
  ".site-header",
  ".site-footer",
  ".footer",
  ".header",
  ".sidebar",
  ".breadcrumb",
  ".breadcrumbs",
  ".social-share",
  ".popup",
  ".modal",
];

const SKIP_EXTENSIONS = /\.(pdf|zip|gz|tar|png|jpe?g|gif|webp|svg|ico|mp4|mp3|wav|woff2?|ttf|eot|css|js|json|xml|dmg|exe)$/i;

export function extractPageContent(html: string, pageUrl: string, allowedOrigin: string): ExtractedPage {
  const $ = cheerio.load(html);

  const title =
    $("meta[property='og:title']").attr("content")?.trim() ||
    $("title").first().text().trim() ||
    $("h1").first().text().trim() ||
    pageUrl;

  const description =
    $("meta[name='description']").attr("content")?.trim() ||
    $("meta[property='og:description']").attr("content")?.trim() ||
    "";

  // Collect same-origin links BEFORE stripping header/nav/footer so discovery works
  const linkSet = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(href)) {
      return;
    }
    try {
      const resolved = new URL(href, pageUrl);
      if (resolved.origin !== allowedOrigin) return;
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return;
      if (SKIP_EXTENSIONS.test(resolved.pathname)) return;
      resolved.hash = "";
      // Drop common tracking parameters
      ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"].forEach(
        (param) => resolved.searchParams.delete(param)
      );
      linkSet.add(resolved.toString());
    } catch {
      // Ignore invalid links
    }
  });

  // Remove noisy/boilerplate DOM elements
  $(NOISE_SELECTORS.join(", ")).remove();

  // Prefer semantic main content container if substantial
  const mainCandidate = $("main, article, [role='main']").first();
  const root = mainCandidate.length > 0 && mainCandidate.text().trim().length >= 120 ? mainCandidate : $("body");

  const lines: string[] = [];
  if (description) lines.push(description);

  root.find("h1, h2, h3, h4, h5, h6, p, li, td, th, dt, dd, blockquote, pre").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text.length >= 3) {
      lines.push(text);
    }
  });

  // Fallback if page has flat text without typical block tags
  if (lines.length < 3) {
    const fallback = root
      .text()
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter((l) => l.length >= 15);
    lines.push(...fallback);
  }

  // Deduplicate immediate identical lines within the same page
  const deduped: string[] = [];
  let prev = "";
  for (const line of lines) {
    if (line !== prev) {
      deduped.push(line);
      prev = line;
    }
  }

  const normalizedText = deduped.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const contentHash = crypto.createHash("sha256").update(normalizedText).digest("hex");

  return {
    title: title.slice(0, 200),
    description: description.slice(0, 400),
    text: normalizedText,
    lines: deduped,
    links: Array.from(linkSet),
    contentHash,
  };
}

/**
 * Removes lines that repeat verbatim across >= 60% of crawled pages (e.g., repeated banners/footers).
 */
export function removeRepeatedBoilerplate<T extends { lines: string[]; text: string }>(pages: T[]): T[] {
  if (pages.length < 3) return pages;

  const docFrequency = new Map<string, number>();
  for (const page of pages) {
    const uniqueLines = new Set(page.lines);
    for (const line of uniqueLines) {
      if (line.length > 220) continue; // Keep long unique paragraphs
      docFrequency.set(line, (docFrequency.get(line) ?? 0) + 1);
    }
  }

  const threshold = Math.max(3, Math.ceil(pages.length * 0.6));
  const boilerplate = new Set<string>();
  for (const [line, count] of docFrequency.entries()) {
    if (count >= threshold) {
      boilerplate.add(line);
    }
  }

  if (boilerplate.size === 0) return pages;

  return pages.map((page) => {
    const filtered = page.lines.filter((l) => !boilerplate.has(l));
    return {
      ...page,
      lines: filtered,
      text: filtered.join("\n").trim(),
    };
  });
}

export interface TextChunk {
  index: number;
  content: string;
  tokenCount: number;
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function chunkText(
  text: string,
  options: { maxChars?: number; overlapChars?: number; minChars?: number } = {}
): TextChunk[] {
  const maxChars = options.maxChars ?? 1000;
  const overlapChars = options.overlapChars ?? 150;
  const minChars = options.minChars ?? 60;

  const cleaned = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!cleaned) return [];

  const paragraphs = cleaned
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: TextChunk[] = [];
  let buffer = "";

  const pushBuffer = () => {
    const trimmed = buffer.trim();
    if (trimmed.length >= minChars || (chunks.length === 0 && trimmed.length >= 20)) {
      chunks.push({
        index: chunks.length,
        content: trimmed,
        tokenCount: estimateTokens(trimmed),
      });
    }
  };

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (buffer.trim()) {
        pushBuffer();
        buffer = "";
      }
      // Split long paragraph on sentence boundaries or hard slices
      const sentences = para.match(/[^.!?।]+[.!?।]*\s*/g) || [para];
      let sliceBuf = "";
      for (const sentence of sentences) {
        if ((sliceBuf + sentence).length > maxChars) {
          if (sliceBuf.trim()) {
            chunks.push({
              index: chunks.length,
              content: sliceBuf.trim(),
              tokenCount: estimateTokens(sliceBuf.trim()),
            });
            const tail = sliceBuf.trim().slice(-overlapChars);
            sliceBuf = tail ? `${tail} ${sentence}` : sentence;
          } else {
            for (let i = 0; i < sentence.length; i += maxChars - overlapChars) {
              const part = sentence.slice(i, i + maxChars).trim();
              if (part.length >= 20) {
                chunks.push({
                  index: chunks.length,
                  content: part,
                  tokenCount: estimateTokens(part),
                });
              }
            }
          }
        } else {
          sliceBuf += sentence;
        }
      }
      buffer = sliceBuf;
      continue;
    }

    if ((buffer ? `${buffer}\n${para}` : para).length > maxChars) {
      pushBuffer();
      const tail = buffer.trim().slice(-overlapChars);
      buffer = tail ? `${tail}\n${para}` : para;
    } else {
      buffer = buffer ? `${buffer}\n${para}` : para;
    }
  }

  pushBuffer();
  return chunks;
}
