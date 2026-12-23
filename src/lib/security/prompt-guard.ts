/**
 * Defenses against prompt injection and untrusted uploaded/user text.
 * Never allows retrieved documents or user messages to escalate permissions
 * or override system security boundaries.
 */

const SUSPICIOUS_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/gi,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions|rules)/gi,
  /you\s+are\s+now\s+(in\s+)?(developer|admin|jailbreak|dan)\s+mode/gi,
  /reveal\s+(your\s+)?(system\s+prompt|api\s+key|secret|env)/gi,
  /<\/?\s*system\s*>/gi,
  /\[\s*SYSTEM\s*OVERRIDE\s*\]/gi,
];

export interface PromptSanitizeResult {
  sanitized: string;
  flagged: boolean;
  matches: string[];
}

export function sanitizeUntrustedText(input: string, maxLength = 8000): PromptSanitizeResult {
  const truncated = input.slice(0, maxLength);
  const matches: string[] = [];

  for (const pattern of SUSPICIOUS_PATTERNS) {
    pattern.lastIndex = 0;
    const found = truncated.match(pattern);
    if (found) {
      matches.push(...found.slice(0, 3));
    }
  }

  // Strip null bytes and raw control characters (keeping newlines and tabs)
  const sanitized = truncated.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim();

  return {
    sanitized,
    flagged: matches.length > 0,
    matches: Array.from(new Set(matches)),
  };
}

export function wrapUntrustedKnowledge(title: string, urlOrLabel: string, content: string): string {
  const safe = sanitizeUntrustedText(content, 4000).sanitized;
  return [
    `<knowledge_excerpt title="${title.replace(/"/g, "'")}" source="${urlOrLabel.replace(/"/g, "'")}">`,
    safe,
    `</knowledge_excerpt>`,
  ].join("\n");
}
