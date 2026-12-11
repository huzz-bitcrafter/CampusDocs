import { BookOpen, FileText, ListChecks } from 'lucide-react';

interface SelectionQuickBarProps {
  top: number;
  left: number;
  onAction: (action: 'Explain' | 'Summarise' | 'Key Points') => void;
}

export function SelectionQuickBar({ top, left, onAction }: SelectionQuickBarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Selected PDF text actions"
      className="absolute z-30 -translate-x-1/2 flex items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-[12px] font-semibold"
      style={{
        top: `${Math.max(12, top)}px`,
        left: `${left}px`,
        boxShadow: 'var(--shadow-popover)',
      }}
    >
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onAction('Explain')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] transition-colors whitespace-nowrap"
      >
        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
        Explain
      </button>
      <div className="w-px h-4 bg-[var(--border-subtle)]" aria-hidden="true" />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onAction('Summarise')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] transition-colors whitespace-nowrap"
      >
        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
        Summarise
      </button>
      <div className="w-px h-4 bg-[var(--border-subtle)]" aria-hidden="true" />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onAction('Key Points')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] transition-colors whitespace-nowrap"
      >
        <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
        Key Points
      </button>
    </div>
  );
}
