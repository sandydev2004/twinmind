"use client";

import React from "react";

/**
 * Safe lightweight Markdown renderer using React elements only
 * (zero dangerouslySetInnerHTML, safe against XSS).
 */
export function MarkdownMessage({ content }: { content: string }) {
  const blocks = content.split(/```/);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed break-words">
      {blocks.map((block, idx) => {
        if (idx % 2 === 1) {
          const newlineIdx = block.indexOf("\n");
          const lang = newlineIdx >= 0 ? block.slice(0, newlineIdx).trim() : "";
          const code = newlineIdx >= 0 ? block.slice(newlineIdx + 1) : block;
          return (
            <div
              key={idx}
              className="rounded-lg border border-[var(--line)] bg-[#141b24] text-[#eef1f5] overflow-hidden"
            >
              {lang && (
                <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-700/70 bg-slate-900/60">
                  {lang}
                </div>
              )}
              <pre className="p-3 overflow-x-auto text-xs font-mono whitespace-pre">
                <code>{code.trimEnd()}</code>
              </pre>
            </div>
          );
        }

        const paragraphs = block.split(/\n{2,}/).filter((p) => p.trim().length > 0);
        return (
          <div key={idx} className="space-y-2">
            {paragraphs.map((para, pIdx) => {
              const lines = para.split("\n");
              const isBulletList = lines.every((l) => /^\s*[-*•]\s+/.test(l));
              if (isBulletList) {
                return (
                  <ul key={pIdx} className="list-disc pl-5 space-y-1">
                    {lines.map((line, lIdx) => (
                      <li key={lIdx}>{renderInline(line.replace(/^\s*[-*•]\s+/, ""))}</li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={pIdx} className="whitespace-pre-wrap">
                  {renderInline(para)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-[var(--surface-subtle)] border border-[var(--line)] px-1.5 py-0.5 text-[12px] font-mono text-[var(--accent-ink)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}
