export interface RobotsRules {
  disallow: string[];
  allow: string[];
  sitemaps: string[];
  crawlDelayMs: number;
}

/**
 * Parses a robots.txt file for TwinMindBot and fallback wildcard (*).
 * Precedence: exact group matching "twinmindbot" if present, otherwise "*".
 */
export function parseRobotsTxt(raw: string, userAgent = "twinmindbot"): RobotsRules {
  const lines = raw.split(/\r?\n/);
  const sitemaps: string[] = [];

  type Group = { agents: string[]; allow: string[]; disallow: string[]; crawlDelayMs: number };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastDirectiveWasAgent = false;

  for (const rawLine of lines) {
    const commentIdx = rawLine.indexOf("#");
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();
    if (!line) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (key === "sitemap") {
      if (value) sitemaps.push(value);
      continue;
    }

    if (key === "user-agent") {
      if (!current || !lastDirectiveWasAgent) {
        current = { agents: [], allow: [], disallow: [], crawlDelayMs: 0 };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastDirectiveWasAgent = true;
      continue;
    }

    lastDirectiveWasAgent = false;
    if (!current) continue;

    if (key === "disallow" && value) {
      current.disallow.push(value);
    } else if (key === "allow" && value) {
      current.allow.push(value);
    } else if (key === "crawl-delay") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds > 0) {
        // Cap crawl delay to a reasonable value to avoid stalling jobs
        current.crawlDelayMs = Math.min(Math.round(seconds * 1000), 5000);
      }
    }
  }

  const ua = userAgent.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => ua.includes(a) && a !== "*"));
  const wildcard = groups.filter((g) => g.agents.includes("*"));
  const matched = specific.length > 0 ? specific : wildcard;

  return {
    allow: matched.flatMap((g) => g.allow),
    disallow: matched.flatMap((g) => g.disallow),
    sitemaps: Array.from(new Set(sitemaps)),
    crawlDelayMs: matched.reduce((max, g) => Math.max(max, g.crawlDelayMs), 0),
  };
}

function robotsPatternMatches(pattern: string, pathAndSearch: string): boolean {
  if (!pattern) return false;
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const endsWithDollar = pattern.endsWith("$");
  const finalRegex = endsWithDollar ? `^${escaped.slice(0, -2)}$` : `^${escaped}`;
  try {
    return new RegExp(finalRegex).test(pathAndSearch);
  } catch {
    return pathAndSearch.startsWith(pattern);
  }
}

export function isPathAllowedByRobots(pathAndSearch: string, rules: RobotsRules): boolean {
  const normalized = pathAndSearch.startsWith("/") ? pathAndSearch : `/${pathAndSearch}`;

  let bestAllowLen = -1;
  for (const rule of rules.allow) {
    if (robotsPatternMatches(rule, normalized)) {
      bestAllowLen = Math.max(bestAllowLen, rule.length);
    }
  }

  let bestDisallowLen = -1;
  for (const rule of rules.disallow) {
    if (robotsPatternMatches(rule, normalized)) {
      bestDisallowLen = Math.max(bestDisallowLen, rule.length);
    }
  }

  if (bestDisallowLen === -1) return true;
  return bestAllowLen >= bestDisallowLen;
}
