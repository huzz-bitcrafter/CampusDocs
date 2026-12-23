import { citationLocation } from '../../utils/ragLogic';
import { useState } from 'react';
import { FileText } from 'lucide-react';
import type { Citation } from '../../types/api';

interface CitationChipProps {
  citation: Citation;
  onJump: (citation: Citation) => void;
  obsidian?: boolean;
}

export function CitationChip({ citation, onJump, obsidian = false }: CitationChipProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <span
      className="relative inline-block align-baseline mx-0.5"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        onClick={() => onJump(citation)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        aria-label={`Citation ${citation.index}: ${citation.file_name} ${citationLocation(citation, true)}`}
        className={`font-mono-code inline-flex items-center justify-center px-1.5 rounded-[6px] text-[11px] font-semibold transition-colors cursor-pointer ${
          obsidian ? 'py-0.5 hover:opacity-90' : 'py-[1px] transition-transform hover:scale-105'
        }`}
        style={{
          backgroundColor: 'var(--citation-bg)',
          color: 'var(--citation-text)',
        }}
      >
        [{citation.index}]
      </button>

      {hovered && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] p-3 text-left pointer-events-none"
          style={{
            boxShadow: 'var(--shadow-popover)',
          }}
        >
          <span className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
            <span className="inline-flex items-center gap-1 font-semibold truncate text-[var(--text-primary)]">
              <FileText className="w-3 h-3 shrink-0 text-[var(--accent-sky)]" />
              {citation.file_name} · {citationLocation(citation)}
            </span>
            <span
              className="font-mono-code font-semibold shrink-0"
              style={{ color: 'var(--status-success)' }}
            >
              {Math.round(citation.score * 100)}% match
            </span>
          </span>
          <span className="block text-[12px] leading-4 line-clamp-3 text-[var(--text-secondary)]">
            &ldquo;{citation.excerpt}&rdquo;
          </span>
          <span className="block text-[11px] font-semibold mt-1.5 text-[var(--accent-sky)]">
            Click to jump to {citationLocation(citation, true)} →
          </span>
        </span>
      )}
    </span>
  );
}
